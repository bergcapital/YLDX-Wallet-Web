// SPDX-License-Identifier: Apache-2.0
import test from 'node:test';
import assert from 'node:assert/strict';
import {AssetPriceRepository} from '../web/app-valuation-repository.mjs';
const A='ethereum:0x'+'1'.repeat(40),B='base:0x'+'2'.repeat(40);
const response=(body,headers={'content-type':'application/json'})=>new Response(body,{status:200,headers});
test('price read is inert until explicit current call and sends only bounded sorted contract IDs to fixed same origin',async()=>{
 const calls=[],repo=new AssetPriceRepository({fetchImpl:async(...args)=>{calls.push(args);return response('{"synthetic":true}');}});assert.equal(calls.length,0);
 const ids=[A,'coingecko:ethereum',B];assert.deepEqual(await repo.current(ids),{synthetic:true});assert.deepEqual(ids,[A,'coingecko:ethereum',B]);
 assert.equal(calls[0][0],'/api/prices/current?assets='+encodeURIComponent([...ids].sort().join(',')));const options=calls[0][1];
 assert.equal(options.method,'GET');assert.equal(options.credentials,'omit');assert.equal(options.cache,'no-store');assert.equal(options.redirect,'error');assert.equal(options.referrerPolicy,'no-referrer');assert.deepEqual(options.headers,{Accept:'application/json'});assert.equal(Object.hasOwn(options,'body'),false);
});
test('caller cannot retarget provider, add wallet/private identity, duplicate IDs or unbounded prices',async()=>{
 let calls=0;const repo=new AssetPriceRepository({fetchImpl:async()=>{calls++;return response('{}');}});
 for(const ids of [[],[A,A],['https://evil.example/'],['ethereum:0x'+'A'.repeat(40)],['sepolia:0x'+'1'.repeat(40)],['ethereum:0x'+'0'.repeat(40)],[{address:'private'}],Array.from({length:61},(_,i)=>'ethereum:0x'+(i+1).toString(16).padStart(40,'0'))])await assert.rejects(repo.current(ids),/ASSET_IDS/);
 assert.equal(calls,0);
});
test('pre-cancelled and mid-request cancellation reject without returning late price data',async()=>{
 const pre=new AbortController();pre.abort();let calls=0;const first=new AssetPriceRepository({fetchImpl:async()=>{calls++;return response('{}');}});await assert.rejects(first.current([A],{signal:pre.signal}),{name:'AbortError'});assert.equal(calls,0);
 let release;const late=new AssetPriceRepository({fetchImpl:()=>new Promise(resolve=>{release=resolve;})}),cancel=new AbortController(),pending=late.current([A],{signal:cancel.signal});cancel.abort();await assert.rejects(pending,{name:'AbortError'});release(response('{}'));
});
test('whole request deadline covers an upstream that ignores cancellation',async()=>{
 const repo=new AssetPriceRepository({fetchImpl:()=>new Promise(()=>{}),timeoutMs:10});await assert.rejects(repo.current([A]),/PRICE_TIMEOUT/);
});
test('deadline also bounds a body stream which never completes',async()=>{
 let cancelled=false;const stream=new ReadableStream({pull(){return new Promise(()=>{});},cancel(){cancelled=true;}}),repo=new AssetPriceRepository({fetchImpl:async()=>response(stream),timeoutMs:10});
 await assert.rejects(repo.current([A]),/PRICE_TIMEOUT/);assert.equal(cancelled,true);
});
test('HTTP errors, non-JSON, oversized declared/chunked bodies and malformed UTF8 are rejected',async()=>{
 const fixtures=[new Response('private upstream error',{status:503,headers:{'content-type':'application/json'}}),response('{}',{'content-type':'text/html'}),response('{}',{'content-type':'application/json','content-length':'65537'}),response('x'.repeat(65537)),response(new Uint8Array([0xc3,0x28])),response('{invalid}')];
 for(const item of fixtures){const repo=new AssetPriceRepository({fetchImpl:async()=>item});await assert.rejects(repo.current([A]));}
});
test('bounded UTF8 chunk split is decoded only after complete streaming',async()=>{
 const bytes=new TextEncoder().encode('{"source":"é"}'),stream=new ReadableStream({start(c){c.enqueue(bytes.slice(0,12));c.enqueue(bytes.slice(12));c.close();}}),repo=new AssetPriceRepository({fetchImpl:async()=>response(stream)});
 assert.deepEqual(await repo.current([A]),{source:'é'});
});
