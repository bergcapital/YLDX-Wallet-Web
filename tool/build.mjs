// SPDX-License-Identifier: Apache-2.0
import {mkdir,readFile,writeFile,copyFile,readdir} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
const root=fileURLToPath(new URL('../',import.meta.url));
const files=['index.html','defiguru-strategist.webp','defiguru-brain.webp','service-icons-3d.png','sepolia.html','explorer.html','miniapp.html','portfolio.html','miniapp.css','miniapp.mjs','app-profile-domain.mjs','app-profile-view.mjs','app-wallet-view.mjs','app-services-view.mjs','app-service-intents.mjs','app-ecosystem-view.mjs','app-vpn-view.mjs','defi-school-domain.mjs','app-defi-school-view.mjs','app-post-rewards-domain.mjs','app-post-rewards-view.mjs','app-welcome-view.mjs','telegram-app.mjs','privacy.html','styles.css','mark.svg','wordmark.svg','app.mjs','controller.mjs','wallet-repository.mjs','domain.mjs','journal.mjs','watch-app.mjs','watch-controller.mjs','watch-repository.mjs','watch-domain.mjs','services.html','service-catalog.mjs','service-domain.mjs','ton-wallet.html','ton-wallet-app.mjs','ton-config.mjs','ton-connect-port.mjs','ton-domain.mjs','ton-journal.mjs','ton-wallet-repository.mjs','ton-reconciliation.mjs','ton-codec-0.63.1.mjs','ton-codec-0.63.1.LICENSES.txt','tonconnect-manifest.json','ton-icon-180.png'];
const manifest={product:'YLDX Wallet',version:'0.5.1',scope:'public read-only Base/Ethereum/Sepolia portfolio and explicit TON mainnet native-balance lookup; Telegram TON Connect testnet native-transfer preview and raw linked receipt observations; integrated Mini App home and six native ecosystem pages, local service-selection drafts and public VPN plans, four locales, local profile/address book and nonfinancial 30-question DeFi School, interactive welcome and post-task preparation without reward authority; authenticated commercial providers unavailable; separate external-wallet Sepolia preview; no web seed custody or Telegram account/payment authority',files:[]};
await mkdir(path.join(root,'dist'),{recursive:true});
for(const file of files){const bytes=await readFile(path.join(root,'web',file));manifest.files.push({path:file,bytes:bytes.length,sha256:createHash('sha256').update(bytes).digest('hex')});await copyFile(path.join(root,'web',file),path.join(root,'dist',file));}
const expected=new Set([...files,'release.json']);
for(const file of await readdir(path.join(root,'dist')))if(!expected.has(file))throw new Error('Unexpected file in output directory: '+file);
await writeFile(path.join(root,'dist','release.json'),JSON.stringify(manifest,null,2)+'\n');
console.log(JSON.stringify({version:manifest.version,files:manifest.files.length,releaseSha256:createHash('sha256').update(JSON.stringify(manifest,null,2)+'\n').digest('hex')}));
