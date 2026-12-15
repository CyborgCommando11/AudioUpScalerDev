#!/usr/bin/env node
import {readFile, mkdir, copyFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {join} from 'node:path';
const root=fileURLToPath(new URL('../',import.meta.url));
const source=join(root,'node_modules/@ffmpeg/core/dist/esm');
const target=join(root,'public/ffmpeg');
await mkdir(target,{recursive:true});
for(const name of ['ffmpeg-core.js','ffmpeg-core.wasm']){
 const from=join(source,name),to=join(target,name);
 const original=await readFile(from);
 if(!original.length)throw Error('Empty FFmpeg dependency: '+name);
 const current=await readFile(to).catch(err=>{if(err.code!=='ENOENT')throw err});
 if(!current?.equals(original))await copyFile(from,to);
 if(!(await readFile(to)).equals(original))throw Error('Offline asset mismatch: '+name);
}
