// SPDX-License-Identifier: Apache-2.0
import {mkdir,readFile,writeFile,copyFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
import {WEB_STATIC_ASSETS,assertWebStaticTree} from './static-assets.mjs';
const root=fileURLToPath(new URL('../',import.meta.url));
const files=WEB_STATIC_ASSETS;
const {version}=JSON.parse(await readFile(path.join(root,'package.json'),'utf8'));
if(typeof version!=='string'||!/^\d+\.\d+\.\d+$/.test(version))throw new Error('Invalid public build version.');
const manifest={product:'YLDX Wallet',version,scope:'direct Telegram Mini App home with server-verified profile bootstrap; per-account browser preferences; public mainnet Ethereum/Base token and canonical Uniswap v2 LP observations plus TON mainnet native/jetton/history reads and user-approved native TON requests through TON Connect with local reservation and observed receipt checks; indicative USD covered-asset estimate from fresh confidence-filtered contract prices, unknown coverage never becomes a total wallet balance; optional explicitly selected TON/Sepolia test workspaces; one ecosystem shelf and six internal product pages; four locales; local nonfinancial DeFi School; public VPN/card terms/preorder counts; real eSIM Access retail catalogue through a private, time-limited destination and pricing policy; catalogue only, not a personal quote; commercial payments, card issuing and fulfilment unavailable; dedicated local Ethereum mnemonic/import/password vault and public receiving address, no server seed/key handling or Telegram ownership authority; separate local native-ETH chain1 prepare/password-review/offline-sign/one-broadcast/finalized-reconcile source path; relay OFF by default pending physical acceptance, no ERC20/LP/BTC/TON signing or completed card/eSIM checkout',files:[]};
await mkdir(path.join(root,'dist'),{recursive:true});
await assertWebStaticTree(path.join(root,'dist'),{requireComplete:false});
for(const file of files){const bytes=await readFile(path.join(root,'web',file));if(['index.html','miniapp.html'].includes(file)&&!bytes.toString('utf8').includes('<span class="app-version">'+version+'</span>'))throw new Error('Visible version differs from the release: '+file);manifest.files.push({path:file,bytes:bytes.length,sha256:createHash('sha256').update(bytes).digest('hex')});await mkdir(path.dirname(path.join(root,'dist',file)),{recursive:true});await copyFile(path.join(root,'web',file),path.join(root,'dist',file));}
await writeFile(path.join(root,'dist','release.json'),JSON.stringify(manifest,null,2)+'\n');
await assertWebStaticTree(path.join(root,'dist'));
console.log(JSON.stringify({version:manifest.version,files:manifest.files.length,releaseSha256:createHash('sha256').update(JSON.stringify(manifest,null,2)+'\n').digest('hex')}));
