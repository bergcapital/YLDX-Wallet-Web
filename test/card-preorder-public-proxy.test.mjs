// SPDX-License-Identifier: Apache-2.0
// Offline canonical public-sale fixtures only; no order, payment or private read.
import test from 'node:test';
import assert from 'node:assert/strict';
import {createCardPreorderPublicProxy,cardPreorderPublicReadRequest,sanitizeCardPreorderPublicSale,CardPreorderPublicReadError,CARD_PREORDER_PUBLIC_SOURCE} from '../tool/card-preorder-public-proxy.mjs';
const START=1800000000000,request=()=>({kind:'sale'}),url=path=>new URL(path,'https://wallet.yldx.ai');
function raw(){return {schema:'defiguru.wallet-card-sale.v2',chainId:8453,paymentToken:'0x833589fcd6edb6e08f4c7c32d4f71b54bda02913',recipient:'0xa6e9fe50150c5f51acab892e0089ef49eccb5cd7',launchTarget:200,status:'ready',customArtworkEnabled:true,paidCards:3,uniqueBuyers:3,firstTierRemaining:197,nextPriceUsd:100,finality:'safe'};}
function unavailable(){const value={...raw(),status:'unavailable',customArtworkEnabled:false,paidCards:null,uniqueBuyers:null,firstTierRemaining:null,nextPriceUsd:null};delete value.finality;return value;}
const response=(value=raw(),headers={})=>new Response(JSON.stringify(value),{headers:{'content-type':'application/json',...headers}});
const status=expected=>error=>{assert.ok(error instanceof CardPreorderPublicReadError);assert.equal(error.status,expected);assert.doesNotMatch(error.message,/SENSITIVE|PRIVATE|https:|signature|cookie/i);return true;};
function fixture(handler){let time=START;const calls=[],read=createCardPreorderPublicProxy({now:()=>time,fetchImpl:async(...args)=>{calls.push(args);return handler?handler(...args):response();}});return {read,calls,advance:ms=>{time+=ms;}};}

test('preorder route permits exact GET and refuses queries, credentials, fragments and other capabilities',()=>{
  assert.deepEqual(cardPreorderPublicReadRequest(url('/api/cards/preorders/sale')),request());
  for(const path of ['/api/cards/preorders/sale?url=https://other.invalid','/api/cards/preorders/sale?token=SENSITIVE','/api/cards/preorders/sale?x=1&x=2','/api/cards/preorders/sale#private'])assert.throws(()=>cardPreorderPublicReadRequest(url(path)),status(400));
  assert.throws(()=>cardPreorderPublicReadRequest(new URL('https://user:pass@wallet.yldx.ai/api/cards/preorders/sale')),status(400));
  for(const method of ['POST','PUT','DELETE','HEAD','get'])assert.throws(()=>cardPreorderPublicReadRequest(url('/api/cards/preorders/sale'),method),status(405));
  for(const path of ['/api/cards/preorders/sale/','/api/cards/preorders/%73ale','/api/cards/preorders/orders','/api/cards/preorders/intents','/get-card'])assert.throws(()=>cardPreorderPublicReadRequest(url(path)),status(404));
  assert.throws(()=>cardPreorderPublicReadRequest(new URL('file:///api/cards/preorders/sale')),status(404));
});

test('direct capability cannot supply a URL, identity, authorization, prototype or getter',async()=>{
  let touched=0;for(const value of [null,[],{},Object.create(request()),{kind:'orders'},{kind:'sale',url:'https://other.invalid'},{kind:'sale',Cookie:'SENSITIVE'},{kind:'sale',Authorization:'SENSITIVE'},{get kind(){touched++;return 'sale';}}]){const f=fixture();await assert.rejects(f.read(value),status(400));assert.equal(f.calls.length,0);}assert.equal(touched,0);
});

test('one fixed anonymous GET produces only immutable aggregates and source/freshness, never payment instructions',async()=>{
  const f=fixture(),value=await f.read(request());assert.equal(f.calls.length,1);const [target,o]=f.calls[0];assert.equal(target,CARD_PREORDER_PUBLIC_SOURCE);assert.equal(o.method,'GET');assert.equal(o.credentials,'omit');assert.equal(o.cache,'no-store');assert.equal(o.redirect,'error');assert.equal(o.referrerPolicy,'no-referrer');assert.equal(o.body,undefined);assert.deepEqual([...new Headers(o.headers)],[['accept','application/json']]);
  assert.deepEqual(Object.keys(value),['schema','source','observedAt','expiresAt','status','launchTarget','paidCards','uniqueBuyers','firstTierRemaining','nextPriceUsd','customArtworkEnabled','finality','quote','purchaseEnabled']);assert.equal(value.schema,'yldx.card-preorder-public-sale.v1');assert.equal(value.source,CARD_PREORDER_PUBLIC_SOURCE);assert.equal(Date.parse(value.expiresAt)-Date.parse(value.observedAt),15000);assert.equal(value.paidCards,3);assert.equal(value.uniqueBuyers,3);assert.equal(value.firstTierRemaining,197);assert.equal(value.nextPriceUsd,'100.00');assert.equal(value.finality,'safe');assert.equal(value.quote,false);assert.equal(value.purchaseEnabled,false);assert.ok(Object.isFrozen(value));assert.ok(Buffer.byteLength(JSON.stringify(value))<=4096);assert.doesNotMatch(JSON.stringify(value),/chainId|paymentToken|recipient|"wallet"|orderId|txHash|SENSITIVE/);
});

test('ready zero is explicit data while canonical unavailable statistics remain null, including disabled artwork',()=>{
  const zero={...raw(),paidCards:0,uniqueBuyers:0,firstTierRemaining:200};assert.equal(sanitizeCardPreorderPublicSale(zero,START).paidCards,0);
  for(const value of [unavailable(),{...unavailable(),finality:null}]){const out=sanitizeCardPreorderPublicSale(value,START);assert.equal(out.status,'unavailable');assert.equal(out.customArtworkEnabled,false);for(const field of ['launchTarget','paidCards','uniqueBuyers','firstTierRemaining','nextPriceUsd','finality'])assert.equal(out[field],null);assert.equal(out.quote,false);assert.equal(out.purchaseEnabled,false);}
  for(const change of [v=>v.paidCards=0,v=>v.uniqueBuyers=0,v=>v.nextPriceUsd=0,v=>v.firstTierRemaining=0,v=>v.customArtworkEnabled=true,v=>v.finality='safe']){const value=unavailable();change(value);assert.throws(()=>sanitizeCardPreorderPublicSale(value,START),status(502));}
});

test('discounted remaining is independent inventory, not inferred from paid orders or reservations',()=>{
  // Canonical allocation includes reserved discounted slots and paid firstTierQuantity,
  // not all paid quantities. Later-tier paid orders can coexist with released slots.
  for(const [paid,buyers,remaining]of [[3,3,190],[0,0,0],[210,4,50],[1000000,10,200]]){const value={...raw(),paidCards:paid,uniqueBuyers:buyers,firstTierRemaining:remaining,nextPriceUsd:remaining?100:200};const out=sanitizeCardPreorderPublicSale(value,START);assert.equal(out.firstTierRemaining,remaining);assert.equal(out.paidCards,paid);}
  for(const remaining of [-1,-0,200.5,201,null,'197'])assert.throws(()=>sanitizeCardPreorderPublicSale({...raw(),firstTierRemaining:remaining},START),status(502));
});

test('identity pins, aggregate consistency, safe finality and exact bounded prices fail closed',()=>{
  const changes=[v=>v.schema='unsupported',v=>v.chainId=1,v=>v.paymentToken='0x'+'0'.repeat(40),v=>v.recipient='0x'+'1'.repeat(40),v=>v.launchTarget=201,v=>v.status='paid',v=>v.customArtworkEnabled=false,v=>v.finality='latest',v=>v.uniqueBuyers=4,v=>v.uniqueBuyers=0,v=>v.paidCards=0,v=>delete v.finality];
  for(const field of ['paidCards','uniqueBuyers'])for(const replacement of [null,undefined,-1,-0,1.5,1000001,'3'])changes.push(v=>v[field]=replacement);
  for(const replacement of [0,-0,-1,'100',NaN,Infinity,0.001,100.001,1000000])changes.push(v=>v.nextPriceUsd=replacement);
  for(const change of changes){const value=raw();change(value);assert.throws(()=>sanitizeCardPreorderPublicSale(value,START),status(502));}
  assert.equal(sanitizeCardPreorderPublicSale({...raw(),nextPriceUsd:0.29},START).nextPriceUsd,'0.29');assert.equal(sanitizeCardPreorderPublicSale({...raw(),nextPriceUsd:100.5},START).nextPriceUsd,'100.50');
  const caps=raw();caps.paymentToken=caps.paymentToken.toUpperCase().replace('0X','0x');caps.recipient=caps.recipient.toUpperCase().replace('0X','0x');assert.equal(sanitizeCardPreorderPublicSale(caps,START).status,'ready');
});

test('unknown private fields, getters, inherited fields and invalid observation clocks cannot enter output',()=>{
  let touched=0;const getter=raw();Object.defineProperty(getter,'paidCards',{get(){touched++;return 3;},enumerable:true});for(const value of [{...raw(),privateOrders:['SENSITIVE']},getter,Object.create(raw()),[],null])assert.throws(()=>sanitizeCardPreorderPublicSale(value,START),status(502));assert.equal(touched,0);
  for(const at of [-1,NaN,Infinity,1.5,253402300785000])assert.throws(()=>sanitizeCardPreorderPublicSale(raw(),at),status(502));
});

test('fifteen-second cache retains original observation and expires without stale fallback',async()=>{
  let broken=false;const f=fixture(()=>broken?new Response('SENSITIVE',{status:503}):response()),first=await f.read(request());f.advance(14999);assert.equal(await f.read(request()),first);assert.equal(f.calls.length,1);f.advance(1);broken=true;await assert.rejects(f.read(request()),status(502));assert.equal(f.calls.length,2);await assert.rejects(f.read(request()),status(429));f.advance(1000);broken=false;const renewed=await f.read(request());assert.notEqual(renewed.observedAt,first.observedAt);assert.equal(f.calls.length,3);
});

test('one inflight operation and one-second attempt budget bound failures and concurrent refreshes',async()=>{
  let release;const f=fixture(()=>new Promise(resolve=>{release=resolve;})),pending=f.read(request());await assert.rejects(f.read(request()),status(429));assert.equal(f.calls.length,1);release(response());await pending;
  const failed=fixture(()=>{throw Error('SENSITIVE_PROVIDER_DIAGNOSTIC');});await assert.rejects(failed.read(request()),status(502));failed.advance(999);await assert.rejects(failed.read(request()),status(429));assert.equal(failed.calls.length,1);failed.advance(1);await assert.rejects(failed.read(request()),status(502));assert.equal(failed.calls.length,2);
});

test('cancellation settles ignored abort and a late cancelled response cannot seed the observation cache',async()=>{
  let release,hanging=true;const f=fixture(()=>hanging?new Promise(resolve=>{release=resolve;}):response()),controller=new AbortController(),pending=f.read(request(),controller.signal);controller.abort();await assert.rejects(pending,status(499));assert.equal(f.calls[0][1].signal.aborted,true);release(response());await Promise.resolve();f.advance(1000);hanging=false;await f.read(request());assert.equal(f.calls.length,2);const stopped=new AbortController();stopped.abort();await assert.rejects(f.read(request(),stopped.signal),status(499));assert.equal(f.calls.length,2);
});

test('eight-second total deadline settles an upstream ignoring abort and prevents delayed cache admission',async t=>{
  t.mock.timers.enable({apis:['setTimeout']});let release;const f=fixture(()=>new Promise(resolve=>{release=resolve;})),pending=f.read(request()),check=assert.rejects(pending,status(504));t.mock.timers.tick(7999);assert.equal(f.calls[0][1].signal.aborted,false);t.mock.timers.tick(1);await check;assert.equal(f.calls[0][1].signal.aborted,true);release(response());await Promise.resolve();
});

test('HTTP redirects, non-JSON, byte limits, invalid UTF8 and malformed payloads reveal no diagnostics or fake counts',async()=>{
  const redirected=()=>{const r=response();Object.defineProperty(r,'redirected',{value:true});return r;};const cases=[()=>new Response('SENSITIVE',{status:401}),()=>new Response('SENSITIVE',{status:429}),()=>new Response('SENSITIVE',{status:302,headers:{Location:'https://other.invalid'}}),redirected,()=>response(raw(),{'content-type':'text/html'}),()=>response(raw(),{'content-length':'4097'}),()=>response(raw(),{'content-length':'invalid'}),()=>new Response('x'.repeat(4097),{headers:{'content-type':'application/json'}}),()=>new Response(new Uint8Array([0xff]),{headers:{'content-type':'application/json'}}),()=>new Response('{SENSITIVE',{headers:{'content-type':'application/json'}}),()=>response({error:'SENSITIVE'})];for(const make of cases){const f=fixture(make);await assert.rejects(f.read(request()),status(502));assert.equal(f.calls.length,1);}
});
