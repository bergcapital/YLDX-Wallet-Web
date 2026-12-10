// SPDX-License-Identifier: Apache-2.0
// Offline public terms only. No account, issuance, auth, funding or payment calls.
import test from 'node:test';
import assert from 'node:assert/strict';
import {createCardsPublicProxy,cardsPublicReadRequest,sanitizeCardsPublicTerms,CardsPublicReadError,CARDS_PUBLIC_SOURCES} from '../tool/cards-public-proxy.mjs';
const START=1800000000000,request=()=>({kind:'terms'}),url=path=>new URL(path,'https://wallet.yldx.ai');
function raw(){return {version:{api_version:'1.0.0',docs_version:'0b4a6d795037',docs:{secret:'STRIP_DOCS'},note:'STRIP_NOTE'},prices:{note:'STRIP_NOTE',products:[{product:'usa_prepaid_card',route:'/get-card',amount_currencies:['USD'],min_amount:5,max_amount:1000,fee_rate:0,min_fee:0},{product:'international_prepaid_card',route:'/order-intl-card',amount_currencies:['USD'],min_amount:100,max_amount:1000,fee_rate:0.038,min_fee:0},{product:'card_balance_funding',route:'/fund-card-balance',amount_currencies:['USD'],min_amount:5,max_amount:10000,fee_rate:0,min_fee:0},{product:'gift_card',route:'/order-gift-card',private:'STRIP_CUSTOMER'}]},coverage:{products:[{product:'usa_prepaid_card',route:'/get-card',countries:['US']},{product:'international_prepaid_card',route:'/order-intl-card',countries:null},{product:'reloadable_card',route:'/create-reloadable-card',countries:null,unavailable_countries:['AF','RU'],unavailable_us_states:['AZ','WA']}]}};}
const response=(value,headers={})=>new Response(JSON.stringify(value),{headers:{'content-type':'application/json',...headers}});
const status=expected=>error=>{assert.ok(error instanceof CardsPublicReadError);assert.equal(error.status,expected);assert.doesNotMatch(error.message,/SENSITIVE|STRIP|private|customer/i);return true;};
function fixture(handler){let time=START;const calls=[],read=createCardsPublicProxy({now:()=>time,fetchImpl:async(...args)=>{calls.push(args);if(handler)return handler(...args);const index=CARDS_PUBLIC_SOURCES.indexOf(args[0]);return response(raw()[['version','prices','coverage'][index]]);}});return {read,calls,advance:ms=>{time+=ms;}};}

test('route capability allows exact anonymous GET with no caller-supplied path, query, credentials or hash',()=>{
  assert.deepEqual(cardsPublicReadRequest(url('/api/cards/laso/terms')),{kind:'terms'});
  for(const path of ['/api/cards/laso/terms?url=https://other.invalid','/api/cards/laso/terms?token=SENSITIVE','/api/cards/laso/terms?x=1&x=2','/api/cards/laso/terms#private'])assert.throws(()=>cardsPublicReadRequest(url(path)),status(400));
  assert.throws(()=>cardsPublicReadRequest(new URL('https://user:pass@wallet.yldx.ai/api/cards/laso/terms')),status(400));
  for(const method of ['POST','PUT','DELETE','HEAD','get'])assert.throws(()=>cardsPublicReadRequest(url('/api/cards/laso/terms'),method),status(405));
  for(const path of ['/api/cards/laso/terms/','/api/cards/laso/%74erms','/get-card','/order-intl-card','/fund-card-balance','/get-card-data','/auth'])assert.throws(()=>cardsPublicReadRequest(url(path)),status(404));
});

test('proxy refuses arbitrary URLs, identity, headers, inherited fields and accessors before any fetch',async()=>{
  let touched=0;for(const value of [null,[],{},Object.create({kind:'terms'}),{kind:'account'},{kind:'terms',url:'https://other.invalid'},{kind:'terms',Cookie:'SENSITIVE'},{kind:'terms',Authorization:'SENSITIVE'},{get kind(){touched++;return 'terms';}}]){const f=fixture();await assert.rejects(f.read(value),status(400));assert.equal(f.calls.length,0);}assert.equal(touched,0);
});

test('exact three fixed GETs carry no identity or body and return only immutable bounded public fields',async()=>{
  const f=fixture(),value=await f.read(request());assert.deepEqual(f.calls.map(row=>row[0]),CARDS_PUBLIC_SOURCES);
  for(const [,o]of f.calls){assert.equal(o.method,'GET');assert.equal(o.credentials,'omit');assert.equal(o.redirect,'error');assert.equal(o.cache,'no-store');assert.equal(o.referrerPolicy,'no-referrer');assert.equal(o.body,undefined);assert.deepEqual([...new Headers(o.headers)],[['accept','application/json']]);}
  assert.deepEqual(Object.keys(value),['schema','provider','sources','observedAt','expiresAt','version','products','accountApi','quote','purchaseEnabled']);assert.equal(value.schema,'yldx.cards-public-terms.v1');assert.equal(value.provider,'laso');assert.equal(Date.parse(value.expiresAt)-Date.parse(value.observedAt),30000);assert.deepEqual(value.version,{api:'1.0.0',docs:'0b4a6d795037'});assert.deepEqual(value.products.map(v=>v.id),['usa_prepaid_card','international_prepaid_card','reloadable_card','card_balance_funding']);assert.equal(value.products[1].pricing.feeBps,380);assert.equal(value.products[2].pricing,null);assert.equal(value.products[3].countryRules,null);assert.equal(value.products[1].countryRules.countries,null);assert.equal(value.accountApi,'NOT_BOUND');assert.equal(value.quote,false);assert.equal(value.purchaseEnabled,false);assert.ok(Buffer.byteLength(JSON.stringify(value))<=8192);
  assert.doesNotMatch(JSON.stringify(value),/STRIP|route|note|private|customer|fund-card-balance|order-intl-card/);assert.ok(Object.isFrozen(value)&&Object.isFrozen(value.products)&&Object.isFrozen(value.products[0])&&Object.isFrozen(value.products[0].pricing)&&Object.isFrozen(value.products[0].countryRules)&&Object.isFrozen(value.products[0].countryRules.countries));
});

test('discarded private or payment getters are not accessed and unknown issuance price is never a zero price',()=>{
  const input=raw();for(const obj of [input.version,input.prices,input.coverage,...input.prices.products,...input.coverage.products])Object.defineProperty(obj,'private',{get(){assert.fail('Private fields must never be read');},enumerable:true});input.prices.products[0].min_amount=0.29;input.prices.products[0].min_fee=0.01;input.prices.products[1].fee_rate=0.0001;const out=sanitizeCardsPublicTerms(input,START);assert.equal(out.products[0].pricing.minAmount,'0.29');assert.equal(out.products[0].pricing.minFee,'0.01');assert.equal(out.products[1].pricing.feeBps,1);assert.equal(out.products[2].pricing,null);assert.equal(out.products[0].countryRules.unavailableCountries,null);
});

test('money precision, currencies, required rows, duplicate IDs and invalid fee rates fail closed',()=>{
  const changes=[v=>v.version.api_version='<script>',v=>v.version.docs_version='UNVERIFIED',v=>v.prices.products.pop()&&v.prices.products.pop(),v=>v.prices.products.push({...v.prices.products[0]}),v=>v.coverage.products.pop(),v=>v.prices.products[0].amount_currencies=['USD','EUR'],v=>v.prices.products[0].amount_currencies=['EUR'],v=>v.prices.products[0].min_amount=0,v=>v.prices.products[0].max_amount=1,v=>v.prices.products[0].product='<script>',v=>v.prices.products=Array(33).fill(v.prices.products[0])];
  for(const price of [-1,-0,NaN,Infinity,'6',0.001,100000000,1.005])changes.push(v=>v.prices.products[0].min_amount=price);
  for(const fee of [-0,-1,'0',0.00001,1.0001,Infinity])changes.push(v=>v.prices.products[0].fee_rate=fee);
  for(const change of changes){const input=raw();change(input);assert.throws(()=>sanitizeCardsPublicTerms(input,START),status(502));}
});

test('country lists remain null versus empty and reject duplicates, oversized sets, sparse arrays and getters',()=>{
  const input=raw();input.coverage.products[0].countries=[];assert.deepEqual(sanitizeCardsPublicTerms(input,START).products[0].countryRules.countries,[]);
  for(const change of [v=>v.coverage.products[0].countries=['US','US'],v=>v.coverage.products[0].countries=['Us'],v=>v.coverage.products[0].countries=['<script>'],v=>v.coverage.products[0].countries=Array(251).fill('US'),v=>v.coverage.products[0].countries=Array(1),v=>Object.defineProperty(v.coverage.products[0].countries,'0',{get(){assert.fail('Getter must not execute');},enumerable:true}),v=>Object.defineProperty(v.prices.products,'0',{get(){assert.fail('Getter must not execute');},enumerable:true})]){const value=raw();change(value);assert.throws(()=>sanitizeCardsPublicTerms(value,START),status(502));}
  for(const now of [-1,NaN,Infinity,1.5,253402300770000])assert.throws(()=>sanitizeCardsPublicTerms(raw(),now),status(502));
});

test('thirty-second cache keeps original observation, expires exactly, and cannot return stale terms after failure',async()=>{
  let broken=false;const f=fixture((target)=>broken?new Response('SENSITIVE',{status:503}):response(raw()[['version','prices','coverage'][CARDS_PUBLIC_SOURCES.indexOf(target)]]));const first=await f.read(request());f.advance(29999);assert.equal(await f.read(request()),first);assert.equal(f.calls.length,3);f.advance(1);broken=true;await assert.rejects(f.read(request()),status(502));assert.equal(f.calls.length,6);await assert.rejects(f.read(request()),status(429));f.advance(1000);broken=false;const next=await f.read(request());assert.notEqual(next.observedAt,first.observedAt);assert.equal(f.calls.length,9);
});

test('one inflight operation and one-second attempt budget bound all three reads including failure',async()=>{
  const releases=[];const f=fixture(()=>new Promise(resolve=>releases.push(resolve))),pending=f.read(request());await assert.rejects(f.read(request()),status(429));assert.equal(f.calls.length,3);releases.forEach((release,i)=>release(response(raw()[['version','prices','coverage'][i]])));await pending;
  const bad=fixture(()=>{throw Error('SENSITIVE_PROVIDER_DIAGNOSTIC');});await assert.rejects(bad.read(request()),status(502));bad.advance(999);await assert.rejects(bad.read(request()),status(429));assert.equal(bad.calls.length,3);bad.advance(1);await assert.rejects(bad.read(request()),status(502));assert.equal(bad.calls.length,6);
});

test('external cancellation fences ignored AbortSignal and late responses cannot seed cache',async()=>{
  const releases=[];let hanging=true;const f=fixture(target=>hanging?new Promise(resolve=>releases.push(resolve)):response(raw()[['version','prices','coverage'][CARDS_PUBLIC_SOURCES.indexOf(target)]])),controller=new AbortController(),pending=f.read(request(),controller.signal);controller.abort();await assert.rejects(pending,status(499));assert.ok(f.calls.every(([,o])=>o.signal.aborted));releases.forEach((release,i)=>release(response(raw()[['version','prices','coverage'][i]])));await Promise.resolve();hanging=false;f.advance(1000);await f.read(request());assert.equal(f.calls.length,6);const stopped=new AbortController();stopped.abort();await assert.rejects(f.read(request(),stopped.signal),status(499));assert.equal(f.calls.length,6);
});

test('twelve-second total deadline settles an upstream ignoring abort and aborts all reads',async t=>{
  t.mock.timers.enable({apis:['setTimeout']});const releases=[],f=fixture(()=>new Promise(resolve=>releases.push(resolve))),pending=f.read(request()),check=assert.rejects(pending,status(504));t.mock.timers.tick(11999);assert.ok(f.calls.every(([,o])=>!o.signal.aborted));t.mock.timers.tick(1);await check;assert.ok(f.calls.every(([,o])=>o.signal.aborted));releases.forEach((release,i)=>release(response(raw()[['version','prices','coverage'][i]])));await Promise.resolve();
});

test('HTTP redirects, non-JSON, oversized bodies, invalid UTF8 and malformed upstream never leak diagnostics',async()=>{
  const cases=[()=>new Response('SENSITIVE',{status:429}),()=>new Response('SENSITIVE',{status:302,headers:{Location:'https://other.invalid'}}),()=>response({}, {'content-type':'text/html'}),()=>response({}, {'content-length':'8193'}),()=>response({}, {'content-length':'invalid'}),()=>new Response('x'.repeat(8193),{headers:{'content-type':'application/json'}}),()=>new Response('{SENSITIVE',{headers:{'content-type':'application/json'}}),()=>new Response(new Uint8Array([0xff]),{headers:{'content-type':'application/json'}})];
  for(const make of cases){const f=fixture(make);await assert.rejects(f.read(request()),status(502));assert.equal(f.calls.length,3);}
});
