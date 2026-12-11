// SPDX-License-Identifier: Apache-2.0
// Synthetic public account fixtures only. No signing, messages or financial I/O.
import test from 'node:test';
import assert from 'node:assert/strict';
import {createTonTransactionsProxy,tonTransactionsReadRequest,sanitizeTonTransactions,TonTransactionsReadError,TON_TRANSACTIONS_SOURCE} from '../tool/ton-transactions-proxy.mjs';
const START=1800000000000,raw=n=>'0:'+BigInt(n).toString(16).padStart(64,'0'),OWNER=raw(1),OTHER=raw(2),MAX_LT=(1n<<64n)-1n,MAX_COINS=(1n<<120n)-1n;
const request=(address=OWNER)=>({kind:'mainnet-transactions',address}),url=path=>new URL(path,'https://wallet.yldx.ai');
function row(n=0){return {account:OWNER,hash:Buffer.alloc(32,n+1).toString('base64'),lt:(MAX_LT-BigInt(n)).toString(),now:Math.floor(START/1000)-n,total_fees:'9007199254740993',emulated:false,description:{aborted:n%2===0,type:'ord',private:'STRIP_PRIVATE'},in_msg:{message_content:{body:'STRIP_BOC',decoded:{comment:'STRIP_PRIVATE'}}},out_msgs:[{destination:OTHER,message_content:{body:'STRIP_BOC'}}],account_state_before:{data_boc:'STRIP_PRIVATE'}};}
const upstream=(rows=[row()])=>({transactions:rows,address_book:{private:'STRIP_PRIVATE'}}),response=(value=upstream(),headers={})=>new Response(JSON.stringify(value),{headers:{'content-type':'application/json',...headers}});
const status=expected=>error=>{assert.ok(error instanceof TonTransactionsReadError);assert.equal(error.status,expected);assert.doesNotMatch(error.message,/SENSITIVE|STRIP|https:|signature|cookie/i);return true;};
function fixture(handler){let time=START;const calls=[],read=createTonTransactionsProxy({now:()=>time,fetchImpl:async(...args)=>{calls.push(args);return handler?handler(...args):response();}});return {read,calls,advance:ms=>{time+=ms;}};}

test('route is one exact GET, one nonzero canonical raw address, no caller filters or identities',()=>{
 assert.deepEqual(tonTransactionsReadRequest(url('/api/ton/mainnet/transactions?address='+OWNER)),request());
 for(const path of ['/api/ton/mainnet/transactions','/api/ton/mainnet/transactions?address='+OWNER+'&address='+OWNER,'/api/ton/mainnet/transactions?address='+OWNER+'&limit=1000','/api/ton/mainnet/transactions?address='+OWNER+'&url=https://other.invalid','/api/ton/mainnet/transactions?address='+OWNER+'#x','/api/ton/mainnet/transactions?address=0:'+'0'.repeat(64),'/api/ton/mainnet/transactions?address=-1:'+'1'.repeat(64),'/api/ton/mainnet/transactions?address=0:'+'A'.repeat(64)])assert.throws(()=>tonTransactionsReadRequest(url(path)),status(400));
 assert.throws(()=>tonTransactionsReadRequest(new URL('https://user:pass@wallet.yldx.ai/api/ton/mainnet/transactions?address='+OWNER)),status(400));
 for(const method of ['POST','PUT','DELETE','HEAD','get'])assert.throws(()=>tonTransactionsReadRequest(url('/api/ton/mainnet/transactions?address='+OWNER),method),status(405));
 for(const path of ['/api/ton/mainnet/transactions/','/api/ton/testnet/transactions','/api/ton/mainnet/send','/api/ton/mainnet/%74ransactions'])assert.throws(()=>tonTransactionsReadRequest(url(path)),status(404));
});
test('capability rejects ambient credentials, arbitrary targets, inherited fields and accessors before fetch',async()=>{
 let touched=0;for(const value of [null,[],{},Object.create(request()),{...request(),url:'https://other.invalid'},{...request(),Authorization:'SENSITIVE'},{...request(),Cookie:'SENSITIVE'},{kind:'mainnet-transactions',get address(){touched++;return OWNER;}},{get kind(){touched++;return 'mainnet-transactions';},address:OWNER}]){const f=fixture();await assert.rejects(f.read(value),status(400));assert.equal(f.calls.length,0);}assert.equal(touched,0);
});
test('one fixed anonymous GET exposes only bounded immutable transaction scalars, no message bodies or profile metadata',async()=>{
 const f=fixture(),v=await f.read(request());const [target,o]=f.calls[0],u=new URL(target);assert.equal(u.origin+u.pathname,TON_TRANSACTIONS_SOURCE);assert.deepEqual([...u.searchParams],[['account',OWNER],['limit','21'],['offset','0'],['sort','desc']]);assert.equal(o.method,'GET');assert.equal(o.credentials,'omit');assert.equal(o.redirect,'error');assert.equal(o.cache,'no-store');assert.equal(o.referrerPolicy,'no-referrer');assert.equal(o.body,undefined);assert.deepEqual([...new Headers(o.headers)],[['accept','application/json'],['user-agent','YLDX-Wallet-Public-Reader']]);
 assert.deepEqual(Object.keys(v),['schema','network','address','source','observedAt','expiresAt','transactions','complete','truncated']);assert.equal(v.network,'-239');assert.equal(Date.parse(v.expiresAt)-Date.parse(v.observedAt),30000);assert.deepEqual(v.transactions[0],{hash:'01'.repeat(32),logicalTime:MAX_LT.toString(),timestamp:START/1000,totalFeesNano:'9007199254740993',aborted:true});assert.ok(Object.isFrozen(v)&&Object.isFrozen(v.transactions)&&Object.isFrozen(v.transactions[0]));assert.ok(Buffer.byteLength(JSON.stringify(v))<=16384);assert.doesNotMatch(JSON.stringify(v),/STRIP|body|message_content|address_book|destination|boc|account_state|settlement|profit/);
});
test('discarded bodies, account states and address-book accessors never execute',()=>{
 const v=upstream();for(const obj of [v,v.transactions[0],v.transactions[0].description])Object.defineProperty(obj,'private',{get(){assert.fail('Private fields must not run');},enumerable:true});for(const key of ['in_msg','out_msgs','account_state_before'])Object.defineProperty(v.transactions[0],key,{get(){assert.fail('Message/profile data must not run');},enumerable:true});Object.defineProperty(v,'address_book',{get(){assert.fail('Address book must not run');},enumerable:true});assert.equal(sanitizeTonTransactions(v,OWNER,START).transactions.length,1);
});
test('hash encoding, owner binding, non-emulation and strict newest-first identities fail closed',()=>{
 for(const change of [r=>r.account=OTHER,r=>r.account=raw(0),r=>r.emulated=true,r=>delete r.emulated,r=>r.hash='A'.repeat(43)+'!',r=>r.hash='A'.repeat(42)+'B=',r=>r.hash='private',r=>r.lt='01',r=>r.lt=(MAX_LT+1n).toString()]){const r=row();change(r);assert.throws(()=>sanitizeTonTransactions(upstream([r]),OWNER,START),status(502));}
 assert.equal(sanitizeTonTransactions(upstream([{...row(),hash:'AB'.repeat(32),account:OWNER.toUpperCase()}]),OWNER,START).transactions[0].hash,'ab'.repeat(32));
 for(const rows of [[row(),row()],[row(1),row(0)],[row(),{...row(1),lt:row().lt}]])assert.throws(()=>sanitizeTonTransactions(upstream(rows),OWNER,START),status(502));
});
test('fee and logical-time precision remain exact; missing values never become zero and execution remains nullable',()=>{
 for(const fee of ['0','9007199254740993',MAX_COINS.toString()])assert.equal(sanitizeTonTransactions(upstream([{...row(),total_fees:fee}]),OWNER,START).transactions[0].totalFeesNano,fee);
 for(const value of [null,undefined,0,'01','-1','1e9',(MAX_COINS+1n).toString()])assert.throws(()=>sanitizeTonTransactions(upstream([{...row(),total_fees:value}]),OWNER,START),status(502));
 for(const description of [undefined,null,{}, {aborted:true},{aborted:false}])assert.equal(sanitizeTonTransactions(upstream([{...row(),description}]),OWNER,START).transactions[0].aborted,description?.aborted??null);
 for(const value of ['false',null,1])assert.throws(()=>sanitizeTonTransactions(upstream([{...row(),description:{aborted:value}}]),OWNER,START),status(502));
 for(const stamp of [-1,1.5,4294967296,START/1000+301,'1'])assert.throws(()=>sanitizeTonTransactions(upstream([{...row(),now:stamp}]),OWNER,START),status(502));
});
test('empty is an indexed page, and 21st sentinel is validated without extra pagination or partial success',()=>{
 const empty=sanitizeTonTransactions(upstream([]),OWNER,START);assert.deepEqual(empty.transactions,[]);assert.equal(empty.complete,true);const v=upstream(Array.from({length:21},(_,i)=>row(i))),out=sanitizeTonTransactions(v,OWNER,START);assert.equal(out.transactions.length,20);assert.equal(out.complete,false);assert.equal(out.truncated,true);v.transactions[20].account=OTHER;assert.throws(()=>sanitizeTonTransactions(v,OWNER,START),status(502));
 for(const rows of [Array(1),Array.from({length:22},(_,i)=>row(i))])assert.throws(()=>sanitizeTonTransactions(upstream(rows),OWNER,START),status(502));const r=upstream();Object.defineProperty(r.transactions[0],'hash',{get(){assert.fail('Getter must not run');},enumerable:true});assert.throws(()=>sanitizeTonTransactions(r,OWNER,START),status(502));
 for(const at of [-1,NaN,Infinity,1.5,253402300770000])assert.throws(()=>sanitizeTonTransactions(upstream(),OWNER,at),status(502));
});
test('owner-bound 30s cache preserves original time, expires without stale fallback',async()=>{
 let broken=false;const f=fixture(target=>broken?new Response('SENSITIVE',{status:503}):response(upstream([{...row(),account:new URL(target).searchParams.get('account')}]))),first=await f.read(request());f.advance(1100);const other=await f.read(request(OTHER));assert.equal(other.address,OTHER);assert.equal(await f.read(request()),first);f.advance(28899);assert.equal(await f.read(request()),first);f.advance(1);broken=true;await assert.rejects(f.read(request()),status(502));assert.equal(f.calls.length,3);await assert.rejects(f.read(request()),status(429));
});
test('one inflight operation and 1100ms budget prevent owner rotation or failure bursts',async()=>{
 let release;const f=fixture(()=>new Promise(r=>{release=r;})),pending=f.read(request());await assert.rejects(f.read(request(OTHER)),status(429));release(response());await pending;const bad=fixture(()=>{throw Error('SENSITIVE');});await assert.rejects(bad.read(request()),status(502));bad.advance(1099);await assert.rejects(bad.read(request(OTHER)),status(429));assert.equal(bad.calls.length,1);bad.advance(1);await assert.rejects(bad.read(request()),status(502));assert.equal(bad.calls.length,2);
});
test('cancelled requests settle despite ignored abort and cannot seed cache late',async()=>{
 let release,hanging=true;const f=fixture(()=>hanging?new Promise(r=>{release=r;}):response()),c=new AbortController(),pending=f.read(request(),c.signal);c.abort();await assert.rejects(pending,status(499));assert.equal(f.calls[0][1].signal.aborted,true);release(response());await Promise.resolve();f.advance(1100);hanging=false;await f.read(request());assert.equal(f.calls.length,2);const stopped=new AbortController();stopped.abort();await assert.rejects(f.read(request(),stopped.signal),status(499));
});
test('eight-second deadline settles ignored abort without delayed cache admission',async t=>{
 t.mock.timers.enable({apis:['setTimeout']});let release;const f=fixture(()=>new Promise(r=>{release=r;})),pending=f.read(request()),check=assert.rejects(pending,status(504));t.mock.timers.tick(7999);assert.equal(f.calls[0][1].signal.aborted,false);t.mock.timers.tick(1);await check;assert.equal(f.calls[0][1].signal.aborted,true);release(response());await Promise.resolve();
});
test('HTTP errors, redirects, byte bounds, invalid UTF8 and malformed responses cannot disclose diagnostics',async()=>{
 const redirected=()=>{const r=response();Object.defineProperty(r,'redirected',{value:true});return r;};for(const make of [()=>new Response('SENSITIVE',{status:403}),redirected,()=>response(upstream(),{'content-type':'text/html'}),()=>response(upstream(),{'content-length':'262145'}),()=>response(upstream(),{'content-length':'invalid'}),()=>new Response('x'.repeat(262145),{headers:{'content-type':'application/json'}}),()=>new Response(new Uint8Array([0xff]),{headers:{'content-type':'application/json'}}),()=>new Response('{SENSITIVE',{headers:{'content-type':'application/json'}})]){const f=fixture(make);await assert.rejects(f.read(request()),status(502));}const busy=fixture(()=>new Response('SENSITIVE',{status:429}));await assert.rejects(busy.read(request()),status(429));
});
