// SPDX-License-Identifier: Apache-2.0
import test,{before,after} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,readFile,writeFile,mkdir,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {WEB_STATIC_ASSETS} from '../tool/static-assets.mjs';
import {createHash} from 'node:crypto';
import {createWalletWebServer} from '../tool/wallet-web-server.mjs';
let dist;
before(async()=>{dist=await mkdtemp(path.join(tmpdir(),'yldx-vpn-http-'));const files=[];for(const name of WEB_STATIC_ASSETS){const data=await readFile(new URL('../web/'+name,import.meta.url));await mkdir(path.dirname(path.join(dist,name)),{recursive:true});await writeFile(path.join(dist,name),data);files.push({path:name,bytes:data.length,sha256:createHash('sha256').update(data).digest('hex')});}await writeFile(path.join(dist,'release.json'),JSON.stringify({product:'YLDX Wallet',version:'0.5.0',files}));});
after(async()=>{await rm(dist,{recursive:true,force:true});});
async function local(t,options={}){const server=await createWalletWebServer({distRoot:dist,...options});await new Promise(r=>server.listen(0,'127.0.0.1',r));t.after(()=>new Promise(r=>server.close(r)));return 'http://127.0.0.1:'+server.address().port;}
const raw=()=>({currency:'USD',projective:false,plans:[{id:'m1',months:1,priceUsd:6,maxDevices:5}],trial:{days:7,maxDevices:3},payTo:[{address:'PRIVATE_PAYMENT_SENTINEL'}],auth:'PRIVATE_AUTH_SENTINEL',customer:{id:'PRIVATE_CUSTOMER_SENTINEL'}});
const response=()=>new Response(JSON.stringify(raw()),{headers:{'Content-Type':'application/json'}});
test('VPN HTTP returns only dated public plan fields and never forwards incoming identity',async t=>{
 const calls=[];const url=await local(t,{fetchImpl:async(...args)=>{calls.push(args);return response();}});
 const result=await fetch(url+'/api/vpn/plans',{headers:{Cookie:'PRIVATE_COOKIE_SENTINEL',Authorization:'Bearer PRIVATE_INCOMING_SENTINEL'}});assert.equal(result.status,200);assert.equal(result.headers.get('cache-control'),'no-store');const text=await result.text();for(const secret of ['PRIVATE_','payTo','customer','auth'])assert.ok(!text.includes(secret));const data=JSON.parse(text);assert.deepEqual(Object.keys(data).sort(),['currency','expiresAt','observedAt','plans','projective','schema','source','trial'].sort());assert.equal(data.plans[0].priceUsd,'6.00');assert.equal(Date.parse(data.expiresAt)-Date.parse(data.observedAt),30000);assert.equal(calls.length,1);const [target,options]=calls[0];assert.equal(String(target),'https://api.vpn.defiguru.ai/plans');assert.equal(options.method,'GET');assert.equal(options.credentials,'omit');assert.equal(options.redirect,'error');assert.deepEqual(options.headers,{Accept:'application/json'});assert.equal(options.body,undefined);
});
test('VPN HTTP rejects methods, parameters, private routes and foreign origins before upstream access',async t=>{
 let calls=0;const url=await local(t,{fetchImpl:async()=>{calls++;return response();}});
 for(const method of ['POST','PUT','DELETE','HEAD'])assert.equal((await fetch(url+'/api/vpn/plans',{method})).status,405);
 for(const suffix of ['?address=x','?token=x','?url=https://example.com','?a=1&a=2'])assert.equal((await fetch(url+'/api/vpn/plans'+suffix)).status,400);
 for(const route of ['/api/vpn/me','/api/vpn/auth/telegram-miniapp','/api/vpn/devices','/api/vpn/plans/extra'])assert.equal((await fetch(url+route)).status,404);
 for(const headers of [{Origin:'https://example.com'},{'Sec-Fetch-Site':'cross-site'}])assert.equal((await fetch(url+'/api/vpn/plans',{headers})).status,403);assert.equal(calls,0);
});
test('VPN failure cannot leak an upstream body or turn expired prices into a current success',async t=>{
 let clock=Date.parse('2026-12-10T12:00:00Z'),calls=0;const url=await local(t,{now:()=>clock,fetchImpl:async()=>++calls===1?response():new Response('PRIVATE_PROVIDER_ERROR',{status:503,headers:{'Content-Type':'text/plain'}})});
 assert.equal((await fetch(url+'/api/vpn/plans')).status,200);clock+=31000;const failed=await fetch(url+'/api/vpn/plans');assert.equal(failed.status,502);const text=await failed.text();assert.ok(!text.includes('PRIVATE_'));assert.deepEqual(Object.keys(JSON.parse(text)),['error']);assert.equal(calls,2);
});
