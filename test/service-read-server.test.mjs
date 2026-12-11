// SPDX-License-Identifier: Apache-2.0
import test,{before,after} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,readFile,writeFile,readdir,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {createWalletWebServer} from '../tool/wallet-web-server.mjs';
let dist;
const owner='0:'+'1'.repeat(64);
const sale={schema:'defiguru.wallet-card-sale.v2',chainId:8453,paymentToken:'0x833589fcd6edb6e08f4c7c32d4f71b54bda02913',recipient:'0xa6e9fe50150c5f51acab892e0089ef49eccb5cd7',launchTarget:200,status:'ready',customArtworkEnabled:true,paidCards:3,uniqueBuyers:3,firstTierRemaining:197,nextPriceUsd:100,finality:'safe'};
const response=value=>new Response(JSON.stringify(value),{headers:{'Content-Type':'application/json'}});
before(async()=>{dist=await mkdtemp(path.join(tmpdir(),'yldx-service-read-http-'));const files=[];for(const name of await readdir(new URL('../web/',import.meta.url))){const data=await readFile(new URL('../web/'+name,import.meta.url));await writeFile(path.join(dist,name),data);files.push({path:name,bytes:data.length,sha256:createHash('sha256').update(data).digest('hex')});}await writeFile(path.join(dist,'release.json'),JSON.stringify({product:'YLDX Wallet',version:'0.5.3',files}));});
after(async()=>{await rm(dist,{recursive:true,force:true});});
async function local(t,options={}){const server=await createWalletWebServer({distRoot:dist,...options});await new Promise(r=>server.listen(0,'127.0.0.1',r));t.after(()=>new Promise(r=>server.close(r)));return 'http://127.0.0.1:'+server.address().port;}
test('new service ports reject financial routes, foreign origins, queries and methods before upstream',async t=>{
 let calls=0;const url=await local(t,{fetchImpl:async()=>{calls++;return response(sale);}});
 for(const route of ['/api/ton/mainnet/jettons?address='+encodeURIComponent(owner),'/api/cards/preorders/sale']){
  for(const method of ['POST','PUT','DELETE','HEAD'])assert.equal((await fetch(url+route,{method})).status,405);
  for(const headers of [{Origin:'https://example.com'},{'Sec-Fetch-Site':'cross-site'}])assert.equal((await fetch(url+route,{headers})).status,403);
  assert.equal((await fetch(url+route+(route.includes('?')?'&':'?')+'url=https://example.com')).status,400);
 }
 for(const route of ['/api/cards/preorders/claim','/api/cards/preorders/orders','/api/ton/mainnet/send'])assert.equal((await fetch(url+route)).status,404);
 assert.equal(calls,0);
});
test('canonical public count is identity checked and strips incoming account credentials',async t=>{
 const calls=[];const url=await local(t,{fetchImpl:async(target,options)=>{calls.push({url:String(target),options});return response(sale);}});
 const res=await fetch(url+'/api/cards/preorders/sale',{headers:{Authorization:'Bearer PRIVATE_INCOMING',Cookie:'session=PRIVATE_COOKIE'}});assert.equal(res.status,200);assert.equal(res.headers.get('cache-control'),'no-store');const raw=await res.text();assert.doesNotMatch(raw,/PRIVATE|recipient|paymentToken/);const value=JSON.parse(raw);assert.equal(value.paidCards,3);assert.equal(value.uniqueBuyers,3);assert.equal(value.purchaseEnabled,false);assert.equal(calls.length,1);assert.equal(calls[0].url,'https://defiguru.ai/api/wallet-card/orders/sale');assert.deepEqual(calls[0].options.headers,{Accept:'application/json'});assert.equal(calls[0].options.credentials,'omit');assert.equal(calls[0].options.redirect,'error');assert.equal(calls[0].options.body,undefined);
});
test('native balance and jetton reads share one upstream TON Center budget',async t=>{
 let clock=1800000000000;const calls=[];const url=await local(t,{now:()=>clock,fetchImpl:async(target)=>{const u=new URL(target);calls.push(u);if(u.pathname==='/api/v2/getAddressBalance')return response({ok:true,result:'42'});assert.equal(u.origin,'https://toncenter.com');assert.equal(u.pathname,'/api/v3/jetton/wallets');assert.equal(u.searchParams.get('owner_address'),owner);return response({jetton_wallets:[],address_book:{},metadata:{}});}});
 const suffix='?address='+encodeURIComponent(owner);assert.equal((await fetch(url+'/api/ton/mainnet/balance'+suffix)).status,200);
 const blocked=await fetch(url+'/api/ton/mainnet/jettons'+suffix);assert.equal(blocked.status,429);assert.equal(calls.length,1);
 clock+=1200;const res=await fetch(url+'/api/ton/mainnet/jettons'+suffix);assert.equal(res.status,200);const value=await res.json();assert.equal(value.address,owner);assert.deepEqual(value.jettons,[]);assert.equal(value.complete,true);assert.equal(calls.length,2);
});
