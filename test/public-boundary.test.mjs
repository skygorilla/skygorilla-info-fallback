import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,writeFileSync,readFileSync,readdirSync,rmSync,symlinkSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {buildPublic,publicFiles} from '../scripts/build-public.mjs';
test('allowlisted public artifact excludes unrelated source and private engineering files',t=>{const temp=mkdtempSync(join(tmpdir(),'fallback-public-'));t.after(()=>rmSync(temp,{recursive:true,force:true}));for(const name of publicFiles)writeFileSync(join(temp,name),'fixture '+name);writeFileSync(join(temp,'AGENTS.md'),'private');writeFileSync(join(temp,'.env'),'not public');const out=join(temp,'output');buildPublic(temp,out);assert.deepEqual(readdirSync(out).sort(),[...publicFiles].sort());for(const name of publicFiles)assert.equal(readFileSync(join(out,name),'utf8'),'fixture '+name);assert.throws(()=>buildPublic(temp,out),/new empty/);});
test('symlinked artifact inputs are rejected',t=>{const temp=mkdtempSync(join(tmpdir(),'fallback-public-'));t.after(()=>rmSync(temp,{recursive:true,force:true}));for(const name of publicFiles.filter(n=>n!=='main.js'))writeFileSync(join(temp,name),'fixture');symlinkSync(join(temp,'index.html'),join(temp,'main.js'));assert.throws(()=>buildPublic(temp,join(temp,'output')),/Invalid public input/);});
