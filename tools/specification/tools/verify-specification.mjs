// Portable structural gate, not behavioral, deployment or authorization evidence.
import {readFileSync,realpathSync,statSync,lstatSync} from 'node:fs';
import {resolve,relative,isAbsolute,dirname,sep} from 'node:path';
import {fileURLToPath} from 'node:url';
const policy=JSON.parse(readFileSync(new URL('../policy/engineering-specification.v1.json',import.meta.url),'utf8'));
const deny=why=>{throw Error('SPECIFICATION_REFUSED '+why)};
const object=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const text=x=>typeof x==='string'&&x.trim().length>0;
const fields=(x,names)=>object(x)&&Object.keys(x).sort().join('|')===[...names].sort().join('|');
const name=x=>typeof x==='string'&&/^[a-z][a-z0-9-]{1,63}$/.test(x);
export function verifySpecification(root,expectedRepository,{manifestPath=policy.manifest,parseManifest=JSON.parse}={}){
 if(!['specifications/manifest.json','specifications/manifest.yaml'].includes(manifestPath)||typeof parseManifest!=='function')deny('unsupported-manifest-format');
 root=realpathSync(root);
 if(typeof expectedRepository!=='string'||!/^skygorilla\/[A-Za-z0-9_.-]+$/.test(expectedRepository))deny('repository-required');
 function file(path){
  if(typeof path!=='string'||!path||isAbsolute(path)||path.includes('\\')||path.split('/').some(s=>!s||s==='.'||s==='..'))deny('unsafe-path');
  let resolved;
  try{resolved=realpathSync(resolve(root,path));if(relative(root,resolved).split(sep).join('/')!==path||!statSync(resolved).isFile())deny('non-regular-or-aliased-path '+path);if(statSync(resolved).size===0)deny('empty-file '+path)}catch(e){if(String(e.message).startsWith('SPECIFICATION_REFUSED '))throw e;deny('missing-file '+path)}
  return resolved;
 }
 function refs(paths,required=true){if(!Array.isArray(paths)||(required&&!paths.length)||new Set(paths).size!==paths.length)deny('invalid-evidence-list');paths.forEach(file)}
 const other=manifestPath==='specifications/manifest.yaml'?'specifications/manifest.json':'specifications/manifest.yaml';
 const exists=path=>{try{lstatSync(resolve(root,path));return true}catch(e){if(e.code!=='ENOENT')throw e;return false}};
 const requestedExists=exists(manifestPath);
 if(exists(other))deny(requestedExists?'ambiguous-manifest-authority':'manifest-format-not-for-this-repository');
 let m;try{m=parseManifest(readFileSync(file(manifestPath),'utf8'))}catch(e){if(String(e.message).startsWith('SPECIFICATION_REFUSED '))throw e;deny('manifest-invalid')}
 file(policy.agentEntry);
 if(!fields(m,policy.requiredManifestFields)||m.version!==policy.version||m.repository!==expectedRepository||!policy.allowedProfiles.includes(m.profile))deny('manifest-identity-or-shape');
 if(!Array.isArray(m.sources)||!m.sources.length)deny('missing-authoritative-sources');
 const sources=new Set();
 for(const s of m.sources){
  if(!fields(s,['role','path'])||!['intent','contracts','interactive','workflow'].includes(s.role)||typeof s.path!=='string'||!policy.formats[s.role].some(ext=>s.path.endsWith(ext))||sources.has(s.path))deny('invalid-source');
  file(s.path);sources.add(s.path);
 }
 if(!m.sources.some(s=>s.role==='intent'&&s.path===policy.agentEntry)||!m.sources.some(s=>s.role==='workflow'&&s.path.startsWith('.github/workflows/')))deny('missing-intent-or-workflow');
 if(!Array.isArray(m.capabilities)||!m.capabilities.length)deny('empty-capabilities');
 const ids=new Set();
 for(const c of m.capabilities){if(!fields(c,policy.requiredCapabilityFields)||!name(c.id)||ids.has(c.id)||!text(c.requirement))deny('invalid-capability');refs(c.evidence);ids.add(c.id)}
 if(!Array.isArray(m.release)||m.release.length!==policy.requiredReleaseDimensions.length)deny('release-dimension-population');
 const seen=new Set();
 for(const r of m.release){
  if(!fields(r,policy.requiredReleaseFields)||!policy.requiredReleaseDimensions.includes(r.dimension)||seen.has(r.dimension)||!['required','outstanding','not-applicable'].includes(r.disposition)||!text(r.reason))deny('invalid-release-dimension');
  if(['functional','production','security'].includes(r.dimension)&&r.disposition==='not-applicable')deny('mandatory-dimension-waiver');
  refs(r.evidence,r.disposition==='required');
  if(r.disposition==='not-applicable'&&r.evidence.length)deny('unexpected-waiver-evidence');
  seen.add(r.dimension);
 }
 return {repository:m.repository,profile:m.profile,capabilities:ids.size,releaseDimensions:seen.size,outstanding:m.release.filter(r=>r.disposition==='outstanding').map(r=>r.dimension),verdict:'STRUCTURE_VALID',behaviorVerified:false,mergeAuthorized:false,releaseAuthorized:false};
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){try{if(process.argv.length!==4)deny('usage: ROOT REPOSITORY');console.log(JSON.stringify(verifySpecification(process.argv[2],process.argv[3])))}catch(e){console.error(String(e.message).startsWith('SPECIFICATION_REFUSED ')?e.message:'SPECIFICATION_REFUSED local-error');process.exitCode=1}}
