// SPDX-License-Identifier: Apache-2.0
// Mock official-SDK boundary only: no network, wallet, signature or real BOC.
import test from 'node:test';
import assert from 'node:assert/strict';
import {TON_SDK,TON_BRIDGE_ORIGINS} from '../web/ton-config.mjs';
import {parseMainnetTonAccount,prepareMainnetTonTransfer,parseTonAccount,prepareTonTransfer,TON_MAX_NANOTON} from '../web/ton-domain.mjs';
import {MainnetTonConnectPort,loadTonSdk,memoryTonStorage,TonConnectPort} from '../web/ton-connect-port.mjs';
import {Address,beginCell,storeMessage,normalizeExternalBoc} from '../web/ton-codec-0.63.1.mjs';
const NOW=1800000000000,OWNER='0:'+'1'.repeat(64),OTHER='0:'+'2'.repeat(64);
const ACCOUNT={chain:'-3',address:OWNER},RECIPIENT=parseTonAccount({chain:'-3',address:OTHER}).friendly;
const FEATURES=[{name:'SendTransaction',maxMessages:4}];
const BOC=Buffer.from([0xb5,0xee,0x9c,0x72,0,1,2]).toString('base64');
function deferred(){let resolve,reject;const promise=new Promise((yes,no)=>{resolve=yes;reject=no;});return {promise,resolve,reject};}
function documentFixture(){
  const scripts=[];
  return {scripts,createElement(name){assert.equal(name,'script');return {removed:false,remove(){this.removed=true;}};},head:{append(script){scripts.push(script);}}};
}
function sdkFixture(registry=[{name:'Fixture Wallet',jsBridgeKey:'fixture',injected:true,features:FEATURES}]){
  const instances=[],featureChecks=[];
  class UserRejectsError extends Error{}
  class TonConnect{
    calls=[];handlers=new Map();status=null;statusError=null;offCalls=0;connectLink=undefined;
    constructor(options){this.options=options;instances.push(this);}
    setConnectionNetwork(network){this.calls.push({method:'setConnectionNetwork',argument:network});}
    onStatusChange(ok,error){this.status=ok;this.statusError=error;return ()=>{this.offCalls++;this.status=null;this.statusError=null;};}
    emitWallet(account=ACCOUNT,features=FEATURES){this.status?.({account,device:{features}});}
    emitNull(){this.status?.(null);}
    emitError(){this.statusError?.(new Error('Private SDK transport error must not be surfaced'));}
    async getWallets(){this.calls.push({method:'getWallets'});if(this.handlers.has('getWallets'))return this.handlers.get('getWallets')();return structuredClone(registry);}
    connect(source,options){this.calls.push({method:'connect',argument:structuredClone(source),options});if(this.handlers.has('connect'))return this.handlers.get('connect')(source);return this.connectLink;}
    async disconnect(){this.calls.push({method:'disconnect'});if(this.handlers.has('disconnect'))return this.handlers.get('disconnect')();this.emitNull();}
    async sendTransaction(request){this.calls.push({method:'sendTransaction',argument:structuredClone(request)});if(this.handlers.has('sendTransaction'))return this.handlers.get('sendTransaction')(request);return {boc:BOC};}
    restoreConnection(){throw new Error('Automatic connection restore is forbidden by this fixture.');}
    pauseConnection(){this.calls.push({method:'pauseConnection'});}
    count(method){return this.calls.filter(call=>call.method===method).length;}
  }
  const sdk={TonConnect,UserRejectsError,checkRequiredWalletFeatures(features,required){featureChecks.push({features:structuredClone(features),required:structuredClone(required)});return Array.isArray(features)&&features.some(feature=>feature==='SendTransaction'||feature?.name==='SendTransaction'&&feature.maxMessages>=required.sendTransaction.minMessages);}};
  return {sdk,instances,featureChecks};
}
function setup({registry,fetchImpl,now=()=>NOW,onLink=()=>{},origin='https://wallet.yldx.ai'}={}){
  const fixture=sdkFixture(registry),requests=[];
  const fetcher=fetchImpl??(async(url,options)=>{requests.push({url,options});return response({network:'-3',address:OWNER,nanoTon:'10000000000'});});
  const port=new TonConnectPort(fixture.sdk,{origin,now,onLink,fetchImpl:fetcher});return {...fixture,port,connector:fixture.instances[0],requests};
}
function response(value,{ok=true,contentType='application/json',text}={}){return new Response(text??JSON.stringify(value),{status:ok?200:502,headers:{'Content-Type':contentType}});}
async function connected(options={}){const fixture=setup(options);await fixture.port.listWallets();const pending=fixture.port.connect('0');fixture.connector.emitWallet();await pending;return fixture;}
const request=()=>structuredClone(prepareTonTransfer({account:ACCOUNT,recipient:RECIPIENT,amount:'1',nowSeconds:NOW/1000}).request);
function externalBoc(destination=OWNER){
  // Deliberately unsigned/non-wallet body: a local codec vector, NEVER BROADCAST.
  const body=beginCell().storeUint(0,32).storeUint(7,32).endCell();
  return beginCell().store(storeMessage({info:{type:'external-in',src:undefined,dest:Address.parse(destination),importFee:0n},init:null,body},{forceRef:true})).endCell().toBoc({idx:false}).toString('base64');
}
function publicRecord(){
  const review=prepareTonTransfer({account:ACCOUNT,recipient:RECIPIENT,amount:'1',nowSeconds:NOW/1000});
  return {id:'public-fixture-id',createdAt:review.createdAt,updatedAt:review.createdAt,status:'submitted-unverified',network:'-3',owner:OWNER,recipient:RECIPIENT,amount:'1000000000',validUntil:review.request.validUntil,intent:review.intent,responseBytes:7,messageHash:normalizeExternalBoc(externalBoc()).messageHash,receipt:null};
}

test('explicit SDK loader always inserts the exact SRI script, including with an ambient namespace',async()=>{
  const doc=documentFixture(),ambient=sdkFixture().sdk;let reads=0;
  const scope={get TonConnectSDK(){reads++;return ambient;}};
  const pending=loadTonSdk(doc,scope);assert.equal(doc.scripts.length,1);assert.equal(reads,0);
  const script=doc.scripts[0];assert.equal(script.src,TON_SDK.url);assert.equal(script.integrity,TON_SDK.integrity);assert.equal(script.crossOrigin,'anonymous');assert.equal(script.referrerPolicy,'no-referrer');assert.equal(script.async,true);
  assert.equal(loadTonSdk(doc,scope),pending);assert.equal(doc.scripts.length,1);
  let settled=false;pending.then(()=>{settled=true;});await Promise.resolve();assert.equal(settled,false);
  script.onload();assert.equal(await pending,ambient);assert.equal(reads,2);
});

test('SDK integrity/load failures, missing namespace and timeout cannot fall back to ambient bypass',async t=>{
  const doc=documentFixture(),pending=loadTonSdk(doc,{TonConnectSDK:sdkFixture().sdk});doc.scripts[0].onerror();await assert.rejects(pending,/verified or loaded/);assert.equal(doc.scripts[0].removed,true);
  const absent=documentFixture(),missing=loadTonSdk(absent,{});absent.scripts[0].onload();await assert.rejects(missing,/reviewed wallet SDK/);
  t.mock.timers.enable({apis:['setTimeout']});const timed=documentFixture(),timeout=loadTonSdk(timed,{TonConnectSDK:sdkFixture().sdk}),rejected=assert.rejects(timeout,/did not load/);t.mock.timers.tick(15001);await rejected;assert.equal(timed.scripts[0].removed,true);const second=loadTonSdk(timed,{});
  assert.notEqual(second,timeout);assert.equal(timed.scripts.length,2);
  timed.scripts[1].onload();await assert.rejects(second,/reviewed wallet SDK/);
});

test('transport storage is isolated in memory and constructor starts no wallet/restore/registry requests',async()=>{
  const first=memoryTonStorage(),second=memoryTonStorage();assert.equal(await first.getItem('transport'),null);await first.setItem('transport','public fixture transport session');assert.equal(await second.getItem('transport'),null);assert.equal(await first.getItem('transport'),'public fixture transport session');await first.removeItem('transport');assert.equal(await first.getItem('transport'),null);
  const {port,connector}=setup();assert.deepEqual(connector.calls,[{method:'setConnectionNetwork',argument:'-3'}]);assert.equal(port.account,null);
  assert.equal(connector.options.manifestUrl,'https://wallet.yldx.ai/tonconnect-manifest.json');assert.deepEqual(connector.options.analytics,{mode:'off'});assert.equal(connector.options.walletsListSource,TON_SDK.walletsListSource);assert.deepEqual(connector.options.walletsRequiredFeatures,{sendTransaction:{minMessages:1}});
  assert.equal(typeof connector.options.storage.getItem,'function');assert.equal(await connector.options.storage.getItem('empty'),null);port.dispose();assert.equal(connector.offCalls,1);assert.equal(connector.count('pauseConnection'),1);assert.equal(connector.count('disconnect'),0);
});

test('manifest origin must be HTTPS without credentials, path, query or fragment',()=>{
  for(const origin of ['http://wallet.yldx.ai','https://user:pass@wallet.yldx.ai','https://wallet.yldx.ai/path','https://wallet.yldx.ai/?query=1','https://wallet.yldx.ai/#fragment'])assert.throws(()=>setup({origin}));
});

test('every registry entry remains visible with explicit capability and transport availability',async()=>{
  const registry=[
    {name:'Injected',jsBridgeKey:'fixture',injected:true,features:FEATURES},
    {name:'Remote',bridgeUrl:TON_BRIDGE_ORIGINS[0]+'/bridge',universalLink:'https://wallet.example/connect#open',features:FEATURES},
    {name:'Unreviewed bridge',bridgeUrl:'https://unreviewed.example/bridge',universalLink:'https://wallet.example/connect',features:FEATURES},
    {name:'No transfer',jsBridgeKey:'fixture2',embedded:true,features:[]},
    {name:'No transport',features:FEATURES},
    {name:'bad\nname',jsBridgeKey:'fixture3',injected:true,features:FEATURES},
    {name:'Bad scheme',bridgeUrl:'http://connect.ton.org',universalLink:'https://wallet.example/connect',features:FEATURES},
    {name:'Credentials',bridgeUrl:'https://user:pass@connect.ton.org',universalLink:'https://wallet.example/connect',features:FEATURES},
    {name:'Bad universal',bridgeUrl:TON_BRIDGE_ORIGINS[0],universalLink:'javascript:alert(1)',features:FEATURES},
  ];
  const {port,connector,featureChecks}=setup({registry});const rows=await port.listWallets();assert.equal(rows.length,registry.length);assert.deepEqual(rows.map(row=>row.key),registry.map((_,i)=>String(i)));
  assert.deepEqual(rows.map(row=>row.available),[true,true,false,false,false,true,false,false,false]);assert.equal(rows[5].name,'Wallet');assert.equal(rows.every(Object.isFrozen),true);assert.equal(rows.filter(row=>!row.available).every(row=>row.reason.length>0),true);assert.equal(connector.count('connect'),0);assert.equal(featureChecks.every(call=>call.required.sendTransaction.minMessages===1),true);
  assert.throws(()=>port.connect('2'),/available wallet/);assert.throws(()=>port.connect('unknown'),/available wallet/);port.dispose();
});

test('registry bounds reject malformed or oversized responses without silently showing a partial picker',async()=>{
  const {port,connector}=setup();for(const result of [null,{},'registry',Array(301).fill({})]){connector.handlers.set('getWallets',()=>result);await assert.rejects(port.listWallets(),/registry/);}
  connector.handlers.set('getWallets',()=>Array.from({length:300},(_,i)=>({name:'Wallet '+i})));assert.equal((await port.listWallets()).length,300);port.dispose();
});

test('explicit connect uses reviewed registry source and exact testnet, then exposes copied public account',async()=>{
  const links=[],{port,connector}=setup({onLink:link=>links.push(link)});await port.listWallets();let notices=0;const off=port.subscribe(()=>{notices++;});
  const pending=port.connect('0');assert.throws(()=>port.connect('0'),/already open/);assert.equal(connector.calls.at(-2).method,'setConnectionNetwork');assert.equal(connector.calls.at(-2).argument,'-3');assert.deepEqual(connector.calls.at(-1),{method:'connect',argument:{jsBridgeKey:'fixture'},options:{openingDeadlineMS:12000}});
  connector.emitWallet();assert.equal((await pending).address,OWNER);assert.equal(port.account.chain,'-3');const copy=port.account;copy.address=OTHER;assert.equal(port.account.address,OWNER);assert.equal(notices,1);assert.deepEqual(links,[null]);off();await port.disconnect();assert.equal(port.account,null);assert.equal(notices,1);port.dispose();
});

test('wrong chain, missing transaction capability and status errors reject connection without a transfer',async()=>{
  for(const kind of ['mainnet','features','status-error']){
    const {port,connector}=setup();await port.listWallets();const pending=port.connect('0');
    if(kind==='mainnet')connector.emitWallet({chain:'-239',address:OWNER});else if(kind==='features')connector.emitWallet(ACCOUNT,[]);else connector.emitError();
    await assert.rejects(pending,/testnet|not approved/);assert.equal(port.account,null);assert.equal(connector.count('sendTransaction'),0);port.dispose();
  }
});

test('connection cancellation and timeout reject late wallet callbacks instead of restoring authority',async t=>{
  const {port,connector}=setup();await port.listWallets();const pending=port.connect('0'),rejected=assert.rejects(pending,/cancelled/);await port.disconnect();await rejected;connector.emitWallet();assert.equal(port.account,null);port.dispose();
  t.mock.timers.enable({apis:['setTimeout']});const timed=setup();await timed.port.listWallets();const opening=timed.port.connect('0'),timeout=assert.rejects(opening,/timed out/);t.mock.timers.tick(90001);await timeout;timed.connector.emitWallet();assert.equal(timed.port.account,null);assert.equal(timed.connector.count('sendTransaction'),0);timed.port.dispose();
});

test('a disconnect in flight prevents starting a fresh connection which could accept an old session event',async()=>{
  const {port,connector}=await connected(),gate=deferred();connector.handlers.set('disconnect',()=>gate.promise);
  const disconnecting=port.disconnect();let extra;
  try{assert.throws(()=>{extra=port.connect('0');extra.catch(()=>{});},/disconnect|open|unavailable/);}finally{gate.resolve();await disconnecting;port.dispose();if(extra)await extra.catch(()=>{});}
});

test('manual balance uses own API with no credentials and rejects late account substitution',async()=>{
  const {port,connector,requests}=await connected();assert.deepEqual(await port.readBalance(OWNER),{units:10000000000n,observedAt:NOW});assert.equal(requests.length,1);assert.equal(requests[0].url,'/api/ton/testnet/balance?address='+encodeURIComponent(OWNER));
  assert.equal(requests[0].options.method,'GET');assert.equal(requests[0].options.credentials,'omit');assert.equal(requests[0].options.cache,'no-store');assert.equal(requests[0].options.redirect,'error');assert.equal(requests[0].options.signal instanceof AbortSignal,true);
  await assert.rejects(port.readBalance(OTHER),/account changed/);assert.equal(requests.length,1);port.dispose();
  const gate=deferred(),entered=deferred(),late=await connected({fetchImpl:()=>{entered.resolve();return gate.promise;}});const reading=late.port.readBalance(OWNER);await entered.promise;late.connector.emitWallet({chain:'-3',address:OTHER});gate.resolve(response({network:'-3',address:OWNER,nanoTon:'1'}));await assert.rejects(reading,/match/);late.port.dispose();assert.equal(connector.count('sendTransaction'),0);
});

test('balance transport/parser rejects bad status, type, size, network, account and quantity',async()=>{
  const cases=[
    response({}, {ok:false}),response({}, {contentType:'text/html'}),response({}, {text:'bad json'}),response({}, {text:'x'.repeat(4097)}),
    response({network:'-239',address:OWNER,nanoTon:'1'}),response({network:'-3',address:OTHER,nanoTon:'1'}),
    ...['-1','01','1.1','1e3','1'.repeat(37),1,null].map(nanoTon=>response({network:'-3',address:OWNER,nanoTon})),
  ];
  for(const bad of cases){const {port}=await connected({fetchImpl:async()=>bad});await assert.rejects(port.readBalance(OWNER));port.dispose();}
});

test('balance cannot escape the declared uint64 profile or return an invalid observation clock',async()=>{
  const over=await connected({fetchImpl:async()=>response({network:'-3',address:OWNER,nanoTon:(TON_MAX_NANOTON+1n).toString()})});try{await assert.rejects(over.port.readBalance(OWNER));}finally{over.port.dispose();}
  const invalid=await connected({now:()=>NaN});try{await assert.rejects(invalid.port.readBalance(OWNER));}finally{invalid.port.dispose();}
});

test('send admits only an exact plain native testnet request and returns BOC without claiming a receipt',async()=>{
  const {port,connector}=await connected();const prepared=request(),result=await port.sendTransaction(prepared);assert.deepEqual(result,{boc:BOC});assert.deepEqual(connector.calls.find(call=>call.method==='sendTransaction').argument,prepared);assert.equal('hash' in result,false);assert.equal('status' in result,false);port.dispose();
});

test('wrong chain/from, expired or long reviews, invalid quantities/recipient/batches/payload cannot dispatch',async()=>{
  const changes=[
    r=>{r.network='-239';},r=>{r.from=OTHER;},r=>{r.validUntil=NOW/1000;},r=>{r.validUntil=NOW/1000+61;},r=>{r.validUntil='later';},
    r=>{r.messages[0].amount='0';},r=>{r.messages[0].amount='01';},r=>{r.messages[0].amount='1.0';},r=>{r.messages[0].amount=(TON_MAX_NANOTON+1n).toString();},
    r=>{r.messages[0].address=OTHER;},r=>{r.messages[0].address=parseTonAccount(ACCOUNT).friendly;},r=>{r.messages=[];},r=>{r.messages.push({...r.messages[0]});},
    r=>{r.messages[0].payload='unsupported';},r=>{r.messages[0].stateInit='unsupported';},r=>{r.sendMode=3;},r=>{r.items=[];},
  ];
  const {port,connector}=await connected();for(const change of changes){const changed=request();change(changed);await assert.rejects(port.sendTransaction(changed));assert.equal(connector.count('sendTransaction'),0);}port.dispose();
});

test('send fails closed on a non-finite local clock',async()=>{
  const {port,connector}=await connected({now:()=>NaN});try{await assert.rejects(port.sendTransaction(request()));assert.equal(connector.count('sendTransaction'),0);}finally{port.dispose();}
});

test('non-enumerable/symbol execution fields and accessor data cannot enter the SDK boundary',async()=>{
  const {port,connector}=await connected();
  try{
    const mutations=[r=>{Object.defineProperty(r.messages[0],'payload',{value:'not allowed'});},r=>{r[Symbol('payload')]='not allowed';},r=>{r.messages.extra='not allowed';}];
    for(const mutate of mutations){const changed=request();mutate(changed);await assert.rejects(port.sendTransaction(changed));assert.equal(connector.count('sendTransaction'),0);}
    let read=0;const changed=request();Object.defineProperty(changed.messages[0],'amount',{enumerable:true,get(){read++;return '1000000000';}});await assert.rejects(port.sendTransaction(changed));assert.equal(read,0);assert.equal(connector.count('sendTransaction'),0);
  }finally{port.dispose();}
});

test('only the exact SDK UserRejectsError class is recognized and disposal closes transport facilities',async()=>{
  const {sdk,port,connector}=await connected();assert.equal(port.isUserRejected(new sdk.UserRejectsError()),true);assert.equal(port.isUserRejected({code:300}),false);assert.equal(port.isUserRejected(new Error('rejected')),false);
  let notices=0;port.subscribe(()=>{notices++;});port.dispose();port.dispose();assert.equal(port.account,null);assert.equal(connector.offCalls,1);assert.equal(connector.count('pauseConnection'),1);connector.emitWallet();assert.equal(port.account,null);assert.equal(notices,0);await assert.rejects(port.listWallets(),/closed/);assert.throws(()=>port.connect('0'),/unavailable/);await assert.rejects(port.sendTransaction(request()),/context changed/);
});

test('message identity uses local official-codec parsing and binds the external destination to reviewed sender',async()=>{
  const {port,connector,requests}=await connected(),boc=externalBoc(),expected=normalizeExternalBoc(boc);
  assert.equal(port.messageIdentity(boc,request()),expected.messageHash);assert.match(expected.messageHash,/^[0-9a-f]{64}$/);assert.equal(expected.destination,OWNER);
  assert.throws(()=>port.messageIdentity(externalBoc(OTHER),request()),/sender/);
  assert.throws(()=>port.messageIdentity(boc,{...request(),network:'-239'}),/sender/);
  for(const value of [BOC,'not base64','0x'+'a'.repeat(64)])assert.throws(()=>port.messageIdentity(value,request()));
  assert.equal(connector.count('sendTransaction'),0);assert.equal(requests.length,0);port.dispose();
});

test('reconciliation queries only message hash and wrong network/trace is never a successful receipt',async()=>{
  const queries=[],record=publicRecord();
  const {port,connector}=await connected({fetchImpl:async(url,options)=>{queries.push({url,options});return response({network:'-239',messageHash:record.messageHash,trace:null,blockHeaders:[],fetchedAt:new Date(NOW).toISOString()});}});
  const result=await port.reconcile(record);assert.deepEqual(result,{status:'UNCONFIRMED',reason:'NETWORK_MISMATCH'});assert.equal(queries.length,1);assert.equal(queries[0].url,'/api/ton/testnet/trace?messageHash='+record.messageHash);
  assert.equal(queries[0].options.credentials,'omit');assert.equal(queries[0].options.cache,'no-store');assert.equal(queries[0].options.redirect,'error');assert.equal(queries[0].url.includes('boc'),false);assert.equal(queries[0].url.includes('recipient'),false);assert.equal(connector.count('sendTransaction'),0);
  for(const changed of [{...record,network:'-239'},{...record,owner:OTHER},{...record,messageHash:'invalid'}])await assert.rejects(port.reconcile(changed),/original TON testnet wallet/);
  assert.equal(queries.length,1);port.dispose();
});

test('trace 404, non-JSON, oversize and malformed UTF-8 cannot become confirmed',async()=>{
  const invalidUtf8=new Response(Uint8Array.from([0xff,0xfe]),{headers:{'Content-Type':'application/json'}});
  for(const bad of [response({}, {ok:false}),response({}, {contentType:'text/html'}),response({}, {text:'bad json'}),response({}, {text:'x'.repeat(1024*1024+1)}),invalidUtf8]){
    const {port,connector}=await connected({fetchImpl:async()=>bad});await assert.rejects(port.reconcile(publicRecord()));assert.equal(connector.count('sendTransaction'),0);port.dispose();
  }
});

test('account changed while awaiting trace prevents late receipt verification',async()=>{
  const gate=deferred(),entered=deferred(),{port,connector}=await connected({fetchImpl:()=>{entered.resolve();return gate.promise;}});
  const checking=port.reconcile(publicRecord());await entered.promise;connector.emitWallet({chain:'-3',address:OTHER});gate.resolve(response({network:'-3',messageHash:publicRecord().messageHash,trace:null,blockHeaders:[],fetchedAt:new Date(NOW).toISOString()}));
  await assert.rejects(checking,/account changed/);assert.equal(connector.count('sendTransaction'),0);port.dispose();
});

test('mainnet fixes manifest, network, recipient, sender, native amount and explicit approval',async()=>{
  const {sdk,instances}=sdkFixture(),reads=[];
  assert.throws(()=>new MainnetTonConnectPort(sdk,{origin:'https://example.com'}));
  const port=new MainnetTonConnectPort(sdk,{now:()=>NOW,fetchImpl:async url=>{
    reads.push(url);return Response.json({network:'-239',address:OWNER,nanoTon:'9000000000'});
  }});
  const conn=instances[0],account={chain:'-239',address:OWNER};
  assert.equal(conn.options.manifestUrl,'https://wallet.yldx.ai/tonconnect-mainnet.json');
  assert.equal(conn.calls[0].argument,'-239');
  await port.listWallets();
  const connecting=port.connect('0');conn.emitWallet(account);await connecting;
  const recipient=parseMainnetTonAccount({...account,address:OTHER}).friendly;
  assert.ok(recipient.startsWith('UQ'));
  const input={account,recipient,amount:'1.000000001',nowSeconds:NOW/1000};
  for(const bad of [RECIPIENT,OTHER,port.account.friendly,recipient.slice(0,-1)+'!'])
    assert.throws(()=>prepareMainnetTonTransfer({...input,recipient:bad}));
  assert.throws(()=>prepareMainnetTonTransfer({...input,account:ACCOUNT}));
  const {request}=prepareMainnetTonTransfer(input);
  assert.equal((await port.readBalance(OWNER)).units,9000000000n);
  assert.deepEqual(reads,['/api/ton/mainnet/balance?address='+encodeURIComponent(OWNER)]);
  for(const changed of [{network:'-3'},{from:OTHER},{messages:[{address:RECIPIENT,amount:'1'}]},
      {messages:[{...request.messages[0],payload:'AA=='}]},{validUntil:NOW/1000}])
    await assert.rejects(port.sendTransaction({...request,...changed}));
  assert.equal(conn.count('sendTransaction'),0);
  await port.sendTransaction(request);
  assert.equal(conn.count('sendTransaction'),1);
  assert.deepEqual(conn.calls.at(-1).argument,{network:'-239',from:OWNER,validUntil:NOW/1000+60,messages:[{address:recipient,amount:'1000000001'}]});
  port.dispose();
});

test('mainnet refuses a remote link substituted for the selected registry wallet',async()=>{
  const {sdk,instances}=sdkFixture([{name:'Example',universalLink:'https://wallet.example/app',bridgeUrl:TON_BRIDGE_ORIGINS[0],features:FEATURES}]);
  let opened=false;const port=new MainnetTonConnectPort(sdk,{onLink:x=>{if(x)opened=true;}});
  await port.listWallets();instances[0].connectLink='https://other.example/app';
  await assert.rejects(port.connect('0'));assert.equal(opened,false);port.dispose();
});
