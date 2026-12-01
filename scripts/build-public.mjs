import {mkdirSync,copyFileSync,lstatSync,existsSync,readdirSync} from 'node:fs';
import {resolve,join} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
export const publicFiles=Object.freeze(['index.html','main.js','status-content.json','styles.css','_headers','_redirects','robots.txt']);
const root=fileURLToPath(new URL('../',import.meta.url));
export function buildPublic(source,out){
 if(existsSync(out))throw Error('Use a new empty output directory');
 for(const name of publicFiles){const st=lstatSync(join(source,name));if(!st.isFile()||st.isSymbolicLink()||!st.size)throw Error('Invalid public input '+name)}
 mkdirSync(out);for(const name of publicFiles)copyFileSync(join(source,name),join(out,name));
 if(readdirSync(out).sort().join('|')!==[...publicFiles].sort().join('|'))throw Error('Unexpected public artifact');
}
if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url)buildPublic(root,join(root,'dist-public'));
