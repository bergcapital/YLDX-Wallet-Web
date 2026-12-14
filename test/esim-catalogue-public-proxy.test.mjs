// SPDX-License-Identifier: Apache-2.0
import test from 'node:test';
import assert from 'node:assert/strict';
import {createEsimCataloguePublicProxy,esimCataloguePublicReadRequest,parseEsimRetailCatalogue,EsimCataloguePublicReadError} from '../tool/esim-catalogue-public-proxy.mjs';
const T=Date.parse('2026-12-11T01:00:00.000Z'),SOURCE='https://api.esimaccess.com/api/v1/open/package/list';
function fixture(country='IT',at=T){return {schema:'yldx.esim-retail-catalogue.v1',providerId:'esimaccess',source:SOURCE,country,platform:'web',observedAt:new Date(at).toISOString(),expiresAt:new Date(at+30000).toISOString(),pricingPolicyId:'policy-test-v1',plans:[{packageCode:'IT_TEST',name:'Italy · test package',coverage:{country,sourceField:'location',kind:'single-country'},retail:{kind:'fiat',currency:'USD',decimals:2,amount:'1234',chain:null,asset:null},priceBasis:'catalogue-entry-not-a-quote',dataType:'1',dataKind:'total-data',volumeBytes:'1073741824',allowancePeriod:'package',duration:7,durationUnit:'DAY',speed:'4G / 5G',fupPolicy:null,supportTopUpType:1,topupEligibilityVerified:false}],complete:false,truncated:false,quote:false,purchaseEnabled:false};}
const cap=country=>({kind:'catalogue',country}),response=value=>new Response(JSON.stringify(value),{headers:{'Content-Type':'application/json'}}),status=number=>error=>error instanceof EsimCataloguePublicReadError&&error.status===number;
test('country-only public capability cannot select a backend origin, platform, account or financial route',()=>{
 assert.deepEqual(esimCataloguePublicReadRequest(new URL('https://wallet.yldx.ai/api/esim/catalogue?country=IT')),cap('IT'));
 for(const suffix of ['', '?country=it','?country=ITA','?country=IT&country=GB','?country=IT&platform=web','?country=IT&url=http://untrusted.invalid','?country=IT#x'])assert.throws(()=>esimCataloguePublicReadRequest(new URL('https://wallet.yldx.ai/api/esim/catalogue'+suffix)),status(400));
 for(const method of ['POST','PUT','HEAD','DELETE'])assert.throws(()=>esimCataloguePublicReadRequest(new URL('https://wallet.yldx.ai/api/esim/catalogue?country=IT'),method),status(405));
 for(const path of ['/api/esim/order','/api/esim/balance','/api/esim/catalogue/'])assert.throws(()=>esimCataloguePublicReadRequest(new URL('https://wallet.yldx.ai'+path+'?country=IT')),status(404));
});
test('retail parser binds country and all four data/allowance meanings, never wholesale or purchase authority',()=>{
 const raw=fixture();raw.plans=[];for(const [i,[kind,period]]of ['total-data','daily-speed-reduced','daily-service-cutoff','daily-unlimited'].map((v,i)=>[v,i?'day':'package']).entries()){const plan=fixture().plans[0];plan.packageCode='kind-'+i;plan.dataType=String(i+1);plan.dataKind=kind;plan.allowancePeriod=period;raw.plans.push(plan);}
 raw.plans[0].name=' Italy · test package ';raw.plans[0].speed=' 4G / 5G ';raw.plans[0].fupPolicy=' Fair-use terms ';
 const value=parseEsimRetailCatalogue(raw,'IT',T);assert.equal(value.plans.length,4);assert.equal(value.plans[0].name,' Italy · test package ');assert.equal(value.plans[0].fupPolicy,' Fair-use terms ');assert.equal(value.plans[0].retail.amount,'1234');assert.equal(value.quote,false);assert.equal(value.purchaseEnabled,false);assert.equal(value.complete,false);assert.ok(Object.isFrozen(value)&&Object.isFrozen(value.plans)&&Object.isFrozen(value.plans[0].retail));assert.equal(JSON.stringify(value).includes('wholesale'),false);
});
test('strict response validation rejects private fields, zero/fake prices, changed scope and timing instead of assuming availability',()=>{
 const changes=[v=>v.wholesale='secret',v=>v.platform='telegram',v=>v.country='GB',v=>v.pricingPolicyId=123,v=>v.purchaseEnabled=true,v=>v.quote=true,v=>v.complete=true,v=>v.plans.push(v.plans[0]),v=>v.plans[0].retail.amount='0',v=>v.plans[0].retail.amount='01',v=>v.plans[0].retail.amount='1200000000000001',v=>v.plans[0].coverage.country='GB',v=>v.plans[0].coverage.sourceField='name',v=>v.plans[0].dataType='2',v=>v.plans[0].allowancePeriod='day',v=>v.plans[0].topupEligibilityVerified=true,v=>v.plans[0].iccid='private',v=>v.plans[0].volumeBytes='1.5',v=>v.plans[0].duration=0,v=>v.plans[0].duration=3661,v=>v.plans[0].fupPolicy='x'.repeat(8193),v=>v.expiresAt=new Date(T).toISOString(),v=>v.expiresAt=new Date(T+30001).toISOString(),v=>{v.observedAt=new Date(T+5001).toISOString();v.expiresAt=new Date(T+35001).toISOString();}];
 for(const change of changes){const raw=fixture();change(raw);assert.throws(()=>parseEsimRetailCatalogue(raw,'IT',T),EsimCataloguePublicReadError);}
 const getter=fixture();let calls=0;Object.defineProperty(getter,'plans',{get(){calls++;return [];},enumerable:true});assert.throws(()=>parseEsimRetailCatalogue(getter,'IT',T));assert.equal(calls,0);
 const sparse=fixture();sparse.plans=Array(1);assert.throws(()=>parseEsimRetailCatalogue(sparse,'IT',T));
});
test('fixed anonymous internal transport forwards no caller identity and preserves the exact retail observation',async()=>{
 let calls=0;const proxy=createEsimCataloguePublicProxy({now:()=>T,fetchImpl:async(url,options)=>{calls++;assert.equal(url.href,'http://yldx-wallet-esim-catalogue-live-20261211-r1:8795/v1/catalogue?country=IT');assert.equal(options.method,'GET');assert.deepEqual(options.headers,{Accept:'application/json'});assert.equal(options.credentials,'omit');assert.equal(options.redirect,'error');assert.equal(options.referrerPolicy,'no-referrer');assert.equal(options.body,undefined);return response(fixture());}});
 const result=await proxy(cap('IT'));assert.equal(calls,1);assert.equal(result.source,SOURCE);assert.equal(result.observedAt,new Date(T).toISOString());assert.equal(result.plans[0].retail.amount,'1234');assert.equal(result.platform,'web');
});
test('country cache keeps backend expiry, enforces one global flight and does not serve expired plans on failure',async()=>{
 let time=T,calls=0,release;const proxy=createEsimCataloguePublicProxy({now:()=>time,fetchImpl:async url=>{calls++;if(calls===1)return new Promise(resolve=>{release=()=>resolve(response(fixture(url.searchParams.get('country'),time)));});if(calls===2)return response(fixture(url.searchParams.get('country'),time));return new Response('private failure',{status:503});}});
 const first=proxy(cap('IT'));const cancel=new AbortController(),queued=proxy(cap('GB'),cancel.signal);
 assert.equal(calls,1);cancel.abort();await assert.rejects(queued,status(499));release();const value=await first;assert.equal(await proxy(cap('IT')),value);assert.equal(calls,1);time+=30000;const fresh=await proxy(cap('IT'));assert.notEqual(fresh,value);time+=30000;await assert.rejects(proxy(cap('IT')),status(503));assert.equal(calls,3);time--;await assert.rejects(proxy(cap('GB')),status(429));
});
test('misconfiguration, HTML, redirects, huge and malformed bodies have bounded sanitized failures',async()=>{
 for(const make of [()=>new Response('provider-key private',{status:503}),()=>new Response('<html>secret</html>',{headers:{'Content-Type':'text/html'}}),()=>new Response('{}',{headers:{'Content-Type':'application/json','Content-Length':'65537'}}),()=>new Response('x'.repeat(65537),{headers:{'Content-Type':'application/json'}}),()=>new Response(new Uint8Array([0xc3,0x28]),{headers:{'Content-Type':'application/json'}}),()=>Object.defineProperty(response(fixture()),'redirected',{value:true})]){
  const proxy=createEsimCataloguePublicProxy({now:()=>T,fetchImpl:async()=>make()});await assert.rejects(proxy(cap('IT')),error=>error instanceof EsimCataloguePublicReadError&&!/private|provider-key|<html>/.test(error.message));
 }
 const oversized=fixture();oversized.plans=[];for(let i=0;i<10;i++){const p=fixture().plans[0];p.packageCode='large-'+i;p.fupPolicy='x'.repeat(8192);oversized.plans.push(p);}assert.throws(()=>parseEsimRetailCatalogue(oversized,'IT',T));
});
test('invalid capability getters are not invoked and pre-aborted input never reaches transport',async()=>{
 let calls=0,touched=0;const proxy=createEsimCataloguePublicProxy({now:()=>T,fetchImpl:async()=>{calls++;return response(fixture());}}),input={kind:'catalogue'};Object.defineProperty(input,'country',{enumerable:true,get(){touched++;return 'IT';}});await assert.rejects(proxy(input),status(400));assert.equal(touched,0);const controller=new AbortController();controller.abort();await assert.rejects(proxy(cap('IT'),controller.signal),status(499));assert.equal(calls,0);
});
test('timeout and final-body cancellation remain unavailable and cannot populate a late cache',async()=>{
 const timeout=createEsimCataloguePublicProxy({now:()=>T,timeoutMs:10,fetchImpl:()=>new Promise(()=>{})});await assert.rejects(timeout(cap('IT')),status(504));
 const controller=new AbortController(),payload=new TextEncoder().encode(JSON.stringify(fixture()));let count=0,time=T;
 const proxy=createEsimCataloguePublicProxy({now:()=>time,fetchImpl:async()=>{count++;if(count>1)return response(fixture('IT',time));let sent=false;return {ok:true,headers:new Headers({'Content-Type':'application/json'}),body:{getReader:()=>({async read(){if(!sent){sent=true;return {done:false,value:payload};}controller.abort();return {done:true};},async cancel(){},releaseLock(){}})}};}});
 await assert.rejects(proxy(cap('IT'),controller.signal),status(499));time+=1000;assert.equal((await proxy(cap('IT'))).country,'IT');assert.equal(count,2);
});

test('real-time back-to-back country reads are paced, same-country overlap shares one request',async()=>{
 const starts=[];
 const proxy=createEsimCataloguePublicProxy({fetchImpl:async url=>{
   const code=url.searchParams.get('country');
   starts.push([code,Date.now()]);return response(fixture(code,Date.now()));
 }});
 assert.equal((await proxy(cap('IT'))).country,'IT');
 const second=proxy(cap('GB')),third=proxy(cap('GB'));
 assert.equal(starts.length,1);
 const [a,b]=await Promise.all([second,third]);
 assert.equal(a,b);assert.equal(a.country,'GB');assert.equal(a.purchaseEnabled,false);
 assert.deepEqual(starts.map(([c])=>c),['IT','GB']);assert.ok(starts[1][1]-starts[0][1]>=990);
});
test('one cancellation cannot poison other readers, overflow is bounded and queued cancellations never dispatch',async()=>{
 const gate=Promise.withResolvers();let calls=0;
 const read=createEsimCataloguePublicProxy({now:()=>T,fetchImpl:async()=>{calls++;return gate.promise;}});
 const c=new AbortController(),d=new AbortController();
 const first=read(cap('IT'),c.signal),second=read(cap('IT'));
 const pending=['FR','ES','JP'].map(country=>read(cap(country),d.signal));
 await assert.rejects(read(cap('DE')),status(429));
 const third=read(cap('IT'));await assert.rejects(read(cap('IT')),status(429));
 c.abort();d.abort();await Promise.all([first,...pending].map(job=>assert.rejects(job,status(499))));
 gate.resolve(response(fixture('IT',T)));
 assert.equal(await second,await third);assert.equal(calls,1);
});
test('timeout includes time queued and late results cannot cache or release a stuck physical call',async()=>{
 const gate=Promise.withResolvers();let calls=0,time=T;
 const read=createEsimCataloguePublicProxy({timeoutMs:40,now:()=>time,fetchImpl:async()=>{
   if(++calls===1)return gate.promise;return response(fixture('IT',time));
 }});
 await Promise.all(['IT','GB'].map(country=>assert.rejects(read(cap(country)),status(504))));
 time+=1100;await assert.rejects(read(cap('IT')),status(429));assert.equal(calls,1);
 gate.resolve(response(fixture('IT',time)));await new Promise(r=>setImmediate(r));
 assert.equal((await read(cap('IT'))).country,'IT');assert.equal(calls,2);
});
test('provider rate limits still propagate once without reattempts',async()=>{
 let calls=0;
 const read=createEsimCataloguePublicProxy({fetchImpl:async()=>{calls++;return new Response('private',{status:429});}});
 await Promise.all([assert.rejects(read(cap('IT')),status(429)),assert.rejects(read(cap('IT')),status(429))]);
 assert.equal(calls,1);
});
