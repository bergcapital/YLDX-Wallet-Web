// SPDX-License-Identifier: Apache-2.0
// Materialize the exact Docker COPY projection; no Docker daemon or external fetch.
import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp, mkdir, readFile, writeFile, cp, rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {WEB_STATIC_ASSETS} from '../tool/static-assets.mjs';
const ROOT=fileURLToPath(new URL('../',import.meta.url));
const TOOL_FILES=['wallet-web-server','static-assets','ton-read-proxy','asset-prices-proxy','vpn-public-proxy','cards-public-proxy','ton-jettons-proxy','ton-transactions-proxy','card-preorder-public-proxy','esim-catalogue-public-proxy','ethereum-transfer-proxy'].map(name=>'tool/'+name+'.mjs');
const WEB_FILES=['web/ton-config.mjs','web/ethereum-signed-transfer.mjs','web/ethereum-transfer-values.mjs','web/ethereum-transfer-domain.mjs','web/vendor-wallet/crypto-bundle.mjs','web/vendor-wallet/crypto-bundle.LICENSES.txt'];
const FILES=[...TOOL_FILES,...WEB_FILES].sort();
async function recipe(){const text=await readFile(path.join(ROOT,'deploy/Dockerfile.wallet'),'utf8'),rows=text.split('\n').filter(line=>line.startsWith('COPY '));
 return rows.map(line=>{const m=/^COPY --chown=10001:10001 ([A-Za-z0-9._/-]+) (\.\/[A-Za-z0-9._/-]+)$/.exec(line);assert.ok(m,'COPY must remain exact and credential-free');assert.equal(m[2],'./'+m[1]);return m[1];});}
test('container recipe and ignore admit only exact public runtime imports, dist and adjacent crypto notices',async()=>{
 const copies=await recipe();assert.deepEqual(copies.sort(),['dist/',...FILES].sort());
 const ignore=(await readFile(path.join(ROOT,'deploy/Dockerfile.wallet.dockerignore'),'utf8')).trim().split('\n');
 assert.equal(ignore[0],'**');assert.deepEqual(ignore.slice(1).sort(),['!dist/','!dist/**','!tool/','tool/**','!web/','web/**','!web/vendor-wallet/','web/vendor-wallet/**',...FILES.map(f=>'!'+f)].sort());
 for(const directory of ['tool','web','web/vendor-wallet']){const parent=ignore.indexOf('!'+directory+'/'),exclude=ignore.indexOf(directory+'/**');assert.equal(exclude,parent+1);for(const file of FILES.filter(f=>f.startsWith(directory+'/')))assert.ok(ignore.indexOf('!'+file)>exclude);}
 assert.ok(!copies.some(p=>/mobile|key|backend|account|credential|\.env|vault-crypto|transfer-signing/.test(p)));
});
test('fresh COPY-only tree imports the complete server and reports default-OFF without external calls',async t=>{
 const stage=await mkdtemp(path.join(tmpdir(),'yldx-wallet-container-copy-'));t.after(()=>rm(stage,{recursive:true,force:true}));
 const copies=await recipe(),files=[];
 for(const source of copies){if(source==='dist/')continue;const destination=path.join(stage,source);await mkdir(path.dirname(destination),{recursive:true});await cp(path.join(ROOT,source),destination);}
 await mkdir(path.join(stage,'dist'));
 for(const name of WEB_STATIC_ASSETS){const bytes=await readFile(path.join(ROOT,'web',name)),dest=path.join(stage,'dist',name);await mkdir(path.dirname(dest),{recursive:true});await writeFile(dest,bytes);files.push({path:name,bytes:bytes.length,sha256:createHash('sha256').update(bytes).digest('hex')});}
 const {version}=JSON.parse(await readFile(path.join(ROOT,'package.json'),'utf8'));await writeFile(path.join(stage,'dist/release.json'),JSON.stringify({product:'YLDX Wallet',version,files}));
 const source=`import assert from 'node:assert/strict';import {EventEmitter} from 'node:events';import {Readable} from 'node:stream';
 import {createWalletWebServer} from './tool/wallet-web-server.mjs';let external=0;
 globalThis.fetch=()=>{external++;throw Error('External call forbidden');};
 const server=await createWalletWebServer();
 async function request(url,method='GET',body=''){
  const req=Readable.from(body?[Buffer.from(body)]:[]);req.method=method;req.url=url;req.headers={'content-type':'application/json',origin:'https://wallet.yldx.ai','sec-fetch-site':'same-origin'};req.socket={remoteAddress:'127.0.0.1'};
  const res=new EventEmitter();res.headers={};res.destroyed=false;res.writableEnded=false;res.headersSent=false;res.setHeader=(k,v)=>res.headers[k]=v;
  return await new Promise((resolve,reject)=>{const timeout=setTimeout(()=>reject(Error('Local handler timed out')),3000);res.end=b=>{clearTimeout(timeout);res.writableEnded=true;resolve({status:res.statusCode,body:JSON.parse(b.toString()),headers:res.headers});};server.emit('request',req,res);});}
 const health=await request('/healthz');assert.equal(health.status,200);assert.equal(health.body.version,${JSON.stringify(version)});assert.equal(health.body.ethereumSendEnabled,false);
 const cap=await request('/api/ethereum-transfer/capabilities');assert.equal(cap.body.sendEnabled,false);
 const relay=await request('/api/ethereum-transfer/rpc','POST',JSON.stringify({jsonrpc:'2.0',id:1,method:'eth_chainId',params:[]}));assert.equal(relay.status,503);assert.equal(external,0);
 console.log(JSON.stringify({version:health.body.version,ethereumSendEnabled:false,externalCalls:external,relayStatus:relay.status}));`;
 const run=spawnSync(process.execPath,['--input-type=module','-e',source],{cwd:stage,env:{PATH:process.env.PATH??'/usr/bin:/bin',LANG:'C',NODE_ENV:'test'},encoding:'utf8',timeout:10000,maxBuffer:16384});
 assert.equal(run.status,0,(run.stderr??'')+(run.stdout??''));const observed=JSON.parse(run.stdout);assert.deepEqual(observed,{version,ethereumSendEnabled:false,externalCalls:0,relayStatus:503});
});
