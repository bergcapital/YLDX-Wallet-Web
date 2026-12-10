// SPDX-License-Identifier: Apache-2.0
import test from 'node:test';
import assert from 'node:assert/strict';
import {WatchRepository,boundedJson} from '../web/watch-repository.mjs';
import {WatchController} from '../web/watch-controller.mjs';
import {NETWORKS,abiAddress} from '../web/watch-domain.mjs';
const A='0x1111111111111111111111111111111111111111',B='0x2222222222222222222222222222222222222222',T='0x3333333333333333333333333333333333333333',H='0x'+'ab'.repeat(32);
const json=(x,status=200)=>new Response(JSON.stringify(x),{status,headers:{'Content-Type':'application/json'}}),uint=n=>'0x'+BigInt(n).toString(16).padStart(64,'0');
test('watch transport rejects rate errors, challenge HTML, malformed and oversized streamed JSON',async()=>{
  await assert.rejects(boundedJson(json({},429)),/busy/);await assert.rejects(boundedJson(new Response('<html>Challenge</html>',{headers:{'Content-Type':'text/html'}})),/JSON/);await assert.rejects(boundedJson(new Response('{x}',{headers:{'Content-Type':'application/json'}})),/malformed/);await assert.rejects(boundedJson(new Response('123456',{headers:{'Content-Type':'application/json'}}),5),/limits/);await assert.rejects(boundedJson(new Response('{}',{headers:{'Content-Type':'application/json','Content-Length':'2000'}}),5),/limits/);
});
test('LP inspection binds owner balance, every contract call and canonical factory to one unchanged block',async()=>{
  const calls=[];const repository=new WatchRepository({fetchImpl:async(path,options)=>{
    assert.equal(path,'/api/watch/ethereum/rpc');assert.equal(options.credentials,'omit');const request=JSON.parse(options.body);calls.push(request);const {method,params}=request;
    let result=method==='eth_chainId'?'0x1':method==='eth_blockNumber'?'0x20':method==='eth_getBlockByNumber'?{number:'0x20',hash:H}:method==='eth_getCode'?'0x6000':null;
    if(method==='eth_call'){assert.equal(params[1],'0x20');const {to,data}=params[0];
      if(data==='0x313ce567')result=uint(18);else if(data==='0x70a08231'+abiAddress(A))result=uint(5n*10n**18n);else if(data==='0xc45a0155')result='0x'+abiAddress(NETWORKS.ethereum.factory);else if(data==='0x0dfe1681')result='0x'+abiAddress(A);else if(data==='0xd21220a7')result='0x'+abiAddress(B);else if(data.startsWith('0xe6a43905')){assert.equal(to,NETWORKS.ethereum.factory);assert.equal(data,'0xe6a43905'+abiAddress(A)+abiAddress(B));result='0x'+abiAddress(T);}else if(data==='0x18160ddd')result=uint(1000n*10n**18n);else if(data==='0x0902f1ac')result=uint(100)+uint(200).slice(2)+uint(1000).slice(2);else assert.fail('Unexpected selector');}
    return json({jsonrpc:'2.0',id:request.id,result});
  }});
  const row=await repository.inspect('ethereum',A,T);assert.equal(row.amount,'5000000000000000000');assert.equal(row.lp.verified,true);assert.equal(row.lp.factory,NETWORKS.ethereum.factory);assert.equal(row.lp.block,'0x20');assert.equal(calls.filter(c=>c.method==='eth_getBlockByNumber').length,2);assert.ok(calls.every(c=>! /send|sign|approve/i.test(c.method)));
});
test('browser-native fetch always receives globalThis rather than the repository object',async()=>{
  let called=false;const repository=new WatchRepository({fetchImpl:async function(){assert.equal(this,globalThis);called=true;return json({});}});await repository.request('/api/watch/yields');assert.equal(called,true);
});
test('contradictory owner balance above LP supply never becomes verified LP or a yield candidate',async()=>{
  const repository=new WatchRepository({fetchImpl:async(_path,{body})=>{const p=JSON.parse(body),data=p.params[0]?.data;let result=p.method==='eth_chainId'?'0x1':p.method==='eth_blockNumber'?'0x20':p.method==='eth_getBlockByNumber'?{number:'0x20',hash:H}:p.method==='eth_getCode'?'0x6000':null;
    if(p.method==='eth_call'){result=data==='0x313ce567'?uint(18):data.startsWith('0x70a08231')?uint(1001):data==='0xc45a0155'?'0x'+abiAddress(NETWORKS.ethereum.factory):data==='0x0dfe1681'?'0x'+abiAddress(A):data==='0xd21220a7'?'0x'+abiAddress(B):data.startsWith('0xe6a43905')?'0x'+abiAddress(T):data==='0x18160ddd'?uint(1000):assert.fail('Reserves must not be read after contradiction');}
    return json({jsonrpc:'2.0',id:p.id,result});}});const result=await repository.inspect('ethereum',A,T);assert.equal(result.verified,true);assert.equal(result.lp,null);assert.equal(result.amount,'1001');
});
test('wrong RPC chain and changing canonical block cannot become a balance observation',async()=>{
  let blocks=0;const repository=new WatchRepository({fetchImpl:async(_path,{body})=>{const p=JSON.parse(body);const result=p.method==='eth_chainId'?'0x2105':p.method==='eth_blockNumber'?'0x20':p.method==='eth_getBlockByNumber'?{number:'0x20',hash:++blocks===1?H:'0x'+'cd'.repeat(32)}:p.method==='eth_getBalance'?'0x0':null;return json({id:p.id,jsonrpc:'2.0',result});}});await assert.rejects(repository.balance('base',A),/block changed/);
  const wrong=new WatchRepository({fetchImpl:async(_path,{body})=>{const p=JSON.parse(body);return json({id:p.id,jsonrpc:'2.0',result:'0x1'});}});await assert.rejects(wrong.balance('base',A),/wrong network/);
});
test('watch construction, missing consent and invalid input issue zero requests',async()=>{
  let calls=0;const c=new WatchController(()=>{},{balance(){calls++},page(){calls++}});assert.equal(calls,0);await c.search({owner:A,key:'base',consent:false});await c.search({owner:'alice.eth',key:'base',consent:true});await c.search({owner:A,key:'fake',consent:true});assert.equal(calls,0);c.dispose();
});
test('late replies from old queries never overwrite a newer address or survive clearing',async()=>{
  let release;const pending=new Promise(r=>release=r);const repository={balance:async(_key,owner)=>owner===A?pending:{amount:'2',tag:'0x2'},page:async()=>({rows:[],next:null,omitted:0})};const c=new WatchController(()=>{},repository);const first=c.search({owner:A,key:'base',consent:true});await c.search({owner:B,key:'ethereum',consent:true});release({amount:'999',tag:'0x1'});await first;assert.equal(c.state.owner,B);assert.equal(c.state.balance.amount,'2');assert.equal(c.state.network,'ethereum');c.cancel();assert.equal(c.state.owner,null);assert.equal(c.state.tokens.length,0);c.dispose();
});
test('unavailable activity stays partial while token pagination deduplicates and stops after three pages',async()=>{
  let pages=0;const repository={balance:async()=>({amount:'0',tag:'0x1'}),page:async(_key,_owner,kind)=>{if(kind==='transactions')throw new Error('Rate limit');pages++;return {rows:[{contract:T,amount:'1'}],next:'cursor'+pages,omitted:0};}};const c=new WatchController(()=>{},repository);await c.search({owner:A,key:'base',consent:true});assert.equal(c.state.balance.amount,'0');assert.equal(c.state.transactionError,'Rate limit');await c.more('tokens');await c.more('tokens');await c.more('tokens');assert.equal(c.state.tokenPages,3);assert.equal(pages,3);assert.equal(c.state.tokens.length,1);c.dispose();
});
test('explicit cancellation propagates to an active public fetch',async()=>{
  const abort=new AbortController();let observed;const repository=new WatchRepository({fetchImpl:async(_path,{signal})=>{observed=signal;return await new Promise((_resolve,reject)=>signal.addEventListener('abort',()=>reject(new DOMException('cancel','AbortError')),{once:true}));}});const read=repository.request('/api/watch/base/tokens?address='+A,{signal:abort.signal});abort.abort();await assert.rejects(read,{name:'AbortError'});assert.equal(observed.aborted,true);
});
test('pool client asks for a fixed small canonical-pair projection with timestamps and rejects ambiguity',async()=>{
  const lp={verified:true,protocol:'Uniswap v2',factory:NETWORKS.ethereum.factory,token0:A,token1:B};const pool={chain:'Ethereum',project:'uniswap-v2',underlyingTokens:[A,B],apy:2.5,pool:'702fff16-4bfa-4c1f-8c02-e0ea0f5ecde6'};let payload={status:'success',data:[pool],ambiguous:false,providerFetchedAt:'2026-10-18T12:00:00.000Z',cacheAgeSeconds:5};let calls=0;
  const repository=new WatchRepository({fetchImpl:async requestPath=>{calls++;const url=new URL(requestPath,'https://wallet.yldx.ai');assert.equal(url.pathname,'/api/watch/yields');assert.equal(url.searchParams.get('network'),'ethereum');assert.equal(url.searchParams.get('token0'),A);assert.equal(url.searchParams.get('token1'),B);assert.equal([...url.searchParams.keys()].length,3);return json(payload);}});
  const result=await repository.yield('ethereum',lp);assert.equal(result.apy,2.5);assert.equal(result.cacheAgeSeconds,5);payload={...payload,ambiguous:true};assert.equal((await repository.yield('ethereum',lp)).apy,null);
  payload={...payload,ambiguous:false,data:Array(3).fill(pool)};await assert.rejects(repository.yield('ethereum',lp),/metadata/);payload={...payload,data:[pool],cacheAgeSeconds:301};await assert.rejects(repository.yield('ethereum',lp),/metadata/);
  await assert.rejects(repository.yield('ethereum',{...lp,token0:B,token1:A}),/canonical/);assert.equal(calls,4);
});
