// SPDX-License-Identifier: Apache-2.0
import test from 'node:test';
import assert from 'node:assert/strict';
import {EventEmitter} from 'node:events';
import {WalletRepository} from '../web/wallet-repository.mjs';
import {CHAIN, balanceOf, transferData} from '../web/domain.mjs';

const OWNER = `0x${'1'.repeat(40)}`;
const RECIPIENT = `0x${'2'.repeat(40)}`;
const CONTRACT = `0x${'3'.repeat(40)}`;
const OTHER = `0x${'4'.repeat(40)}`;
const HASH = `0x${'a'.repeat(64)}`;
const word = n => `0x${BigInt(n).toString(16).padStart(64, '0')}`;
const hex = n => `0x${BigInt(n).toString(16)}`;
function deferred() { let resolve, reject; const promise = new Promise((a,b) => {resolve=a;reject=b;}); return {promise,resolve,reject}; }
class FakeProvider extends EventEmitter {
  calls=[]; handlers=new Map(); chain=CHAIN.id; accounts=[OWNER]; precision=18; units=100n*10n**18n; eth=10n**18n; gas=70000n; gasPrice=2n; nonce=0n; code='0x6001600055';
  async request({method,params=[]}) {
    this.calls.push({method,params:structuredClone(params)});
    if(this.handlers.has(method)) return this.handlers.get(method)(params);
    switch(method) {
      case 'eth_requestAccounts': case 'eth_accounts': return [...this.accounts];
      case 'eth_chainId': return this.chain;
      case 'eth_getBalance': return hex(this.eth);
      case 'eth_getCode': return this.code;
      case 'eth_call': if(params[0].data==='0x313ce567') return word(this.precision); if(params[0].data===balanceOf(OWNER))return word(this.units); if(params[0].data.startsWith('0xa9059cbb'))return word(1);throw new Error('Unexpected calldata');
      case 'eth_getTransactionCount':return hex(this.nonce);
      case 'eth_blockNumber':return '0x64';
      case 'eth_estimateGas': return hex(this.gas);
      case 'eth_gasPrice': return hex(this.gasPrice);
      case 'eth_sendTransaction': return HASH;
      default: throw new Error(`Unexpected fake request ${method}`);
    }
  }
  count(method) {return this.calls.filter(c=>c.method===method).length;}
}
function memoryJournal(initial=null) {
  let value=structuredClone(initial),locked=false; const writes=[];
  return {load:()=>structuredClone(value), save(record){value=structuredClone(record);writes.push(structuredClone(record?.schema==='yldx.wallet.history.v2'?record.records.at(-1):record));}, async exclusive(operation){if(locked)throw new Error('Another wallet tab is processing a transfer.');locked=true;try{return await operation();}finally{locked=false;}}, get value(){return structuredClone(value?.schema==='yldx.wallet.history.v2'?value.records.at(-1):value);},get raw(){return structuredClone(value);}, writes};
}
async function setup(journal=null) {
  const provider=new FakeProvider();const repo=new WalletRepository(provider,()=>{},journal);
  await repo.connect();await repo.addToken({contract:CONTRACT,label:'Test LP'});
  return {provider,repo};
}
async function prepared(journal=null) {const result=await setup(journal);await result.repo.prepare({contract:CONTRACT,recipient:RECIPIENT,amount:'1'});return result;}

test('construction performs no provider calls and disposal removes every listener', async () => {
  const provider=new FakeProvider();const repo=new WalletRepository(provider);
  assert.equal(provider.calls.length,0);
  for(const name of ['accountsChanged','chainChanged','disconnect'])assert.equal(provider.listenerCount(name),1);
  repo.dispose();
  for(const name of ['accountsChanged','chainChanged','disconnect'])assert.equal(provider.listenerCount(name),0);
  await assert.rejects(repo.connect());assert.equal(provider.calls.length,0);
  assert.throws(()=>new WalletRepository({request(){}}));
});

test('connect validates Sepolia after permission and tolerates the initial permission event', async () => {
  const provider=new FakeProvider();provider.handlers.set('eth_requestAccounts',()=>{provider.emit('accountsChanged',[OWNER]);return [OWNER];});
  const repo=new WalletRepository(provider);assert.equal(await repo.connect(),OWNER);
  assert.deepEqual(provider.calls.map(c=>c.method),['eth_requestAccounts','eth_chainId','eth_accounts']);
  const mainnet=new FakeProvider();mainnet.chain='0x1';const rejected=new WalletRepository(mainnet);
  await assert.rejects(rejected.connect(),/Sepolia|Mainnet/);assert.equal(rejected.account,null);assert.equal(mainnet.count('eth_sendTransaction'),0);
});

test('a permission result cannot silently change to a different account', async () => {
  const provider=new FakeProvider();provider.handlers.set('eth_requestAccounts',()=>[OWNER]);provider.accounts=[OTHER];
  const repo=new WalletRepository(provider);await assert.rejects(repo.connect(),/Account changed/);assert.equal(repo.account,null);
});

test('balance reads use exact BigInt and reject context changes while the reply is pending', async () => {
  const {provider,repo}=await setup();provider.eth=900719925474099312345n;assert.equal(await repo.readBalance(),provider.eth);
  const gate=deferred(),entered=deferred();provider.handlers.set('eth_getBalance',()=>{entered.resolve();return gate.promise;});
  const read=repo.readBalance();await entered.promise;provider.emit('accountsChanged',[OTHER]);gate.resolve('0x1');
  await assert.rejects(read,/context changed/);assert.equal(repo.account,null);
});

test('token reads use explicit contract calls and return copied public metadata', async () => {
  const {provider,repo}=await setup();const token=repo.tokens[0];
  assert.deepEqual(token,{contract:CONTRACT,label:'Test LP',decimals:18,units:100n*10n**18n,chain:CHAIN.id});
  token.label='changed';assert.equal(repo.tokens[0].label,'Test LP');
  const calls=provider.calls.filter(c=>c.method==='eth_call');
  assert.deepEqual(calls[0].params,[{to:CONTRACT,data:'0x313ce567'},'latest']);
  assert.deepEqual(calls[1].params,[{to:CONTRACT,data:balanceOf(OWNER)},'latest']);
  assert.equal(provider.count('eth_sendTransaction'),0);
});

test('unsupported contracts, precision and malformed ABI words never enter the token registry', async t => {
  for(const [name,change] of [
    ['empty code',p=>{p.code='0x';}],['EOA code',p=>{p.code='0x0';}],['oversized code',p=>{p.code='0x'+'aa'.repeat(50001);}],
    ['precision 37',p=>{p.precision=37;}],['malformed word',p=>p.handlers.set('eth_call',()=> '0x12')],
  ]) await t.test(name,async()=>{const p=new FakeProvider();change(p);const r=new WalletRepository(p);await r.connect();await assert.rejects(r.addToken({contract:CONTRACT,label:'LP'}));assert.deepEqual(r.tokens,[]);});
});

test('prepare produces exact ERC20 calldata, fee and immutable zero-ETH-value transaction without sending', async () => {
  const {provider,repo}=await prepared();const p=repo.pending;
  assert.equal(p.status,'review');assert.equal(p.units,10n**18n);assert.equal(p.estimatedFee,140000n);
  assert.deepEqual(p.tx,{from:OWNER,to:CONTRACT,value:'0x0',data:transferData(RECIPIENT,10n**18n),chainId:CHAIN.id});
  assert.equal(Object.isFrozen(p.tx),true);assert.equal(provider.count('eth_sendTransaction'),0);
  await assert.rejects(repo.prepare({contract:CONTRACT,recipient:RECIPIENT,amount:'1'}));
  repo.cancel();assert.equal(repo.pending,null);
});

test('prepare rejects insufficient token/ETH balances, unsupported gas and zero fee', async t => {
  for(const [name,change,pattern] of [
    ['token',p=>{p.units=1n;},/token balance/],['ETH',p=>{p.eth=1n;},/test ETH/],
    ['low gas',p=>{p.gas=20999n;},/gas estimate/],['high gas',p=>{p.gas=3000001n;},/gas estimate/],['zero fee',p=>{p.gasPrice=0n;},/fee estimate/],
    ['precision',p=>{p.precision=6;},/precision changed/],
  ])await t.test(name,async()=>{const {provider,repo}=await setup();change(provider);await assert.rejects(repo.prepare({contract:CONTRACT,recipient:RECIPIENT,amount:'1'}),pattern);assert.equal(repo.pending,null);assert.equal(provider.count('eth_sendTransaction'),0);});
});

test('before-send chain, account, fee, token precision and balance changes require new review', async t => {
  for(const [name,change] of [
    ['mainnet',p=>{p.chain='0x1';}],['account',p=>{p.accounts=[OTHER];}],['fee',p=>{p.gasPrice++;}],['gas',p=>{p.gas++;}],
    ['token precision',p=>{p.precision=6;}],['token balance',p=>{p.units=0n;}],['ETH balance',p=>{p.eth=0n;}],
  ])await t.test(name,async()=>{const {provider,repo}=await prepared();change(provider);await assert.rejects(repo.send());assert.equal(provider.count('eth_sendTransaction'),0);});
});

test('expired or clock-rollback reviews never reach the send method', async t => {
  t.mock.timers.enable({apis:['Date'],now:100000});
  for(const now of [160001,99999]) {t.mock.timers.setTime(100000);const {provider,repo}=await prepared();t.mock.timers.setTime(now);await assert.rejects(repo.send(),/expired/);assert.equal(provider.count('eth_sendTransaction'),0);assert.equal(repo.pending,null);}
});

test('expiry or cancellation during final revalidation never reaches provider submission', async t => {
  t.mock.timers.enable({apis:['Date'],now:100000});
  for(const action of ['expiry','cancel','context change','dispose'])await t.test(action,async()=>{
    t.mock.timers.setTime(100000);const {provider,repo}=await prepared();const gate=deferred(),entered=deferred();
    provider.handlers.set('eth_gasPrice',()=>{entered.resolve();return gate.promise;});const sending=repo.send();await entered.promise;
    if(action==='expiry')t.mock.timers.setTime(160001);
    if(action==='cancel')repo.cancel();
    if(action==='context change')provider.emit('chainChanged','0x1');
    if(action==='dispose')repo.dispose();
    gate.resolve('0x2');await assert.rejects(sending);assert.equal(provider.count('eth_sendTransaction'),0);assert.equal(repo.pending,null);
  });
});

test('a queued context change at the physical submission boundary cannot send on a stale review',async()=>{
  const provider=new FakeProvider();const repo=new WalletRepository(provider,kind=>{
    if(kind==='submission')queueMicrotask(()=>provider.emit('chainChanged','0x1'));
  });
  await repo.connect();await repo.addToken({contract:CONTRACT,label:'LP'});await repo.prepare({contract:CONTRACT,recipient:RECIPIENT,amount:'1'});
  await assert.rejects(repo.send());assert.equal(provider.count('eth_sendTransaction'),0);assert.notEqual(repo.pending?.status,'review');
});

test('invalid persisted records fail closed without contacting a provider', () => {
  const valid={status:'unknown',chain:CHAIN.id,owner:OWNER,contract:CONTRACT,recipient:RECIPIENT,label:'LP',decimals:18,amount:'1',hash:null};
  for(const change of [{status:'review'},{chain:'0x1'},{owner:'alice.eth'},{amount:'0'},{amount:'1e3'},{decimals:37},{hash:'0x123'},{label:'<script>'}]){
    const provider=new FakeProvider();assert.throws(()=>new WalletRepository(provider,()=>{},memoryJournal({...valid,...change})));assert.equal(provider.calls.length,0);assert.equal(provider.listenerCount('accountsChanged'),0);
  }
});

test('a successful submission is single use and the persisted record contains only public metadata', async () => {
  const journal=memoryJournal();const {provider,repo}=await prepared(journal);const p=await repo.send();
  assert.equal(p.status,'submitted');assert.equal(p.hash,HASH);assert.equal(provider.count('eth_sendTransaction'),1);
  assert.deepEqual(Object.keys(journal.value).sort(),['id','createdAt','legacy','status','chain','owner','contract','recipient','label','decimals','amount','hash','nonce','gas','gasPrice','preparedBlock','blockNumber','blockHash','feeWei'].sort());
  assert.doesNotThrow(()=>JSON.stringify(journal.value));assert.equal(journal.writes[0].status,'awaiting-wallet');
  assert.deepEqual(provider.calls.find(c=>c.method==='eth_sendTransaction').params,[{from:OWNER,to:CONTRACT,value:'0x0',data:transferData(RECIPIENT,10n**18n),chainId:CHAIN.id,gas:hex(70000n),gasPrice:'0x2',nonce:'0x0'}]);
  repo.cancel();await assert.rejects(repo.send());await assert.rejects(repo.connect());await assert.rejects(repo.addToken({contract:OTHER,label:'Other'}));
  assert.equal(repo.pending.hash,HASH);assert.equal(provider.count('eth_sendTransaction'),1);
});

test('generic failure and invalid hash remain unknown across cancel, reconnect, token import and restart', async t => {
  for(const [name,reply] of [['lost reply',()=>{throw new Error('private unsafe provider message');}],['invalid hash',()=> '0x123']])await t.test(name,async()=>{
    const journal=memoryJournal();const {provider,repo}=await prepared(journal);provider.handlers.set('eth_sendTransaction',reply);
    await assert.rejects(repo.send(),/unknown/);assert.equal(repo.pending.status,'unknown');repo.cancel();
    await assert.rejects(repo.connect());await assert.rejects(repo.addToken({contract:CONTRACT,label:'Again'}));await assert.rejects(repo.send());assert.equal(provider.count('eth_sendTransaction'),1);
    const freshProvider=new FakeProvider();const restored=new WalletRepository(freshProvider,()=>{},journal);
    assert.equal(restored.pending.status,'unknown');assert.equal(restored.pending.restored,true);await assert.rejects(restored.connect());await assert.rejects(restored.send());assert.equal(freshProvider.calls.length,0);
  });
});

test('every provider context event preserves an entered send and its late hash', async t => {
  for(const event of ['accountsChanged','chainChanged','disconnect'])await t.test(event,async()=>{
    const journal=memoryJournal();const {provider,repo}=await prepared(journal);const gate=deferred(),entered=deferred();
    provider.handlers.set('eth_sendTransaction',()=>{entered.resolve();return gate.promise;});const sending=repo.send();await entered.promise;
    assert.equal(repo.pending.status,'awaiting-wallet');assert.equal(journal.value.status,'awaiting-wallet');provider.emit(event,event==='chainChanged'?'0x1':[OTHER]);
    assert.equal(repo.pending.status,'awaiting-wallet');assert.equal(repo.account,null);assert.deepEqual(repo.tokens,[]);
    await assert.rejects(repo.connect());await assert.rejects(repo.addToken({contract:CONTRACT,label:'Again'}));
    gate.resolve(HASH);await sending;assert.equal(repo.pending.status,'submitted');assert.equal(repo.pending.hash,HASH);assert.equal(provider.count('eth_sendTransaction'),1);
  });
});

test('durable awaiting-wallet restores as unknown and cannot be released by disposal or cancellation', async () => {
  const journal=memoryJournal();const {provider,repo}=await prepared(journal);const gate=deferred(),entered=deferred();
  provider.handlers.set('eth_sendTransaction',()=>{entered.resolve();return gate.promise;});const sending=repo.send();await entered.promise;repo.dispose();
  const nextProvider=new FakeProvider();const next=new WalletRepository(nextProvider,()=>{},journal);
  assert.equal(next.pending.status,'unknown');next.cancel();await assert.rejects(next.connect());assert.equal(nextProvider.calls.length,0);
  gate.resolve(HASH);await sending;assert.equal(repo.pending.hash,HASH);
});

test('a repository constructed before another session submits must freshly respect the durable unresolved record',async()=>{
  const journal=memoryJournal();const first=await prepared(journal);const secondProvider=new FakeProvider();const second=new WalletRepository(secondProvider,()=>{},journal);
  first.provider.handlers.set('eth_sendTransaction',()=>{throw new Error('reply lost');});await assert.rejects(first.repo.send(),/unknown/);const reserved=journal.value;
  await assert.rejects(second.connect());assert.equal(secondProvider.calls.length,0);assert.deepEqual(journal.value,reserved);
});

test('an already prepared second session cannot overwrite a newer durable unknown reservation',async()=>{
  const journal=memoryJournal();const first=await prepared(journal);const second=await prepared(journal);
  first.provider.handlers.set('eth_sendTransaction',()=>{throw new Error('reply lost');});await assert.rejects(first.repo.send(),/unknown/);const reserved=journal.value;
  await assert.rejects(second.repo.send());assert.equal(second.provider.count('eth_sendTransaction'),0);assert.deepEqual(journal.value,reserved);
});

test('two concurrent reviewed sessions share a submission lock and physically enter only one provider',async()=>{
  const journal=memoryJournal();const first=await prepared(journal);const second=await prepared(journal);const gate=deferred(),entered=deferred();
  first.provider.handlers.set('eth_sendTransaction',()=>{entered.resolve();return gate.promise;});
  const resultsPromise=Promise.allSettled([first.repo.send(),second.repo.send()]);await entered.promise;
  try{assert.equal(first.provider.count('eth_sendTransaction'),1);assert.equal(second.provider.count('eth_sendTransaction'),0);assert.equal(journal.value.status,'awaiting-wallet');}
  finally{gate.resolve(HASH);}
  const results=await resultsPromise;assert.deepEqual(results.map(r=>r.status),['fulfilled','rejected']);assert.equal(journal.value.status,'submitted');assert.equal(journal.value.hash,HASH);
});

test('a journal without cross-tab exclusion cannot dispatch a transfer',async()=>{
  const journal=memoryJournal();delete journal.exclusive;const {provider,repo}=await prepared(journal);await assert.rejects(repo.send(),/locking is unavailable/);assert.equal(provider.count('eth_sendTransaction'),0);assert.equal(journal.value,null);
});

test('pre-dispatch storage failure prevents sending and post-dispatch storage failure preserves the reservation', async () => {
  const journal=memoryJournal();const {provider,repo}=await prepared(journal);let fail=true;const original=journal.save;
  journal.save=record=>{if(fail)throw new Error('disk unavailable');original(record);};
  await assert.rejects(repo.send(),/journal/);assert.equal(provider.count('eth_sendTransaction'),0);assert.equal(repo.pending.status,'review');
  fail=false;provider.handlers.set('eth_sendTransaction',()=>{fail=true;throw new Error('reply lost');});
  await assert.rejects(repo.send(),/unknown/);assert.equal(repo.pending.status,'unknown');assert.equal(journal.value.status,'awaiting-wallet');
  const reopened=new WalletRepository(new FakeProvider(),()=>{},journal);assert.equal(reopened.pending.status,'unknown');
});

test('only an explicit wallet rejection may be locally cancelled before a new manual review', async () => {
  const journal=memoryJournal();const {provider,repo}=await prepared(journal);provider.handlers.set('eth_sendTransaction',()=>{throw Object.assign(new Error('denied'),{code:4001});});
  await assert.rejects(repo.send(),/Rejected/);assert.equal(repo.pending.status,'rejected');repo.cancel();assert.equal(repo.pending,null);assert.equal(journal.value.status,'rejected');
  provider.handlers.delete('eth_sendTransaction');await repo.prepare({contract:CONTRACT,recipient:RECIPIENT,amount:'1'});await repo.send();assert.equal(provider.count('eth_sendTransaction'),2);
});

test('logical provider timeout retains an unknown reservation and never automatically retries a live physical send', async t => {
  t.mock.timers.enable({apis:['setTimeout']});
  const {provider,repo}=await prepared();const gate=deferred(),entered=deferred();provider.handlers.set('eth_sendTransaction',()=>{entered.resolve();return gate.promise;});
  const sending=repo.send();await entered.promise;const rejection=assert.rejects(sending,/unknown/);t.mock.timers.tick(20001);await rejection;
  assert.equal(repo.pending.status,'unknown');await assert.rejects(repo.send());await assert.rejects(repo.connect());assert.equal(provider.count('eth_sendTransaction'),1);
  gate.resolve(HASH);await Promise.resolve();await Promise.resolve();assert.equal(provider.count('eth_sendTransaction'),1);assert.equal(repo.pending.status,'unknown');
});

test('a timed-out physical read keeps provider capacity across repository replacement until its actual reply', async t => {
  t.mock.timers.enable({apis:['setTimeout']});
  const {provider,repo}=await setup();const gate=deferred(),entered=deferred();provider.handlers.set('eth_getBalance',()=>{entered.resolve();return gate.promise;});
  const reading=repo.readBalance();await entered.promise;const rejection=assert.rejects(reading);t.mock.timers.tick(20001);await rejection;
  const count=provider.calls.length;repo.dispose();const next=new WalletRepository(provider);
  await assert.rejects(next.connect(),/still pending/);assert.equal(provider.calls.length,count);
  gate.resolve('0x1');await gate.promise;await Promise.resolve();await Promise.resolve();
  assert.equal(await next.connect(),OWNER);assert.equal(provider.count('eth_sendTransaction'),0);
});
