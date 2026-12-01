import {mkdirSync,copyFileSync,lstatSync,existsSync,readdirSync} from 'node:fs';
import {resolve,join,dirname} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
export const publicFiles=Object.freeze([
 'index.html','main.js','status-content.json','styles.css','_headers','_redirects','robots.txt',
 'assets/logo.png','assets/maintenance.webm','assets/comingSoon.webm','assets/outage.webm',
 'assets/security.webm','assets/deploy.webm','assets/contact.webm','assets/default.webm',
 'vendor/blade-fallback/tokens.css'
]);
const root=fileURLToPath(new URL('../',import.meta.url));
function validateInput(source,name){
 const parts=name.split('/');let cursor=source;
 for(const [i,part] of parts.entries()){
  cursor=join(cursor,part);const st=lstatSync(cursor);
  if(st.isSymbolicLink()||(i===parts.length-1?(!st.isFile()||!st.size):!st.isDirectory()))throw Error('Invalid public input '+name);
 }
}
export function artifactFiles(dir,prefix=''){
 return readdirSync(dir,{withFileTypes:true}).flatMap(entry=>{
  const name=prefix+entry.name;
  if(entry.isDirectory())return artifactFiles(join(dir,entry.name),name+'/');
  if(!entry.isFile()||entry.isSymbolicLink())throw Error('Unexpected public artifact '+name);
  return [name];
 }).sort();
}
export function buildPublic(source,out){
 if(existsSync(out))throw Error('Use a new empty output directory');
 for(const name of publicFiles)validateInput(source,name);
 mkdirSync(out);
 for(const name of publicFiles){const dest=join(out,name);mkdirSync(dirname(dest),{recursive:true});copyFileSync(join(source,name),dest);}
 if(artifactFiles(out).join('|')!==[...publicFiles].sort().join('|'))throw Error('Unexpected public artifact');
}
if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url)buildPublic(root,join(root,'dist-public'));
