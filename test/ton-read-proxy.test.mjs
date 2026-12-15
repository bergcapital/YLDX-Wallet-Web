// SPDX-License-Identifier: Apache-2.0
// Offline HTTP/protocol boundary checks. No external requests or signed data.
import test from 'node:test';
import assert from 'node:assert/strict';
import {tonReadRequest,createTonReadProxy,sanitizeTonTrace,sanitizeTonHeader,TonReadError} from '../tool/ton-read-proxy.mjs';

const ADDRESS='0:'+'1'.repeat(64),OTHER='0:'+'2'.repeat(64),MESSAGE_HASH='3'.repeat(64);
const ROOT_HASH='4'.repeat(64),CHILD_HASH='5'.repeat(64);
const START=1800000000000;
const block={workchain:0,shard:'8000000000000000',seqno:123};
const tuple=id=>`(${id.workchain},${id.shard},${id.seqno})`;
const url=text=>new URL(text,'http://127.0.0.1');
const balanceRequest=address=>({kind:'balance',address});
const traceRequest=()=>({kind:'trace',messageHash:MESSAGE_HASH});
const json=(value,options={})=>new Response(JSON.stringify(value),{headers:{'content-type':'application/json'},...options});

// Transport fixture only: the proxy relays bounded raw cells, the independent
// official-core verifier later decides whether they represent a real receipt.
function providerTrace(){
  const transaction=(address,hash)=>({raw:'b5ee9c7201010101000000',hash,account:{address,name:'ignored'},block:tuple(block),lt:90071992547409930,value:90071992547409930,total_fees:90071992547409930,in_msg:{value:90071992547409930},success:true,aborted:false});
  // TonAPI's documented real native example omits children on the leaf node.
  return {transaction:transaction(ADDRESS,ROOT_HASH),interfaces:['wallet'],children:[{transaction:transaction(OTHER,CHILD_HASH),interfaces:['wallet'],emulated:false}],emulated:false};
}
function providerHeader(id=block){return {workchain_id:id.workchain,shard:id.shard,seqno:id.seqno,global_id:-3,extra_field:'not relayed'};}
function harness(handler){
  let time=START;const calls=[],waits=[];
  const read=createTonReadProxy({now:()=>time,wait:async(ms,signal)=>{assert.ok(Number.isFinite(ms)&&ms>=0);signal?.throwIfAborted();waits.push(ms);time+=ms;},fetchImpl:async(input,options)=>{
    const requestUrl=new URL(input);calls.push({url:requestUrl,options,at:time});
    if(handler)return handler(requestUrl,options,calls.length);
    if(requestUrl.hostname==='testnet.toncenter.com')return json({ok:true,result:'9007199254740993'});
    if(requestUrl.pathname.startsWith('/v2/traces/'))return json(providerTrace());
    if(requestUrl.pathname.startsWith('/v2/blockchain/blocks/'))return json(providerHeader());
    throw new Error('Unexpected mocked HTTP route.');
  }});
  return {read,calls,waits,advance:ms=>{time+=ms;},get time(){return time;}};
}
function status(code){return error=>{assert.equal(error instanceof TonReadError,true);assert.equal(error.status,code);assert.ok(!/sensitive|secret|private|raw provider/i.test(error.message));return true;};}

test('only exact public balance and network-specific trace read routes and one canonical query field are allowed',()=>{
  assert.deepEqual(tonReadRequest(url('/api/ton/testnet/balance?address='+encodeURIComponent(ADDRESS))),balanceRequest(ADDRESS));
  assert.deepEqual(tonReadRequest(url('/api/ton/testnet/trace?messageHash='+MESSAGE_HASH)),traceRequest());
  for(const path of [
    '/api/ton/testnet/balance','/api/ton/testnet/balance?address='+ADDRESS+'&address='+ADDRESS,
    '/api/ton/testnet/balance?address='+ADDRESS+'&token=forbidden',
    '/api/ton/testnet/balance?address=0:'+'0'.repeat(64),
    '/api/ton/testnet/balance?address=-1:'+'1'.repeat(64),
    '/api/ton/testnet/balance?address=0:'+'A'.repeat(64),
    '/api/ton/testnet/trace','/api/ton/testnet/trace?messageHash='+MESSAGE_HASH+'&messageHash='+MESSAGE_HASH,
    '/api/ton/testnet/trace?messageHash='+MESSAGE_HASH+'&address='+ADDRESS,
    '/api/ton/testnet/trace?messageHash='+MESSAGE_HASH.toUpperCase().replace(/^3/,'A'),
    '/api/ton/testnet/trace?messageHash=../message','/api/ton/testnet/trace?messageHash='+'f'.repeat(65),
  ])assert.throws(()=>tonReadRequest(url(path)),status(400),path);
  for(const path of ['/api/ton/mainnet/send','/api/ton/mainnet/trace/?messageHash='+MESSAGE_HASH,'/api/ton/testnet/trace/','/api/ton/testnet/send','/api/ton/testnet/sendBoc','/api/ton/testnet/%74race?messageHash='+MESSAGE_HASH])assert.throws(()=>tonReadRequest(url(path)),status(404),path);
});

test('direct proxy capability also rejects malformed requests before any outbound fetch',async()=>{
  for(const request of [null,undefined,{},[],{kind:'send',messageHash:MESSAGE_HASH},{kind:'balance',address:'0:'+'0'.repeat(64)},{kind:'balance',address:'https://example.com'},{kind:'trace',messageHash:'../../messages'},{kind:'trace',messageHash:'f'.repeat(65)},{kind:'trace',messageHash:MESSAGE_HASH,url:'https://example.com'},{kind:'balance',address:ADDRESS,headers:{Authorization:'forbidden'}}]){
    const h=harness();await assert.rejects(h.read(request),status(400));assert.equal(h.calls.length,0);
  }
});

test('balance uses one fixed testnet GET, no authorization, redirect or signed body',async()=>{
  const h=harness(),controller=new AbortController(),result=await h.read(balanceRequest(ADDRESS),controller.signal);
  assert.deepEqual(result,{network:'-3',address:ADDRESS,nanoTon:'9007199254740993'});
  assert.equal(h.calls.length,1);const call=h.calls[0];
  assert.equal(call.url.origin,'https://testnet.toncenter.com');assert.equal(call.url.pathname,'/api/v2/getAddressBalance');assert.deepEqual([...call.url.searchParams],[['address',ADDRESS]]);
  assert.equal(call.options.method,'GET');assert.equal(call.options.credentials,'omit');assert.equal(call.options.redirect,'error');assert.equal(call.options.signal,controller.signal);assert.equal(call.options.body,undefined);
  const headers=new Headers(call.options.headers);assert.equal(headers.get('accept'),'application/json');
  for(const name of ['authorization','cookie','x-api-key','proxy-authorization'])assert.equal(headers.has(name),false);
});

test('balance cache, global provider rate and active-request fence remain separate from trace reads',async()=>{
  const h=harness();const first=await h.read(balanceRequest(ADDRESS));
  h.advance(1999);assert.deepEqual(await h.read(balanceRequest(ADDRESS)),first);assert.equal(h.calls.length,1);
  h.advance(1);await h.read(balanceRequest(ADDRESS));assert.equal(h.calls.length,2);
  await assert.rejects(h.read(balanceRequest(OTHER)),status(429));assert.equal(h.calls.length,2);
  h.advance(1099);await assert.rejects(h.read(balanceRequest(OTHER)),status(429));
  h.advance(1);await h.read(balanceRequest(OTHER));assert.equal(h.calls.length,3);
  let release;const pending=harness(()=>new Promise(resolve=>{release=resolve;}));
  const operation=pending.read(balanceRequest(ADDRESS));
  await assert.rejects(pending.read(balanceRequest(OTHER)),status(429));assert.equal(pending.calls.length,1);
  release(json({ok:true,result:'0'}));assert.deepEqual(await operation,{network:'-3',address:ADDRESS,nanoTon:'0'});
});

test('balance failures do not become zero, stale cache or immediate retry permission',async()=>{
  let bad=false;const h=harness(()=>bad?json({error:'raw provider sensitive failure'},{status:500}):json({ok:true,result:'17'}));
  assert.equal((await h.read(balanceRequest(ADDRESS))).nanoTon,'17');h.advance(2000);bad=true;
  await assert.rejects(h.read(balanceRequest(ADDRESS)),status(502));assert.equal(h.calls.length,2);
  await assert.rejects(h.read(balanceRequest(ADDRESS)),status(429));assert.equal(h.calls.length,2);
  h.advance(1100);bad=false;assert.equal((await h.read(balanceRequest(ADDRESS))).nanoTon,'17');
  for(const value of [{ok:false,result:'0'},{ok:true,result:0},{ok:true,result:'01'},{ok:true,result:'-1'},{ok:true,result:'1e9'},{ok:true,result:'9'.repeat(37)},null]){
    const q=harness(()=>json(value));await assert.rejects(q.read(balanceRequest(ADDRESS)),status(502));
  }
});

test('trace relay strips all financial int64 fields and accepts omitted leaf children',()=>{
  const {trace,blocks}=sanitizeTonTrace(providerTrace());
  assert.deepEqual(blocks,[block]);assert.deepEqual(Object.keys(trace),['emulated','transaction','children']);
  for(const node of [trace,trace.children[0]]){
    assert.deepEqual(Object.keys(node.transaction),['raw','hash','account','block']);
    assert.deepEqual(Object.keys(node.transaction.account),['address']);
    for(const key of ['lt','value','total_fees','in_msg','out_msgs','success','aborted'])assert.equal(Object.hasOwn(node.transaction,key),false);
  }
  assert.deepEqual(trace.children[0].children,[]);
  assert.equal(JSON.stringify(trace).includes('900719925474099'),false);
});

test('block tuple uses workchain, hexadecimal shard, seqno and matches returned global_id',()=>{
  assert.deepEqual(sanitizeTonHeader(providerHeader(),block),{id:block,global_id:-3});
  const upper={...block,shard:'E000000000000000'};
  assert.deepEqual(sanitizeTonHeader(providerHeader(upper),{...upper,shard:upper.shard.toLowerCase()}),{id:{...upper,shard:upper.shard.toLowerCase()},global_id:-3});
  for(const change of [h=>{h.workchain_id=-1;},h=>{h.workchain_id='0';},h=>{h.shard='4000000000000000';},h=>{h.shard='123';},h=>{h.seqno++;},h=>{h.seqno='123';},h=>{h.global_id=-239;},h=>{h.global_id='-3';},h=>{delete h.global_id;}]){const value=providerHeader();change(value);assert.throws(()=>sanitizeTonHeader(value,block),status(502));}
  for(const bad of ['(0,123,8000000000000000)','(-1,8000000000000000,123)','(0,8000000000000000,0)','(0,8000000000000000,0123)','https://example.com']){const value=providerTrace();value.transaction.block=bad;assert.throws(()=>sanitizeTonTrace(value),status(502));}
});

test('trace and immutable header reads stay on fixed host with anonymous request spacing',async()=>{
  const h=harness(),result=await h.read(traceRequest());
  assert.equal(result.network,'-3');assert.equal(result.messageHash,MESSAGE_HASH);assert.equal(result.fetchedAt,new Date(h.time).toISOString());assert.deepEqual(result.blockHeaders,[{id:block,global_id:-3}]);
  assert.equal(h.calls.length,2);assert.equal(h.calls[0].url.pathname,'/v2/traces/'+MESSAGE_HASH);
  assert.equal(decodeURIComponent(h.calls[1].url.pathname.slice('/v2/blockchain/blocks/'.length)),tuple(block));
  for(const call of h.calls){assert.equal(call.url.origin,'https://testnet.tonapi.io');assert.equal(call.url.search,'');assert.equal(call.options.method,'GET');assert.equal(call.options.credentials,'omit');assert.equal(call.options.redirect,'error');assert.equal(call.options.body,undefined);assert.equal(new Headers(call.options.headers).has('authorization'),false);}
  assert.ok(h.calls[1].at-h.calls[0].at>=4200,'Anonymous trace and header fetches must share the conservative TonAPI rate budget.');
  h.advance(4200);await h.read(traceRequest());
  for(let i=1;i<h.calls.length;i++)assert.ok(h.calls[i].at-h.calls[i-1].at>=4200);
});

test('distinct sender/recipient blocks each need their own returned testnet header',async()=>{
  const trace=providerTrace(),second={...block,shard:'4000000000000000',seqno:124};trace.children[0].transaction.block=tuple(second);
  const h=harness(requestUrl=>{
    if(requestUrl.pathname.startsWith('/v2/traces/'))return json(trace);
    const id=decodeURIComponent(requestUrl.pathname.slice('/v2/blockchain/blocks/'.length));
    assert.ok([tuple(block),tuple(second)].includes(id));return json(providerHeader(id===tuple(block)?block:second));
  });
  const result=await h.read(traceRequest());assert.deepEqual(result.blockHeaders,[{id:block,global_id:-3},{id:second,global_id:-3}]);
  assert.equal(h.calls.length,3);assert.ok(h.calls[1].at-h.calls[0].at>=4200);assert.ok(h.calls[2].at-h.calls[1].at>=4200);
  const bad=harness(requestUrl=>requestUrl.pathname.startsWith('/v2/traces/')?json(trace):json(providerHeader()));
  await assert.rejects(bad.read(traceRequest()),status(502));assert.equal(bad.calls.length,3);
});

test('incomplete/complex/emulated or malformed traces stop before fetching extra headers',async()=>{
  for(const change of [
    t=>{t.emulated=true;},t=>{delete t.emulated;},t=>{t.children=[];},t=>{t.children=null;},
    t=>{t.children[0].children=null;},t=>{t.children[0].emulated=true;},
    t=>{t.children.push(structuredClone(t.children[0]));},
    t=>{t.children[0].children=[structuredClone(t.children[0])];},
    t=>{t.transaction.raw='not hex';},t=>{t.transaction.raw='00'.repeat(128*1024+1);},
    t=>{t.transaction.hash='G'.repeat(64);},t=>{t.transaction.account.address='-1:'+'1'.repeat(64);},
  ]){const value=providerTrace();change(value);const h=harness(()=>json(value));await assert.rejects(h.read(traceRequest()),status(502));assert.equal(h.calls.length,1);}
  const deep=providerTrace();let leaf=deep.children[0];for(let i=0;i<5;i++){leaf.children=[structuredClone(providerTrace().children[0])];leaf=leaf.children[0];}
  assert.throws(()=>sanitizeTonTrace(deep),status(502));
});

test('HTTP errors, redirects, malformed media/UTF8/JSON and oversized streams never confirm a receipt',async()=>{
  for(const [response,expected] of [
    [()=>json({error:'raw provider sensitive'},{status:404}),404],
    [()=>json({error:'raw provider sensitive'},{status:429}),429],
    [()=>json({error:'raw provider sensitive'},{status:500}),502],
    [()=>new Response('',{status:302,headers:{location:'https://example.com','content-type':'application/json'}}),502],
    [()=>new Response('<html>',{headers:{'content-type':'text/html'}}),502],
    [()=>new Response('{bad',{headers:{'content-type':'application/json'}}),502],
    [()=>new Response(new Uint8Array([0xff]),{headers:{'content-type':'application/json'}}),502],
    [()=>new Response(null,{status:204,headers:{'content-type':'application/json'}}),502],
    [()=>new Response('{}',{headers:{'content-type':'application/json','content-length':'5000'}}),502],
    [()=>new Response('{}',{headers:{'content-type':'application/json','content-length':'1e9'}}),502],
    [()=>new Response(JSON.stringify({ok:true,result:'0'}),{headers:{'content-type':'text/x-application/json-evil'}}),502],
  ]){const h=harness(response);await assert.rejects(h.read(balanceRequest(ADDRESS)),status(expected));assert.equal(h.calls.length,1);}
  let cancelled=0;const h=harness(()=>({ok:true,status:200,headers:new Headers({'content-type':'application/json'}),body:{getReader:()=>({read:async()=>({done:false,value:new Uint8Array(4097)}),cancel:async()=>{cancelled++;}})}}));
  await assert.rejects(h.read(balanceRequest(ADDRESS)),status(502));assert.equal(cancelled,1);
  for(const [httpStatus,expected] of [[404,404],[429,429]]){
    const t=harness(()=>json({error:'raw provider sensitive'},{status:httpStatus}));await assert.rejects(t.read(traceRequest()),status(expected));assert.equal(t.calls.length,1);
  }
  const tooLarge=harness(()=>new Response('x'.repeat(1024*1024+1),{headers:{'content-type':'application/json'}}));
  await assert.rejects(tooLarge.read(traceRequest()),status(502));assert.equal(tooLarge.calls.length,1);
});

test('transport timeout/abort fails closed and clears only the local active-request flag',async()=>{
  const controller=new AbortController();let entered;
  const started=new Promise(resolve=>{entered=resolve;});
  let first=true;
  const h=harness((_url,options)=>{if(!first)return json({ok:true,result:'0'});first=false;return new Promise((_resolve,reject)=>{entered();options.signal.addEventListener('abort',()=>reject(options.signal.reason),{once:true});});});
  const pending=h.read(balanceRequest(ADDRESS),controller.signal);await started;
  controller.abort(new DOMException('Timed out','TimeoutError'));await assert.rejects(pending);assert.equal(h.calls.length,1);
  await assert.rejects(h.read(balanceRequest(OTHER)),status(429));
  h.advance(1100);assert.equal((await h.read(balanceRequest(OTHER))).nanoTon,'0');
  let fail=true;
  const traceFailure=harness(requestUrl=>{if(fail)throw new DOMException('Timed out','TimeoutError');return json(requestUrl.pathname.startsWith('/v2/traces/')?providerTrace():providerHeader());});
  await assert.rejects(traceFailure.read(traceRequest()));assert.equal(traceFailure.calls.length,1);
  fail=false;traceFailure.advance(4200);assert.equal((await traceFailure.read(traceRequest())).network,'-3');
});

test('mainnet balance is a distinct fixed GET with network-separated cache and no send authority',async()=>{
 const calls=[];let clock=1700000000000;const read=createTonReadProxy({now:()=>clock,fetchImpl:async(u,o)=>{calls.push({u:new URL(u),o});return json({ok:true,result:calls.at(-1).u.hostname==='toncenter.com'?'1000000000':'2000000000'});}});
 const mainnet=tonReadRequest(url('/api/ton/mainnet/balance?address='+encodeURIComponent(ADDRESS)));assert.deepEqual(mainnet,{kind:'mainnet-balance',address:ADDRESS});
 assert.deepEqual(await read(mainnet),{network:'-239',address:ADDRESS,nanoTon:'1000000000'});clock+=1100;assert.deepEqual(await read(balanceRequest(ADDRESS)),{network:'-3',address:ADDRESS,nanoTon:'2000000000'});
 assert.equal(calls.length,2);assert.equal(calls[0].u.origin,'https://toncenter.com');assert.equal(calls[0].u.pathname,'/api/v2/getAddressBalance');assert.deepEqual([...calls[0].u.searchParams],[['address',ADDRESS]]);assert.equal(calls[0].o.credentials,'omit');assert.equal(calls[0].o.method,'GET');assert.equal(calls[0].o.body,undefined);assert.equal(calls[0].o.redirect,'error');assert.deepEqual(Object.keys(calls[0].o.headers),['Accept']);
 assert.equal((await read(mainnet)).network,'-239');assert.equal(calls.length,2);
 for(const query of ['','?address='+ADDRESS+'&address='+ADDRESS,'?address='+ADDRESS+'&url=https://example.com','?address=-1:'+'1'.repeat(64)])assert.throws(()=>tonReadRequest(url('/api/ton/mainnet/balance'+query)),status(400));
});
test('mainnet balance errors and overflow never become a valid zero observation',async()=>{
 for(const response of [json({ok:true,result:'18446744073709551616'}),json({ok:true,result:0}),json({ok:false,result:'0'}),json({ok:true,result:'01'}),json({ok:true,result:'0'},{status:500})]){const read=createTonReadProxy({fetchImpl:async()=>response});await assert.rejects(read({kind:'mainnet-balance',address:ADDRESS}),status(502));}
});

test('mainnet trace pins hosts and block chain id, never downgrades to a testnet trace',async()=>{
  const request=tonReadRequest(url('/api/ton/mainnet/trace?messageHash='+MESSAGE_HASH));
  assert.deepEqual(request,{kind:'mainnet-trace',messageHash:MESSAGE_HASH});
  for(const id of [-239,-3]){
    const {read,calls}=harness(u=>json(u.pathname.startsWith('/v2/traces/')?providerTrace():{...providerHeader(),global_id:id}));
    if(id===-239)assert.equal((await read(request)).network,'-239');
    else await assert.rejects(read(request));
    assert.equal(calls.length,2);
    for(const c of calls)assert.equal(c.url.origin,'https://tonapi.io');
    assert.equal(calls[0].url.pathname,'/v2/traces/'+MESSAGE_HASH);
    assert.ok(calls[1].url.pathname.startsWith('/v2/blockchain/blocks/'));
  }
  for(const suffix of ['','?messageHash=foo','?messageHash='+MESSAGE_HASH+'&network=-3'])
    assert.throws(()=>tonReadRequest(url('/api/ton/mainnet/trace'+suffix)));
});
