import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,mkdirSync,writeFileSync,readFileSync,rmSync,symlinkSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,dirname} from 'node:path';
import {buildPublic,publicFiles,artifactFiles} from '../scripts/build-public.mjs';
function fixture(t,exclude=[]){
 const temp=mkdtempSync(join(tmpdir(),'fallback-public-'));t.after(()=>rmSync(temp,{recursive:true,force:true}));
 const put=(name,value)=>{const path=join(temp,name);mkdirSync(dirname(path),{recursive:true});writeFileSync(path,value)};
 for(const name of publicFiles.filter(n=>!exclude.includes(n)))put(name,'fixture '+name);
 return {temp,put,out:join(temp,'output')};
}
test('allowlisted public artifact preserves runtime assets and excludes private engineering files',t=>{
 const {temp,put,out}=fixture(t);
 for(const name of ['AGENTS.md','.env','assets/private.txt','vendor/blade-fallback/manifest.json'])put(name,'not public');
 buildPublic(temp,out);assert.deepEqual(artifactFiles(out),[...publicFiles].sort());
 for(const name of publicFiles)assert.equal(readFileSync(join(out,name),'utf8'),'fixture '+name);
 assert.throws(()=>buildPublic(temp,out),/new empty/);
});
test('symlinked artifact inputs are rejected',t=>{
 const {temp,out}=fixture(t,['main.js']);
 symlinkSync(join(temp,'index.html'),join(temp,'main.js'));assert.throws(()=>buildPublic(temp,out),/Invalid public input/);
});
test('symlinked asset directory is rejected',t=>{
 const {temp,out}=fixture(t);const hidden=join(temp,'hidden');
 mkdirSync(hidden);rmSync(join(temp,'assets'),{recursive:true});symlinkSync(hidden,join(temp,'assets'),'dir');
 assert.throws(()=>buildPublic(temp,out),/Invalid public input/);
});
test('missing runtime media prevents creation of public artifact',t=>{
 const {temp,out}=fixture(t,['assets/maintenance.webm']);assert.throws(()=>buildPublic(temp,out),/ENOENT/);
});
