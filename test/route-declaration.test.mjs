import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

const source = readFileSync(new URL('../main.js', import.meta.url), 'utf8');
const api = runInNewContext(source + '\n;({CONTEXTS, CONTEXT_ALIASES, DEFAULT_LOCALE, detectContext});', {
  window: {location: {pathname: '/'}, addEventListener() {}},
  document: {readyState: 'loading', addEventListener() {}},
  setTimeout() {}
});

const rules = new Map();
for (const line of readFileSync(new URL('../_redirects', import.meta.url), 'utf8').split('\n')) {
  const [route, target, code] = line.trim().split(/\s+/);
  if (!route || route.startsWith('#') || !code) continue;
  rules.set(route, [target, code]);
}

// The renderer emits a link for every route in CONTEXTS, and the shell is served for every path, so a
// route reaches a visitor unless a hosting rule takes it away. Rewriting to `/index.html` does exactly
// that: the host canonicalises that file onto `/`, so the declared route answers 308 instead of the
// page. Measured on the production artifact of 2026-12-06, every rule written this way returned
// `308 -> /` (`/hr`, `/en`, `/hr/maintenance`, `/hr/deploy`, `/hr/outage`, `/hr/security`,
// `/hr/coming-soon`, `/hr/contact`, `/hr/status`, `/maintenance`), while the routes nobody declared
// (`/hr/odrzavanje`, `/hr/incident`, `/hr/sigurnost`) returned the shell at 200. The previous version
// of this file required that pattern for each route and passed, which is why the breakage survived.
test('no locale route is rewritten to the file the host canonicalises away', () => {
  for (const [key, ctx] of Object.entries(api.CONTEXTS)) {
    for (const [locale, path] of Object.entries(ctx.routes)) {
      if (path === '/') continue;
      const rule = rules.get(path);
      if (!rule) continue;
      assert.notEqual(rule[0], '/index.html',
        `${key}.${locale} ${path} rewrites to /index.html, which the host answers with 308 -> /`);
    }
  }
  for (const [route, [target]] of rules) {
    assert.notEqual(target, '/index.html', `${route} is declared against /index.html and cannot be served`);
  }
});

test('every route the renderer links to resolves to its own context without a rewrite rule', () => {
  for (const [key, ctx] of Object.entries(api.CONTEXTS)) {
    for (const [locale, path] of Object.entries(ctx.routes)) {
      if (locale !== 'hr' && locale !== 'en') continue;
      const found = api.detectContext(path);
      assert.equal(found.locale, locale, `${key} ${path} renders in the wrong locale`);
      assert.equal(found.key, key, `${key} ${path} renders the wrong context`);
    }
  }
});

test('the root redirect targets the default locale route the renderer itself uses', () => {
  const home = api.CONTEXTS.maintenance.routes[api.DEFAULT_LOCALE];
  assert.deepEqual(rules.get('/'), [home, '302']);
  assert.deepEqual(api.detectContext(home).key, 'maintenance');
});
