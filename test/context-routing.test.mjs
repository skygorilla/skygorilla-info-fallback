import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

const source = readFileSync(new URL('../main.js', import.meta.url), 'utf8');
const api = runInNewContext(source + '\n;({detectContext, CONTEXTS, CONTEXT_ALIASES});', {
  window: {location: {pathname: '/'}, addEventListener() {}},
  document: {readyState: 'loading', addEventListener() {}},
  setTimeout() {}
});
const resolve = api.detectContext;
const actual = path => {const r = resolve(path); return [r.locale, r.key];};
test('the alias table can only name a declared context and can never shadow one', () => {
  // Walking CONTEXT_ALIASES and comparing it to itself would pass whatever it contained. These three
  // checks fail: an alias naming a context the renderer does not have, an alias stealing the route of
  // another context, and a locale root that resolves nowhere.
  const {CONTEXTS, CONTEXT_ALIASES: aliases} = api;
  for (const [slug, key] of Object.entries(aliases)) {
    assert.ok(CONTEXTS[key], `alias "${slug}" claims the context "${key}", which the renderer does not declare`);
    for (const [otherKey, other] of Object.entries(CONTEXTS)) {
      if (otherKey === key) continue;
      for (const [locale, path] of Object.entries(other.routes)) {
        if (path === `/${locale}/${slug}`) {
          assert.fail(`alias "${slug}" shadows the real route ${path} of context ${otherKey}`);
        }
      }
    }
    for (const locale of ['hr', 'en']) {
      const found = resolve(`/${locale}/${slug}`);
      assert.equal(found.locale, locale, `/${locale}/${slug} resolved in the wrong locale`);
      assert.equal(found.key, key, `/${locale}/${slug} resolved the wrong context`);
    }
  }
});
test('translated navigation links retain the selected context across locale changes', () => {
  for (const [path,key] of Object.entries({odrzavanje:'maintenance',azuriranje:'deploy',
    incident:'outage',sigurnost:'security',uskoro:'comingSoon',kontakt:'contact'})) {
    const r = resolve('/hr/'+path);
    assert.deepEqual(actual(r.ctx.routes.en), ['en',key]);
    assert.deepEqual(actual(r.ctx.routes.hr), ['hr',key]);
  }
});
test('unknown and malformed paths cannot claim maintenance or an incident', () => {
  for (const path of ['/unknown','/hr/not-a-route','/outage/extra','/hr//outage','/constructor','/__proto__','/fr/outage'])
    assert.equal(resolve(path).key,'default',path);
  assert.deepEqual(actual('/en/unknown'), ['en','default']);
});
test('root, locale roots and trailing slash remain usable', () => {
  for (const path of ['/','/hr','/hr/']) assert.deepEqual(actual(path), ['hr','maintenance']);
  assert.deepEqual(actual('/en/'), ['en','maintenance']);
  assert.deepEqual(actual('/en/outage/'), ['en','outage']);
});
test('latest language transition wins, and history traversal cancels pending navigation',()=>{
  let next=0;const tasks=new Map(), listeners={}, pushes=[], renders=[];
  const fades=new Set();
  const element={classList:{add:x=>fades.add(x),remove:x=>fades.delete(x)}};
  const window={location:{pathname:'/hr/odrzavanje'},addEventListener:(name,fn)=>{listeners[name]=fn}};
  const history={pushState:(_state,_title,url)=>{pushes.push(url);window.location.pathname=url}};
  const api=runInNewContext(source+"\n;render=()=>record(window.location.pathname);({handleNav});",{
    window,history,record:path=>renders.push(path),
    document:{readyState:'loading',addEventListener(){},getElementById:()=>element,querySelector:()=>element},
    setTimeout(fn,ms){if(ms>=1000||fn.name==='safeRender')return 0;tasks.set(++next,fn);return next},
    clearTimeout(id){tasks.delete(id)}
  });
  const flush=()=>{while(tasks.size){const [id,fn]=tasks.entries().next().value;tasks.delete(id);fn()}};
  const event={preventDefault(){}};
  api.handleNav(event,'/en/maintenance');api.handleNav(event,'/hr/odrzavanje');flush();
  assert.deepEqual(pushes,[]);assert.deepEqual(renders,['/hr/odrzavanje']);
  api.handleNav(event,'/en/maintenance');
  window.location.pathname='/hr/status';listeners.popstate();flush();
  assert.deepEqual(pushes,[]);assert.equal(renders.at(-1),'/hr/status');
  api.handleNav(event,'/en/status');flush();
  assert.deepEqual(pushes,['/en/status']);assert.equal(fades.size,0);
});

test('a repeated root separator cannot claim maintenance', () => {
  for (const path of ['//', '///', '/hr//', '/en//']) {
    assert.equal(resolve(path).key, 'default', path);
  }
});

test('the shared shell cannot claim a specific event before the route is known', () => {
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  for (const [key, ctx] of Object.entries(api.CONTEXTS)) {
    if (key === 'default' || key === 'status') continue;
    for (const {headline, message} of Object.values(ctx.i18n)) {
      assert.ok(!html.includes(headline) && !html.includes(message), key);
    }
    assert.ok(!html.includes('/assets/' + ctx.video + '.webm'), key);
    for (const path of Object.values(ctx.routes)) assert.ok(!html.includes('href="' + path + '"'), path);
  }
  assert.match(html, /src="\/assets\/default\.webm"/);
  for (const locale of ['hr', 'en']) {
    assert.ok(html.includes('href="#status-' + locale + '"'));
    assert.ok(html.includes('id="status-' + locale + '" lang="' + locale + '"'));
  }
});
