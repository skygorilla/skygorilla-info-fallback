// Trusted local execution only. This is not a sandbox, an exact Git-revision
// qualifier, or a replacement for the product's complete release suite.
import {readFileSync,realpathSync,lstatSync,statSync} from 'node:fs';
import {resolve,relative,isAbsolute,sep} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {verifySpecification} from './verify-specification.mjs';

const self=fileURLToPath(import.meta.url);
const refuse=why=>{throw Error('CAPABILITY_TEST_REFUSED '+why)};
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
const fields=(x,n)=>x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).sort().join('|')===[...n].sort().join('|');
const cleanName=s=>typeof s==='string'&&s.length>0&&s.length<=512&&s.trim()===s&&!/[\x00-\x1f\x7f]/.test(s);
const allowedTest=/\.test\.(?:mjs|js|cjs)$/;

// Native Node test reporter: drop arbitrary stdout/stderr and retain only
// bounded identity/outcome information, including skip and todo markers.
export default async function* (events){
 for await(const e of events){
  if(e.type==='test:pass'||e.type==='test:fail'){
   const d=e.data;
   yield JSON.stringify({kind:e.type,file:d.file??null,name:d.name,nesting:d.nesting,type:d.details?.type??null,skip:Boolean(d.skip),todo:Boolean(d.todo)})+'\n';
  }else if(e.type==='test:summary'&&!e.data.file){
   yield JSON.stringify({kind:e.type,success:e.data.success,counts:e.data.counts})+'\n';
  }
 }
}

export async function verifyCapabilityTests(root,repository,bindingPath){
 root=realpathSync(root);
 function file(p){
  if(typeof p!=='string'||!p||isAbsolute(p)||p.includes('\\')||p.split('/').some(s=>!s||s==='.'||s==='..'))refuse('unsafe-path');
  const abs=resolve(root,p);
  try{const real=realpathSync(abs);if(real!==abs||relative(root,real).split(sep).join('/')!==p||!statSync(real).isFile())refuse('nonregular-path '+p)}
  catch(e){if(String(e.message).startsWith('CAPABILITY_TEST_REFUSED '))throw e;refuse('missing-path '+p)}
  return abs;
 }
 function present(p){try{lstatSync(resolve(root,p));return true}catch(e){if(e.code==='ENOENT')return false;throw e}}
 const yaml=present('specifications/manifest.yaml');
 if(yaml&&present('specifications/manifest.json'))refuse('competing-manifest-authorities');
 const manifestPath=yaml?'specifications/manifest.yaml':'specifications/manifest.json';
 const parseManifest=yaml?(await import('../tooling/yaml-contract/verify-yaml.mjs')).parseStrictYaml:JSON.parse;
 const manifestBytes=readFileSync(file(manifestPath));
 const manifest=parseManifest(manifestBytes.toString('utf8'));
 const structural=verifySpecification(root,repository,{manifestPath,parseManifest});
 if(!bindingPath.endsWith('.json')||bindingPath===manifestPath)refuse('invalid-binding-path');
 const bindingBytes=readFileSync(file(bindingPath));
 if(bindingBytes.length>128*1024)refuse('binding-size');
 let binding;try{binding=JSON.parse(bindingBytes.toString('utf8'))}catch{refuse('binding-json')}
 if(!fields(binding,['version','repository','cases'])||binding.version!==1||binding.repository!==repository||!Array.isArray(binding.cases)||!binding.cases.length||binding.cases.length>500)refuse('binding-shape');
 const capabilities=new Map(manifest.capabilities.map(c=>[c.id,c]));
 const covered=new Set(),identities=new Set(),files=new Map();
 for(const c of binding.cases){
  if(!fields(c,['capability','file','test'])||!capabilities.has(c.capability)||!cleanName(c.test)||typeof c.file!=='string'||!allowedTest.test(c.file)||!capabilities.get(c.capability).evidence.includes(c.file))refuse('unbound-case');
  const abs=file(c.file),key=JSON.stringify([abs,c.test]);
  if(identities.has(key))refuse('duplicate-case');
  identities.add(key);covered.add(c.capability);
  if(!files.has(c.file))files.set(c.file,{abs,sha256:hash(readFileSync(abs))});
 }
 // One or more distinct tests per capability; each test identity is assigned only once.
 if(covered.size!==capabilities.size)refuse('incomplete-capability-population');
 // Do not inherit credentials, Node preloads, or application configuration.
 // The selected trusted tests may still access the host and network.
 const env={};
 for(const k of ['PATH','SystemRoot','SYSTEMROOT','TMPDIR','TMP','TEMP','LANG','LC_ALL'])if(process.env[k]!==undefined)env[k]=process.env[k];
 // --test-reporter takes a module specifier: a Windows absolute path is parsed as the unsupported
 // "c:" URL scheme, so the child dies with exit 7 and every case reads as a non-passing suite.
 const result=spawnSync(process.execPath,['--test','--test-concurrency=1','--test-reporter='+pathToFileURL(self).href,...[...files.values()].map(f=>f.abs)],{cwd:root,env,encoding:'utf8',timeout:60000,maxBuffer:2*1024*1024,windowsHide:true});
 if(result.error||result.signal||result.status!==0)refuse('native-test-process-nonpassing');
 if(typeof result.stdout!=='string'||!result.stdout.trim())refuse('missing-test-events');
 let events;
 try{events=result.stdout.trim().split('\n').filter(line=>line.trim()).map(line=>JSON.parse(line))}catch{refuse('invalid-test-events')}
 const summaries=events.filter(e=>e.kind==='test:summary');
 const summary=summaries[0],counts=summary?.counts;
 if(summaries.length!==1||summary.success!==true||!counts||!(counts.passed>0)||counts.failed!==0||counts.cancelled!==0||counts.skipped!==0||counts.todo!==0||events.some(e=>e.kind==='test:fail'))refuse('nonpassing-or-incomplete-suite');
 for(const c of binding.cases){
  const found=events.filter(e=>e.kind==='test:pass'&&e.file===files.get(c.file).abs&&e.name===c.test);
  if(found.length!==1||found[0].nesting!==0||found[0].type!=='test'||found[0].skip||found[0].todo)refuse('missing-or-ambiguous-executed-case '+c.capability);
 }
 if(hash(readFileSync(file(manifestPath)))!==hash(manifestBytes)||hash(readFileSync(file(bindingPath)))!==hash(bindingBytes)||[...files].some(([p,f])=>hash(readFileSync(file(p)))!==f.sha256))refuse('input-changed-during-execution');
 if(present(yaml?'specifications/manifest.json':'specifications/manifest.yaml'))refuse('competing-manifest-authorities');
 return {repository,verdict:'BOUND_NODE_TESTS_PASSED',capabilities:covered.size,cases:binding.cases.length,nativeTests:counts.passed,manifestSha256:hash(manifestBytes),bindingSha256:hash(bindingBytes),testFiles:[...files].map(([path,f])=>({path,sha256:f.sha256})),outstandingReleaseDimensions:structural.outstanding,behaviorVerified:false,mergeAuthorized:false,releaseAuthorized:false};
}

if(process.argv[1]&&resolve(process.argv[1])===self){
 try{if(process.argv.length!==5)refuse('usage: ROOT REPOSITORY BINDINGS_JSON');console.log(JSON.stringify(await verifyCapabilityTests(process.argv[2],process.argv[3],process.argv[4])))}
 catch(e){console.error(String(e.message).startsWith('CAPABILITY_TEST_REFUSED ')?e.message:'CAPABILITY_TEST_REFUSED input-or-local-error');process.exitCode=1}
}
