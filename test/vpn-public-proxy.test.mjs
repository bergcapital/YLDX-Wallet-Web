// SPDX-License-Identifier: Apache-2.0
// Offline anonymous catalogue fixtures only; never accounts, devices or payments.
import test from 'node:test';
import assert from 'node:assert/strict';
import {createVpnPublicProxy,vpnPublicReadRequest,sanitizeVpnPublicPlans,VpnPublicReadError,VPN_PUBLIC_PLANS_SOURCE} from '../tool/vpn-public-proxy.mjs';
const START=1800000000000,request=()=>({kind:'plans'}),url=path=>new URL(path,'https://wallet.yldx.ai');
const raw=()=>({currency:'USD',projective:false,plans:[{id:'m1',months:1,priceUsd:6,maxDevices:5},{id:'m12',months:12,priceUsd:45,maxDevices:5}],trial:{days:7,maxDevices:3},payTo:[{address:'STRIP_PAYMENT_ADDRESS'}],account:{email:'STRIP_CUSTOMER'},auth:'STRIP_AUTH'});
const response=(value=raw(),headers={})=>new Response(JSON.stringify(value),{headers:{'content-type':'application/json',...headers}});
const status=expected=>error=>{assert.ok(error instanceof VpnPublicReadError);assert.equal(error.status,expected);assert.doesNotMatch(error.message,/SENSITIVE|STRIP|private|customer/i);return true;};
function fixture(handler){let time=START;const calls=[],read=createVpnPublicProxy({now:()=>time,fetchImpl:async(...args)=>{calls.push(args);return handler?handler(...args):response();}});return {read,calls,advance:ms=>{time+=ms;}};}

test('only exact GET public-plans route without parameters is supported',()=>{
  assert.deepEqual(vpnPublicReadRequest(url('/api/vpn/plans')),{kind:'plans'});
  for(const path of ['/api/vpn/plans?url=https://other.invalid','/api/vpn/plans?address=unused','/api/vpn/plans?x=1&x=2','/api/vpn/plans#private'])assert.throws(()=>vpnPublicReadRequest(url(path)),status(400));
  for(const method of ['POST','PUT','DELETE','HEAD','get'])assert.throws(()=>vpnPublicReadRequest(url('/api/vpn/plans'),method),status(405));
  for(const path of ['/api/vpn/plans/','/api/vpn/%70lans','/api/vpn/me','/api/vpn/devices','/api/vpn/payments'])assert.throws(()=>vpnPublicReadRequest(url(path)),status(404));
});

test('proxy capability rejects identity, arbitrary URLs, headers and getter requests before fetching',async()=>{
  let touched=0;for(const value of [null,[],{},Object.create({kind:'plans'}),{kind:'account'},{kind:'plans',url:'https://other.invalid'},{kind:'plans',Cookie:'SENSITIVE'},{kind:'plans',Authorization:'SENSITIVE'},{get kind(){touched++;return 'plans';}}]){const f=fixture();await assert.rejects(f.read(value),status(400));assert.equal(f.calls.length,0);}assert.equal(touched,0);
});

test('fixed upstream GET omits all caller identity and returns only bounded public price fields',async()=>{
  const f=fixture(),value=await f.read(request());assert.equal(f.calls.length,1);const [target,options]=f.calls[0];assert.equal(target,VPN_PUBLIC_PLANS_SOURCE);assert.equal(options.method,'GET');assert.equal(options.credentials,'omit');assert.equal(options.cache,'no-store');assert.equal(options.redirect,'error');assert.equal(options.referrerPolicy,'no-referrer');assert.equal(options.body,undefined);assert.deepEqual([...new Headers(options.headers)],[['accept','application/json']]);
  assert.deepEqual(Object.keys(value),['schema','source','observedAt','expiresAt','currency','projective','plans','trial']);assert.equal(value.schema,'yldx.vpn-public-plans.v1');assert.equal(value.source,VPN_PUBLIC_PLANS_SOURCE);assert.equal(Date.parse(value.expiresAt)-Date.parse(value.observedAt),30000);assert.deepEqual(value.plans[0],{id:'m1',months:1,priceUsd:'6.00',maxDevices:5});assert.deepEqual(value.trial,{days:7,maxDevices:3});assert.doesNotMatch(JSON.stringify(value),/STRIP|payTo|account|auth|address/);assert.ok(Object.isFrozen(value)&&Object.isFrozen(value.plans)&&Object.isFrozen(value.plans[0])&&Object.isFrozen(value.trial));
});

test('public sanitization never reads discarded payment or private properties and preserves exact cents',()=>{
  const input=raw();Object.defineProperty(input,'payTo',{get(){assert.fail('Private fields must not be accessed');}});input.plans[0].priceUsd=0.29;input.plans[0].clientConfig='STRIP_CONFIG';input.trial.token='STRIP_TOKEN';const value=sanitizeVpnPublicPlans(input,START);assert.equal(value.plans[0].priceUsd,'0.29');assert.doesNotMatch(JSON.stringify(value),/STRIP|token|Config/);
  const empty={currency:'USD',projective:true,plans:[]};assert.deepEqual(sanitizeVpnPublicPlans(empty,START).plans,[]);assert.equal(sanitizeVpnPublicPlans(empty,START).trial,null);assert.equal(sanitizeVpnPublicPlans(empty,START).projective,true);
});

test('invalid prices, IDs, duplicates, duration, capacity and trial data fail closed',()=>{
  const changes=[v=>v.currency='EUR',v=>v.projective='false',v=>v.plans.push({...v.plans[0]}),v=>v.plans[0].id='<script>',v=>v.plans[0].months=0,v=>v.plans[0].months=1.5,v=>v.plans[0].months=61,v=>v.plans[0].maxDevices=0,v=>v.plans[0].maxDevices=101,v=>v.trial.days=32,v=>v.trial.maxDevices=0,v=>v.plans=Array(25).fill(v.plans[0]),v=>v.plans=Array(1),v=>Object.defineProperty(v.plans,'0',{get(){assert.fail('Getter must not execute');},enumerable:true})];
  for(const price of [-1,-0,NaN,Infinity,'6',0.001,1000000,1.005])changes.push(v=>v.plans[0].priceUsd=price);
  for(const change of changes){const value=raw();change(value);assert.throws(()=>sanitizeVpnPublicPlans(value,START),status(502));}
});

test('cache retains its original observation only within thirty seconds; failures cannot return stale prices',async()=>{
  let broken=false;const f=fixture(()=>broken?new Response('SENSITIVE',{status:503}):response());const first=await f.read(request());f.advance(29999);assert.equal(await f.read(request()),first);assert.equal(f.calls.length,1);assert.equal((await f.read(request())).observedAt,first.observedAt);f.advance(1);broken=true;await assert.rejects(f.read(request()),status(502));assert.equal(f.calls.length,2);await assert.rejects(f.read(request()),status(429));f.advance(1000);broken=false;const next=await f.read(request());assert.notEqual(next.observedAt,first.observedAt);assert.equal(f.calls.length,3);
});

test('single inflight and one-second failure budget prevent duplicate provider requests',async()=>{
  let release;const f=fixture(()=>new Promise(resolve=>{release=resolve;})),pending=f.read(request());await assert.rejects(f.read(request()),status(429));assert.equal(f.calls.length,1);release(response());await pending;
  const failed=fixture(()=>{throw Error('SENSITIVE_PROVIDER_DIAGNOSTIC');});await assert.rejects(failed.read(request()),status(502));failed.advance(999);await assert.rejects(failed.read(request()),status(429));assert.equal(failed.calls.length,1);failed.advance(1);await assert.rejects(failed.read(request()),status(502));assert.equal(failed.calls.length,2);
});

test('external cancellation fences an ignored abort and cannot seed the public cache',async()=>{
  let release;const controller=new AbortController(),f=fixture(()=>new Promise(resolve=>{release=resolve;})),pending=f.read(request(),controller.signal);controller.abort();await assert.rejects(pending,status(499));assert.equal(f.calls[0][1].signal.aborted,true);release(response());await Promise.resolve();f.advance(1000);const other=new AbortController();other.abort();await assert.rejects(f.read(request(),other.signal),status(499));assert.equal(f.calls.length,1);
});

test('eight-second deadline settles even a fetch implementation ignoring AbortSignal',async t=>{
  t.mock.timers.enable({apis:['setTimeout']});let release;const f=fixture(()=>new Promise(resolve=>{release=resolve;})),pending=f.read(request());const assertion=assert.rejects(pending,status(504));t.mock.timers.tick(8000);await assertion;assert.equal(f.calls[0][1].signal.aborted,true);release(response());await Promise.resolve();
});

test('upstream HTTP, body limits, invalid UTF-8/JSON and content types never leak raw errors',async()=>{
  const cases=[()=>new Response('SENSITIVE_UPSTREAM',{status:429}),()=>new Response('SENSITIVE_UPSTREAM',{status:302,headers:{Location:'https://other.invalid'}}),()=>response(raw(),{'content-type':'text/html'}),()=>response(raw(),{'content-length':'16385'}),()=>response(raw(),{'content-length':'invalid'}),()=>new Response('x'.repeat(16385),{headers:{'content-type':'application/json'}}),()=>new Response('{SENSITIVE_BAD_JSON',{headers:{'content-type':'application/json'}}),()=>new Response(new Uint8Array([0xff]),{headers:{'content-type':'application/json'}})];
  for(const make of cases){const f=fixture(make);await assert.rejects(f.read(request()),status(502));assert.equal(f.calls.length,1);}
});
