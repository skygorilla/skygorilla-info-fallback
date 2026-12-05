import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

const source = readFileSync(new URL('../main.js', import.meta.url), 'utf8');
const resolve = runInNewContext(source + '\n;detectContext;', {
  window: {location: {pathname: '/'}, addEventListener() {}},
  document: {readyState: 'loading', addEventListener() {}},
  setTimeout() {}
});
const actual = path => {const r = resolve(path); return [r.locale, r.key];};
const contexts = {maintenance:'maintenance', deploy:'deploy', outage:'outage',
  security:'security', 'coming-soon':'comingSoon', contact:'contact', status:'status', '404':'default',
  odrzavanje:'maintenance',azuriranje:'deploy',incident:'outage',sigurnost:'security',uskoro:'comingSoon',kontakt:'contact'};
test('every existing 200-rewrite route has the intended context and locale', () => {
  const redirectText = readFileSync(new URL('../_redirects', import.meta.url), 'utf8');
  for (const line of redirectText.split('\n')) {
    const [route, target, code] = line.trim().split(/\s+/);
    if (code !== '200' || target !== '/index.html') continue;
    const parts = route.split('/').filter(Boolean);
    const locale = parts[0] === 'en' ? 'en' : 'hr';
    const name = ['hr','en'].includes(parts[0]) ? parts[1] : parts[0];
    assert.deepEqual(actual(route), [locale, name === undefined ? 'maintenance' : contexts[name]], route);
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

test('both hosting manifests match and every rendered navigation URL is explicitly served',()=>{
 const root=readFileSync(new URL('../_redirects',import.meta.url),'utf8');
 assert.equal(root,readFileSync(new URL('../public/_redirects',import.meta.url),'utf8'));
 const paths=new Set(root.split('\n').map(l=>l.trim().split(/\s+/)).filter(x=>x[1]==='/index.html'&&x[2]==='200').map(x=>x[0]));
 for(const context of Object.keys(contexts)){
  const r=resolve('/hr/'+context);
  assert.ok(paths.has(r.ctx.routes.hr),r.ctx.routes.hr);
  assert.ok(paths.has(r.ctx.routes.en),r.ctx.routes.en);
 }
});
