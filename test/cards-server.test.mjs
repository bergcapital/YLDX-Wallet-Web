// SPDX-License-Identifier: Apache-2.0
// Real local HTTP boundaries with synthetic public provider responses only.
import test,{before,after} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,readFile,writeFile,mkdir,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {WEB_STATIC_ASSETS} from '../tool/static-assets.mjs';
import {createHash} from 'node:crypto';
import {createWalletWebServer} from '../tool/wallet-web-server.mjs';
import {CARDS_PUBLIC_SOURCES} from '../tool/cards-public-proxy.mjs';
let dist;
before(async()=>{dist=await mkdtemp(path.join(tmpdir(),'yldx-cards-http-'));const files=[];for(const name of WEB_STATIC_ASSETS){const data=await readFile(new URL('../web/'+name,import.meta.url));await mkdir(path.dirname(path.join(dist,name)),{recursive:true});await writeFile(path.join(dist,name),data);files.push({path:name,bytes:data.length,sha256:createHash('sha256').update(data).digest('hex')});}await writeFile(path.join(dist,'release.json'),JSON.stringify({product:'YLDX Wallet',version:'0.5.2',files}));});
after(async()=>{await rm(dist,{recursive:true,force:true});});
async function local(t,options={}){const server=await createWalletWebServer({distRoot:dist,...options});await new Promise(r=>server.listen(0,'127.0.0.1',r));t.after(()=>new Promise(r=>server.close(r)));return 'http://127.0.0.1:'+server.address().port;}
function upstream(target){
 const index=CARDS_PUBLIC_SOURCES.indexOf(target);assert.ok(index>=0);const prices=id=>({product:id,amount_currencies:['USD'],min_amount:10,max_amount:1000,fee_rate:id==='international_prepaid_card'?0.038:0,min_fee:0});
 return [{api_version:'1.0.0',docs_version:'abcdef123456',private:'PRIVATE_VERSION_SENTINEL'},{products:['usa_prepaid_card','international_prepaid_card','card_balance_funding'].map(prices),customer:'PRIVATE_CUSTOMER_SENTINEL'},{products:[{product:'usa_prepaid_card',countries:['US']},{product:'international_prepaid_card',countries:null},{product:'reloadable_card',countries:null,unavailable_countries:['AF'],unavailable_us_states:['AZ']}],payTo:'PRIVATE_PAYMENT_SENTINEL'}][index];
}
const response=target=>new Response(JSON.stringify(upstream(target)),{headers:{'Content-Type':'application/json'}});
test('card terms HTTP exposes only bounded anonymous metadata and never forwards caller identity',async t=>{
 const calls=[],url=await local(t,{fetchImpl:async(...args)=>{calls.push(args);return response(args[0]);}}),result=await fetch(url+'/api/cards/laso/terms',{headers:{Cookie:'PRIVATE_COOKIE_SENTINEL',Authorization:'Bearer PRIVATE_INCOMING_SENTINEL'}});
 assert.equal(result.status,200);assert.equal(result.headers.get('cache-control'),'no-store');const text=await result.text();assert.ok(Buffer.byteLength(text)<=8192);assert.doesNotMatch(text,/PRIVATE_|customer|payTo/);const value=JSON.parse(text);assert.equal(value.schema,'yldx.cards-public-terms.v1');assert.equal(value.accountApi,'NOT_BOUND');assert.equal(value.quote,false);assert.equal(value.purchaseEnabled,false);assert.equal(value.products[2].pricing,null);assert.equal(Date.parse(value.expiresAt)-Date.parse(value.observedAt),30000);assert.deepEqual(calls.map(c=>c[0]),CARDS_PUBLIC_SOURCES);
 for(const [,o]of calls){assert.equal(o.method,'GET');assert.equal(o.credentials,'omit');assert.equal(o.redirect,'error');assert.equal(o.body,undefined);assert.deepEqual(o.headers,{Accept:'application/json'});}
});
test('card terms HTTP rejects issuance, account paths, methods, queries and foreign origins before any provider call',async t=>{
 let calls=0;const url=await local(t,{fetchImpl:async(target)=>{calls++;return response(target);}});
 for(const method of ['POST','PUT','DELETE','HEAD'])assert.equal((await fetch(url+'/api/cards/laso/terms',{method})).status,405);
 for(const suffix of ['?token=x','?url=https://example.com','?a=1&a=2'])assert.equal((await fetch(url+'/api/cards/laso/terms'+suffix)).status,400);
 for(const route of ['/api/cards/laso/get-card','/api/cards/laso/fund-card-balance','/api/cards/laso/get-card-data','/api/cards/laso/auth','/api/cards/laso/terms/extra'])assert.equal((await fetch(url+route)).status,404);
 for(const headers of [{Origin:'https://example.com'},{'Sec-Fetch-Site':'cross-site'}])assert.equal((await fetch(url+'/api/cards/laso/terms',{headers})).status,403);assert.equal(calls,0);
});
test('expired card metadata fails closed without leaking provider bodies or retaining stale fees as current',async t=>{
 let clock=1800000000000,calls=0;const url=await local(t,{now:()=>clock,fetchImpl:async(target)=>++calls<=3?response(target):new Response('PRIVATE_PROVIDER_FAILURE',{status:503,headers:{'Content-Type':'text/plain'}})});
 assert.equal((await fetch(url+'/api/cards/laso/terms')).status,200);clock+=31000;const failed=await fetch(url+'/api/cards/laso/terms');assert.equal(failed.status,502);const text=await failed.text();assert.doesNotMatch(text,/PRIVATE_|products|pricing/);assert.deepEqual(Object.keys(JSON.parse(text)),['error']);assert.equal(calls,6);
});
