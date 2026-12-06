import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

const source = readFileSync(new URL('../main.js', import.meta.url), 'utf8');
const api = runInNewContext(source + '\n;({CONTEXTS, DEFAULT_LOCALE});', {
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

// The renderer emits a link for every route in CONTEXTS, so an undeclared route is a link the edge
// has no rule for. The existing suite walks the routes that are already declared, which cannot fail
// for a route nobody declared.
test('every route the renderer can link to has a declared hosting rule', () => {
  for (const [key, ctx] of Object.entries(api.CONTEXTS)) {
    for (const [locale, path] of Object.entries(ctx.routes)) {
      const rule = rules.get(path);
      assert.ok(rule, `${key}.${locale} renders a link to ${path}, which _redirects never declares`);
      assert.deepEqual(rule, ['/index.html', '200'], `${key}.${locale} ${path} must rewrite to the shell`);
    }
  }
});

test('the root redirect targets the default locale route the renderer itself uses', () => {
  const home = api.CONTEXTS.maintenance.routes[api.DEFAULT_LOCALE];
  assert.deepEqual(rules.get('/'), [home, '302']);
});
