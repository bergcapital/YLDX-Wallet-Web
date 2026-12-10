// SPDX-License-Identifier: Apache-2.0
import {mkdir,readFile,writeFile,copyFile,readdir} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
const root=fileURLToPath(new URL('../',import.meta.url));
const files=['index.html','explorer.html','miniapp.html','telegram-app.mjs','privacy.html','styles.css','mark.svg','wordmark.svg','app.mjs','controller.mjs','wallet-repository.mjs','domain.mjs','journal.mjs','watch-app.mjs','watch-controller.mjs','watch-repository.mjs','watch-domain.mjs'];
const manifest={product:'YLDX Wallet',version:'0.3.4',scope:'public read-only Base/Ethereum/Sepolia portfolio; isolated Telegram Mini App review preview; separate external-wallet Sepolia preview; no web seed custody or Telegram account/payment authority',files:[]};
await mkdir(path.join(root,'dist'),{recursive:true});
for(const file of files){const bytes=await readFile(path.join(root,'web',file));manifest.files.push({path:file,bytes:bytes.length,sha256:createHash('sha256').update(bytes).digest('hex')});await copyFile(path.join(root,'web',file),path.join(root,'dist',file));}
const expected=new Set([...files,'release.json']);
for(const file of await readdir(path.join(root,'dist')))if(!expected.has(file))throw new Error('Unexpected file in output directory: '+file);
await writeFile(path.join(root,'dist','release.json'),JSON.stringify(manifest,null,2)+'\n');
console.log(JSON.stringify({version:manifest.version,files:manifest.files.length,releaseSha256:createHash('sha256').update(JSON.stringify(manifest,null,2)+'\n').digest('hex')}));
