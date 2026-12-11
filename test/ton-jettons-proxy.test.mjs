// SPDX-License-Identifier: Apache-2.0
// Offline fixtures and one recorded anonymous empty response; never keys or sends.
import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {createTonJettonsProxy,tonJettonsReadRequest,sanitizeTonJettons,TonJettonsReadError,TON_JETTONS_SOURCE} from '../tool/ton-jettons-proxy.mjs';
const START=1800000000000,raw=n=>'0:'+BigInt(n).toString(16).padStart(64,'0'),OWNER=raw(1),MASTER=raw(2),WALLET=raw(3),MAX=(1n<<256n)-1n,MAX_LT=(1n<<64n)-1n;
const request=(address=OWNER)=>({kind:'mainnet-jettons',address}),url=path=>new URL(path,'https://wallet.yldx.ai');
function row(index=0){return {address:raw(100+index),owner:OWNER,jetton:raw(1000+index),balance:((1n<<120n)-1n).toString(),last_transaction_lt:MAX_LT.toString(),code_hash:'STRIP_CODE',data_hash:'STRIP_DATA',mintless_info:{amount:'999',custom_payload_api_uri:['https://private.invalid/claim']}};}
function upstream(){const entry={...row(),address:WALLET,jetton:MASTER};return {jetton_wallets:[entry],address_book:{private:'STRIP_PRIVATE'},metadata:{[MASTER.toUpperCase().replace('0:','0:')]:{is_indexed:true,token_info:[{type:'jetton_masters',name:'Example Token',symbol:'EXM',extra:{decimals:'6',private:'STRIP_PRIVATE'},image:'https://private.invalid/image',description:'STRIP_TEXT',is_scam:false,valid:true}]}}};}
const response=(value=upstream(),headers={})=>new Response(JSON.stringify(value),{headers:{'content-type':'application/json',...headers}});
const status=expected=>error=>{assert.ok(error instanceof TonJettonsReadError);assert.equal(error.status,expected);assert.doesNotMatch(error.message,/SENSITIVE|STRIP|private\.invalid|https:|signature/i);return true;};
function fixture(handler){let time=START;const calls=[],read=createTonJettonsProxy({now:()=>time,fetchImpl:async(...args)=>{calls.push(args);return handler?handler(...args):response();}});return {read,calls,advance:ms=>{time+=ms;}};}

test('route accepts exactly one lowercase raw mainnet owner and GET only',()=>{
  assert.deepEqual(tonJettonsReadRequest(url('/api/ton/mainnet/jettons?address='+OWNER)),request());
  for(const path of ['/api/ton/mainnet/jettons','/api/ton/mainnet/jettons?address='+OWNER+'&address='+OWNER,'/api/ton/mainnet/jettons?address='+OWNER+'&url=https://other.invalid','/api/ton/mainnet/jettons?address='+OWNER+'#fragment','/api/ton/mainnet/jettons?address=0:'+'0'.repeat(64),'/api/ton/mainnet/jettons?address=UQDqDoKGUP7YuPAGg0n0zlEWUreuKDwdTj0URvc2SMTD9e3f','/api/ton/mainnet/jettons?address=-1:'+'1'.repeat(64),'/api/ton/mainnet/jettons?address=0:'+'A'.repeat(64)])assert.throws(()=>tonJettonsReadRequest(url(path)),status(400));
  assert.throws(()=>tonJettonsReadRequest(new URL('https://user:pass@wallet.yldx.ai/api/ton/mainnet/jettons?address='+OWNER)),status(400));
  for(const method of ['POST','PUT','DELETE','HEAD','get'])assert.throws(()=>tonJettonsReadRequest(url('/api/ton/mainnet/jettons?address='+OWNER),method),status(405));
  for(const path of ['/api/ton/testnet/jettons','/api/ton/mainnet/jettons/','/api/ton/mainnet/send','/api/ton/mainnet/%6aettons'])assert.throws(()=>tonJettonsReadRequest(url(path)),status(404));
});

test('direct capability rejects arbitrary URL, cookies, headers, inherited fields and accessors before fetch',async()=>{
  let accessed=0;for(const value of [null,[],{},Object.create(request()),{kind:'send',address:OWNER},{...request(),url:'https://other.invalid'},{...request(),Cookie:'SENSITIVE'},{...request(),Authorization:'SENSITIVE'},{kind:'mainnet-jettons',get address(){accessed++;return OWNER;}},{get kind(){accessed++;return 'mainnet-jettons';},address:OWNER}]){const f=fixture();await assert.rejects(f.read(value),status(400));assert.equal(f.calls.length,0);}assert.equal(accessed,0);
});

test('one fixed production GET has bounded fixed parameters and forwards no identity, body or credentials',async()=>{
  const f=fixture(),value=await f.read(request());assert.equal(f.calls.length,1);const [target,o]=f.calls[0],u=new URL(target);assert.equal(u.origin+u.pathname,TON_JETTONS_SOURCE);assert.deepEqual([...u.searchParams],[['owner_address',OWNER],['exclude_zero_balance','true'],['limit','51'],['offset','0']]);assert.equal(o.method,'GET');assert.equal(o.credentials,'omit');assert.equal(o.cache,'no-store');assert.equal(o.redirect,'error');assert.equal(o.referrerPolicy,'no-referrer');assert.equal(o.body,undefined);assert.deepEqual([...new Headers(o.headers)],[['accept','application/json']]);
  assert.deepEqual(Object.keys(value),['schema','network','address','source','observedAt','expiresAt','jettons','complete','truncated']);assert.equal(value.schema,'yldx.ton-mainnet-jettons.v1');assert.equal(value.network,'-239');assert.equal(value.address,OWNER);assert.equal(value.source,TON_JETTONS_SOURCE);assert.equal(Date.parse(value.expiresAt)-Date.parse(value.observedAt),30000);assert.equal(value.complete,true);assert.equal(value.truncated,false);assert.equal(value.jettons[0].balanceAtomic,((1n<<120n)-1n).toString());assert.equal(value.jettons[0].lastTransactionLt,MAX_LT.toString());assert.deepEqual(value.jettons[0].metadata,{name:'Example Token',symbol:'EXM',decimals:6,verified:false});assert.doesNotMatch(JSON.stringify(value),/STRIP|image|https:\/\/private|mintless|payload|code_hash|is_scam|valid/);assert.ok(Object.isFrozen(value)&&Object.isFrozen(value.jettons)&&Object.isFrozen(value.jettons[0])&&Object.isFrozen(value.jettons[0].metadata));
});

test('actual anonymous empty shape is an observed empty indexed list, not a fabricated zero balance',()=>{
  // Public request explicitly authorized by the owner; read 2026-12-11T00:16:52Z.
  // Response contained only these fields, 53 bytes. No nonempty/customer data.
  const value={jetton_wallets:[],address_book:{},metadata:{}};const serialized='{"jetton_wallets":[],"address_book":{},"metadata":{}}';assert.equal(Buffer.byteLength(serialized),53);assert.equal(createHash('sha256').update(serialized).digest('hex'),'9e09bb5eceb8d99d072ec6f300fc123ba41ecd1d55ee492e5566d2629d1acaaa');
  const out=sanitizeTonJettons(value,OWNER,START);assert.deepEqual(out.jettons,[]);assert.equal(out.complete,true);assert.equal(out.truncated,false);assert.equal(Object.hasOwn(out,'totalBalance'),false);assert.equal(Object.hasOwn(out,'fiatValue'),false);assert.equal(Object.hasOwn(out,'yield'),false);
});

test('owner, jetton wallet and master addresses are normalized and strictly bound to workchain zero',()=>{
  const v=upstream();v.jetton_wallets[0].owner=OWNER.toUpperCase();v.jetton_wallets[0].address='0:'+'A'.repeat(64);v.jetton_wallets[0].jetton='0:'+'B'.repeat(64);const out=sanitizeTonJettons(v,OWNER,START);assert.equal(out.jettons[0].walletAddress,'0:'+'a'.repeat(64));assert.equal(out.jettons[0].masterAddress,'0:'+'b'.repeat(64));assert.equal(out.jettons[0].ownerAddress,OWNER);
  for(const field of ['owner','address','jetton'])for(const replacement of [null,raw(0),'-1:'+'a'.repeat(64),'0:'+'g'.repeat(64),'EQ_not_raw']){const value=upstream();value.jetton_wallets[0][field]=replacement;assert.throws(()=>sanitizeTonJettons(value,OWNER,START),status(502));}const other=upstream();other.jetton_wallets[0].owner=raw(9);assert.throws(()=>sanitizeTonJettons(other,OWNER,START),status(502));
});

test('uint256 balances retain exact decimal precision, including observed zero; missing or overflow is never zero',()=>{
  for(const amount of ['0','9007199254740993',MAX.toString()]){const v=upstream();v.jetton_wallets[0].balance=amount;assert.equal(sanitizeTonJettons(v,OWNER,START).jettons[0].balanceAtomic,amount);}
  for(const amount of [undefined,null,0,9007199254740992,'01','-0','-1','1.0','1e30','',MAX+1n+'','9'.repeat(1000)]){const v=upstream();v.jetton_wallets[0].balance=amount;assert.throws(()=>sanitizeTonJettons(v,OWNER,START),status(502));}
  for(const lt of [undefined,null,'0',MAX_LT.toString()]){const v=upstream();v.jetton_wallets[0].last_transaction_lt=lt;assert.equal(sanitizeTonJettons(v,OWNER,START).jettons[0].lastTransactionLt,lt??null);}
  for(const lt of [0,'01','-1',(MAX_LT+1n).toString()]){const v=upstream();v.jetton_wallets[0].last_transaction_lt=lt;assert.throws(()=>sanitizeTonJettons(v,OWNER,START),status(502));}
});

test('untrusted metadata stays nullable and unverified, never defaults decimals or follows URLs',()=>{
  const v=upstream(),info=v.metadata[MASTER.toUpperCase()],token=info.token_info[0];for(const obj of [v,token,token.extra])Object.defineProperty(obj,'private',{get(){assert.fail('Private fields must not be accessed');},enumerable:true});Object.defineProperty(token,'image',{get(){assert.fail('Images must not be accessed');},enumerable:true});Object.defineProperty(v,'address_book',{get(){assert.fail('Address book must not be accessed');},enumerable:true});
  let out=sanitizeTonJettons(v,OWNER,START);assert.equal(out.jettons[0].metadata.decimals,6);
  for(const value of [undefined,null,'','9.0','09','256',256,-1,'https://private.invalid/scale']){token.extra.decimals=value;out=sanitizeTonJettons(v,OWNER,START);assert.equal(out.jettons[0].metadata.decimals,null);}
  for(const value of ['0',0,'255',255]){token.extra.decimals=value;assert.equal(sanitizeTonJettons(v,OWNER,START).jettons[0].metadata.decimals,Number(value));}
  for(const value of ['', ' x ', '<img src=x>', 'https://private.invalid','data:image/png;base64,X','IPFS:secret','www.private.invalid','Name\u202e','X\n','X'.repeat(81)]){token.name=value;assert.equal(sanitizeTonJettons(v,OWNER,START).jettons[0].metadata.name,null);}
  token.symbol='X'.repeat(17);assert.equal(sanitizeTonJettons(v,OWNER,START).jettons[0].metadata.symbol,null);
  delete v.metadata;assert.deepEqual(sanitizeTonJettons(v,OWNER,START).jettons[0].metadata,{name:null,symbol:null,decimals:null,verified:false});
});

test('ambiguous and unindexed metadata do not invent a decimal scale or verified token identity',()=>{
  const v=upstream(),info=v.metadata[MASTER.toUpperCase()];info.token_info.push({...info.token_info[0],symbol:'OTHER'});assert.deepEqual(sanitizeTonJettons(v,OWNER,START).jettons[0].metadata,{name:null,symbol:null,decimals:null,verified:false});info.token_info.pop();info.is_indexed=false;assert.equal(sanitizeTonJettons(v,OWNER,START).jettons[0].metadata.decimals,null);
  const duplicate=upstream();const m='0:'+'a'.repeat(64);duplicate.jetton_wallets[0].jetton=m;duplicate.metadata={[m]:{is_indexed:false},[m.toUpperCase()]:{is_indexed:false}};assert.throws(()=>sanitizeTonJettons(duplicate,OWNER,START),status(502));
});

test('duplicates, sparse arrays, accessors and excessive indexed rows fail before any partial balance result',()=>{
  for(const change of [v=>v.jetton_wallets.push({...v.jetton_wallets[0]}),v=>v.jetton_wallets.push({...row(1),jetton:MASTER}),v=>v.jetton_wallets=Array.from({length:52},(_,i)=>row(i)),v=>v.jetton_wallets=Array(1),v=>Object.defineProperty(v.jetton_wallets,'0',{get(){assert.fail('Row getter must not run');},enumerable:true}),v=>Object.defineProperty(v.jetton_wallets[0],'balance',{get(){assert.fail('Balance getter must not run');},enumerable:true})]){const v=upstream();change(v);assert.throws(()=>sanitizeTonJettons(v,OWNER,START),status(502));}
  for(const at of [-1,NaN,Infinity,1.5,253402300770000])assert.throws(()=>sanitizeTonJettons(upstream(),OWNER,at),status(502));
});

test('51-row sentinel proves truncation without extra pagination; the hidden row is still owner validated',async()=>{
  const f=fixture(()=>response({jetton_wallets:Array.from({length:51},(_,i)=>row(i)),metadata:{}})),out=await f.read(request());assert.equal(out.jettons.length,50);assert.equal(out.complete,false);assert.equal(out.truncated,true);assert.equal(f.calls.length,1);assert.ok(Buffer.byteLength(JSON.stringify(out))<=65536);
  const v={jetton_wallets:Array.from({length:51},(_,i)=>row(i)),metadata:{}};v.jetton_wallets[50].owner=raw(9);assert.throws(()=>sanitizeTonJettons(v,OWNER,START),status(502));
  v.jetton_wallets.pop();assert.equal(sanitizeTonJettons(v,OWNER,START).complete,true);
});

test('cache is owner-bound and retains original observation for exactly thirty seconds, without stale fallback',async()=>{
  let failed=false;const f=fixture(target=>{if(failed)return new Response('SENSITIVE',{status:503});const v=upstream();v.jetton_wallets[0].owner=new URL(target).searchParams.get('owner_address');return response(v);});const first=await f.read(request());f.advance(1100);const other=await f.read(request(raw(9)));assert.equal(other.address,raw(9));assert.notEqual(other,first);assert.equal(await f.read(request()),first);assert.equal(f.calls.length,2);f.advance(28899);assert.equal(await f.read(request()),first);assert.equal(f.calls.length,2);f.advance(1);failed=true;await assert.rejects(f.read(request()),status(502));assert.equal(f.calls.length,3);await assert.rejects(f.read(request()),status(429));f.advance(1100);failed=false;const renewed=await f.read(request());assert.notEqual(renewed.observedAt,first.observedAt);assert.equal(f.calls.length,4);
});

test('one inflight operation and 1100ms global attempt budget prevent address rotation and error bursts',async()=>{
  let release;const f=fixture(()=>new Promise(resolve=>{release=resolve;})),pending=f.read(request());await assert.rejects(f.read(request(raw(9))),status(429));assert.equal(f.calls.length,1);release(response());await pending;
  const failed=fixture(()=>{throw Error('SENSITIVE_PROVIDER_DIAGNOSTIC');});await assert.rejects(failed.read(request()),status(502));failed.advance(1099);await assert.rejects(failed.read(request(raw(9))),status(429));assert.equal(failed.calls.length,1);failed.advance(1);await assert.rejects(failed.read(request(raw(9))),status(502));assert.equal(failed.calls.length,2);
});

test('cancellation fences ignored abort and cannot seed cache or leak a late response to another owner',async()=>{
  let release,hanging=true;const f=fixture(()=>hanging?new Promise(resolve=>{release=resolve;}):response()),controller=new AbortController(),pending=f.read(request(),controller.signal);controller.abort();await assert.rejects(pending,status(499));assert.equal(f.calls[0][1].signal.aborted,true);release(response());await Promise.resolve();f.advance(1100);hanging=false;await f.read(request());assert.equal(f.calls.length,2);const stopped=new AbortController();stopped.abort();await assert.rejects(f.read(request(),stopped.signal),status(499));assert.equal(f.calls.length,2);
});

test('eight-second total deadline settles an upstream ignoring abort and prevents delayed cache admission',async t=>{
  t.mock.timers.enable({apis:['setTimeout']});let release;const f=fixture(()=>new Promise(resolve=>{release=resolve;})),pending=f.read(request()),check=assert.rejects(pending,status(504));t.mock.timers.tick(7999);assert.equal(f.calls[0][1].signal.aborted,false);t.mock.timers.tick(1);await check;assert.equal(f.calls[0][1].signal.aborted,true);release(response());await Promise.resolve();
});

test('HTTP, redirect, non-JSON, byte limits, invalid UTF8 and malformed payloads never become zero or raw diagnostics',async()=>{
  const cases=[()=>new Response('SENSITIVE',{status:401}),()=>new Response('SENSITIVE',{status:302,headers:{Location:'https://private.invalid'}}),()=>response(upstream(),{'content-type':'text/html'}),()=>response(upstream(),{'content-length':'262145'}),()=>response(upstream(),{'content-length':'invalid'}),()=>new Response('x'.repeat(262145),{headers:{'content-type':'application/json'}}),()=>new Response(new Uint8Array([0xff]),{headers:{'content-type':'application/json'}}),()=>new Response('{SENSITIVE',{headers:{'content-type':'application/json'}}),()=>response({error:'SENSITIVE'})];for(const make of cases){const f=fixture(make);await assert.rejects(f.read(request()),status(502));assert.equal(f.calls.length,1);}
  const busy=fixture(()=>new Response('SENSITIVE',{status:429}));await assert.rejects(busy.read(request()),status(429));assert.equal(busy.calls.length,1);
});
