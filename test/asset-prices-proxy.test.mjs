// SPDX-License-Identifier: Apache-2.0
import test from 'node:test';
import assert from 'node:assert/strict';
import {assetPriceReadRequest,normalizeAssetPrices,indicativePriceDecimal,createAssetPricesProxy,AssetPricesError,ASSET_PRICE_MAX_AGE_MS} from '../tool/asset-prices-proxy.mjs';
const ETH='coingecko:ethereum',USDC='ethereum:0x'+'1'.repeat(40),BASE='base:0x'+'2'.repeat(40),T=1800000000000;
const request=ids=>({assetIds:ids});
const quote=(extra={})=>({price:1.23456789,timestamp:T/1000,confidence:0.999,decimals:6,...extra});
const response=(body,status=200,headers={})=>new Response(typeof body==='string'?body:JSON.stringify(body),{status,headers:{'Content-Type':'application/json',...headers}});
test('only exact GET public contract IDs, bounded batches and no extra query/owner/auth fields',()=>{
 assert.deepEqual(assetPriceReadRequest(new URL('https://wallet.yldx.ai/api/prices/current?assets='+encodeURIComponent(USDC+','+ETH))),{assetIds:[ETH,USDC]});
 for(const query of ['assets=','assets='+ETH+'&address=0x123','assets='+ETH+'&assets='+USDC,'assets='+ETH+','+ETH,'assets=https://example.invalid','assets=coingecko:bitcoin','assets=sepolia:0x'+'1'.repeat(40),'assets=ethereum:0x'+'0'.repeat(40),'assets='+ETH+'#fragment'])assert.throws(()=>assetPriceReadRequest(new URL('https://wallet.yldx.ai/api/prices/current?'+query)),{status:400});
 for(const method of ['POST','HEAD','PUT'])assert.throws(()=>assetPriceReadRequest(new URL('https://wallet.yldx.ai/api/prices/current?assets='+ETH),method),{status:405});
 const ids=Array.from({length:61},(_,i)=>'ethereum:0x'+(i+1).toString(16).padStart(40,'0'));assert.throws(()=>normalizeAssetPrices({coins:{}},ids,T),{status:400});
});
test('indicator decimals are canonical, bounded, and do not round missing quotes to zero',()=>{
 for(const [input,expected]of [[1450.8265332,'1450.8265332'],[1e-18,'0.000000000000000001'],[1e12,'1000000000000'],[0.999889506,'0.999889506']])assert.equal(indicativePriceDecimal(input),expected);
 for(const input of [0,-1,Infinity,NaN,'1',1e-19,1e13,1.23456789e-18])assert.equal(indicativePriceDecimal(input),null);
});
test('normalized projection has only requested fresh prices, explicit native mapping and no symbol-based trust',()=>{
 const v=normalizeAssetPrices({coins:{[ETH]:quote({decimals:undefined,price:1500,symbol:'<secret> ',extra:'never project'}),[USDC]:quote()}},[USDC,ETH,BASE],T);
 assert.deepEqual(v,{schema:'yldx.asset-prices.v1',source:'DefiLlama',currency:'USD',observedAt:T,expiresAt:T+30000,prices:[{assetId:ETH,priceUsd:'1500',timestamp:T,confidence:0.999,decimals:null},{assetId:USDC,priceUsd:'1.23456789',timestamp:T,confidence:0.999,decimals:6}],missing:[BASE]});
 assert.equal(Object.isFrozen(v),true);assert.equal(JSON.stringify(v).includes('secret'),false);
 assert.throws(()=>normalizeAssetPrices({coins:{[BASE]:quote()}},[USDC],T),{status:502});
});
test('stale, future, weak, wrong decimal, invalid and absent quotes remain missing',()=>{
 for(const bad of [{timestamp:(T-ASSET_PRICE_MAX_AGE_MS)/1000},{timestamp:(T+31000)/1000},{confidence:.899},{confidence:1.01},{confidence:'1'},{decimals:37},{decimals:undefined},{price:0},{price:-1}])assert.deepEqual(normalizeAssetPrices({coins:{[USDC]:quote(bad)}},[USDC],T).missing,[USDC]);
 assert.equal(normalizeAssetPrices({coins:{[ETH]:quote({decimals:6})}},[ETH],T).prices.length,0);
 const near=normalizeAssetPrices({coins:{[USDC]:quote({timestamp:(T-ASSET_PRICE_MAX_AGE_MS+1000)/1000})}},[USDC],T);assert.equal(near.expiresAt,T+1000);
 assert.deepEqual(normalizeAssetPrices({coins:{}},[ETH],T).missing,[ETH]);
});
test('request and supplier accessors/proxies cannot execute',async()=>{
 const evil={};Object.defineProperty(evil,'coins',{enumerable:true,get(){assert.fail('getter executed');}});assert.throws(()=>normalizeAssetPrices(evil,[ETH],T),{status:502});
 const row={};Object.defineProperty(row,'price',{enumerable:true,get(){assert.fail('row getter executed');}});assert.equal(normalizeAssetPrices({coins:{[ETH]:row}},[ETH],T).prices.length,0);
 const proxy=new Proxy({}, {ownKeys(){assert.fail('proxy trap executed');}});assert.throws(()=>normalizeAssetPrices(proxy,[ETH],T),{status:502});
 const read=createAssetPricesProxy({now:()=>T,fetchImpl:()=>assert.fail('invalid request fetched')});await assert.rejects(read(proxy),{status:400});
});
test('one fixed credential-free nonredirect request and cache preserves original observation time',async()=>{
 let at=T;const calls=[];const read=createAssetPricesProxy({now:()=>at,fetchImpl:async(url,options)=>{calls.push({url,options});return response({coins:{[ETH]:quote({decimals:undefined})}});}});
 const first=await read(request([ETH]));at+=1000;const second=await read(request([ETH]));assert.equal(second,first);assert.equal(calls.length,1);
 const {url,options}=calls[0];assert.equal(url,'https://coins.llama.fi/prices/current/'+ETH);assert.equal(options.method,'GET');assert.equal(options.credentials,'omit');assert.equal(options.redirect,'error');assert.deepEqual(options.headers,{Accept:'application/json'});assert.equal(first.observedAt,T);
 at=T+31000;await read(request([ETH]));assert.equal(calls.length,2);
});
test('shared in-flight and one-second budget prevent fan-out; missing prices are briefly cached',async()=>{
 let resolve,at=T,count=0;const read=createAssetPricesProxy({now:()=>at,fetchImpl:()=>{count++;return new Promise(r=>{resolve=r;});}});
 const pending=read(request([ETH]));await assert.rejects(read(request([USDC])),{status:429});assert.equal(count,1);resolve(response({coins:{}}));await pending;
 await read(request([ETH]));assert.equal(count,1);await assert.rejects(read(request([USDC])),{status:429});at+=1000;const next=read(request([USDC]));resolve(response({coins:{}}));await next;assert.equal(count,2);
});
test('hanging injected fetch cannot release the only upstream slot after timeout',async()=>{
 let count=0;const read=createAssetPricesProxy({now:()=>T,timeoutMs:15,fetchImpl:()=>{count++;return new Promise(()=>{});}});
 await assert.rejects(read(request([ETH])),{status:502});await assert.rejects(read(request([USDC])),{status:429});assert.equal(count,1);
});
test('timeouts abort a body reader and do not populate cache from a late completion',async()=>{
 let at=T,controller,calls=0;
 const read=createAssetPricesProxy({now:()=>at,timeoutMs:15,fetchImpl:async()=>{calls++;return new Response(new ReadableStream({start(c){controller=c;}}),{headers:{'Content-Type':'application/json'}});}});
 await assert.rejects(read(request([ETH])),{status:502});at+=1000;await assert.rejects(read(request([USDC])),{status:429});controller.enqueue(new TextEncoder().encode('{"coins":{}}'));controller.close();await new Promise(r=>setImmediate(r));
 const next=read(request([USDC]));await assert.rejects(next,{status:502});assert.equal(calls,2);controller.close();
});
test('upstream failures, oversized body, malformed UTF-8/JSON, duplicate keys and redirects are redacted',async()=>{
 const cases=[response({},500),response({},429),response({},200,{'Content-Type':'text/html'}),response({},200,{'Content-Length':'9999999'}),response('x'.repeat(131073)),response('{oops'),new Response(new Uint8Array([0xff]),{headers:{'Content-Type':'application/json'}}),response('{"coins":{},"coins":{}}'),response('{"coins":{"'+ETH+'":{"price":1,"price":2}}}')];
 for(const item of cases){const read=createAssetPricesProxy({now:()=>T,fetchImpl:async()=>item});await assert.rejects(read(request([ETH])),e=>e.status===502||e.status===429);}
 const read=createAssetPricesProxy({now:()=>T,fetchImpl:async()=>{throw new Error('SUPPLIER_PRIVATE_DETAIL');}});await assert.rejects(read(request([ETH])),e=>!e.message.includes('PRIVATE'));
});
test('cancelled reads do not dispatch; time moving backwards fails closed',async()=>{
 let at=T,calls=0;const read=createAssetPricesProxy({now:()=>at,fetchImpl:async()=>{calls++;return response({coins:{}});}});const abort=new AbortController();abort.abort();await assert.rejects(read(request([ETH]),abort.signal));assert.equal(calls,0);
 await read(request([ETH]));at--;await assert.rejects(read(request([ETH])),{status:502});assert.equal(calls,1);
});

test('even a buggy trusted port using the exported error class cannot expose its private error text',async()=>{
 for(const error of [new AssetPricesError(502,'SYNTHETIC_PRIVATE_DETAIL'),new AssetPricesError(200,'SYNTHETIC_PRIVATE_DETAIL'),'SYNTHETIC_PRIVATE_DETAIL',Object.defineProperty({},'status',{get(){assert.fail('error getter executed');}})]){
  const read=createAssetPricesProxy({now:()=>T,fetchImpl:async()=>{throw error;}});
  await assert.rejects(read(request([ETH])),{status:502,message:'Asset prices are unavailable. Values remain unknown.'});
 }
});
