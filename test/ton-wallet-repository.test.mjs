// SPDX-License-Identifier: Apache-2.0
// Synthetic public account fixtures only. NEVER FUND; no signing/network calls.
import test from 'node:test';
import assert from 'node:assert/strict';
import {parseTonAccount,parseMainnetTonAccount} from '../web/ton-domain.mjs';
import {TON_MAIN_JOURNAL,TON_TEST_JOURNAL,loadTonHistory,emptyTonHistory} from '../web/ton-journal.mjs';
import {TonWalletRepository,MainnetTonWalletRepository} from '../web/ton-wallet-repository.mjs';
const OWNER='0:'+'1'.repeat(64),OTHER='0:'+'2'.repeat(64),THIRD='0:'+'3'.repeat(64),NOW=1800000000000;
const ACCOUNT={chain:'-3',address:OWNER},RECIPIENT=parseTonAccount({chain:'-3',address:OTHER}).friendly;
const BOC=Buffer.from([0xb5,0xee,0x9c,0x72,0,1,2]).toString('base64');
class Rejected extends Error{}
function deferred(){let resolve,reject;const promise=new Promise((yes,no)=>{resolve=yes;reject=no;});return {promise,resolve,reject};}
function journal(initial=null){
  let value=structuredClone(initial),locked=false;
  return {load:()=>structuredClone(value),save(next){value=structuredClone(next);},async exclusive(operation){if(locked)throw new Error('Another tab');locked=true;try{return await operation();}finally{locked=false;}},get raw(){return structuredClone(value);}};
}
class Port{
  account=null;listeners=new Set();calls=[];handlers=new Map();units=10000000000n;observedAt=NOW;messageHash='a'.repeat(64);
  subscribe(fn){this.listeners.add(fn);return ()=>this.listeners.delete(fn);}
  emit(){for(const fn of this.listeners)fn(this.account);}
  async run(method,argument){this.calls.push({method,argument:structuredClone(argument)});if(this.handlers.has(method))return this.handlers.get(method)(argument);
    if(method==='connect'){this.account={...ACCOUNT};this.emit();return this.account;}
    if(method==='disconnect'){this.account=null;this.emit();return;}
    if(method==='readBalance')return {units:this.units,observedAt:this.observedAt};
    if(method==='sendTransaction')return {boc:BOC};
    if(method==='messageIdentity')return this.messageHash;
    if(method==='reconcile')return {status:'UNCONFIRMED',reason:'NO_OBSERVATION'};
    throw new Error('Unexpected fixture method');
  }
  connect(key){return this.run('connect',key);}
  disconnect(){return this.run('disconnect');}
  readBalance(raw){return this.run('readBalance',raw);}
  sendTransaction(request){return this.run('sendTransaction',request);}
  messageIdentity(boc,request){return this.run('messageIdentity',{boc,request});}
  reconcile(record){return this.run('reconcile',record);}
  isUserRejected(error){return error instanceof Rejected;}
  count(method){return this.calls.filter(call=>call.method===method).length;}
}
async function setup({store=journal(),port=new Port(),now=()=>NOW}={}){
  const events=[],repo=new TonWalletRepository(port,event=>events.push(event),store,{now});await repo.connect('fixture-wallet');
  return {repo,port,store,events};
}
async function prepared(options){const fixture=await setup(options);await fixture.repo.prepare({recipient:RECIPIENT,amount:'1'});return fixture;}
function receipt(record){return {status:'OBSERVED_TESTNET_RECEIPT',recordId:record.id,intent:record.intent,network:record.network,owner:record.owner,recipient:record.recipient,amount:record.amount,messageHash:record.messageHash,transactionHash:'b'.repeat(64),recipientTransactionHash:'c'.repeat(64),messageCellHash:'d'.repeat(64),fetchedAt:new Date(NOW).toISOString(),provider:'tonapi-testnet',verification:'RAW_TRANSACTION_LINKED_NATIVE_RECEIPT_V1'};}

test('construction has no startup wallet/account/read calls, and disposal removes subscription idempotently',()=>{
  const port=new Port(),repo=new TonWalletRepository(port,()=>{},journal());
  assert.deepEqual(port.calls,[]);assert.equal(port.listeners.size,1);assert.equal(repo.account,null);assert.equal(repo.pending,null);
  repo.dispose();repo.dispose();assert.equal(port.listeners.size,0);assert.equal(repo.disposed,true);assert.equal(repo.account,null);
});

test('explicit connection tolerates approval events but rechecks actual exact testnet account',async()=>{
  const {repo,port}=await setup();assert.equal(repo.account.address,OWNER);assert.equal(repo.account.chain,'-3');assert.equal(port.count('readBalance'),0);
  await repo.disconnect();assert.equal(repo.account,null);assert.equal(port.count('disconnect'),1);
  port.handlers.set('connect',()=>{port.account={chain:'-3',address:THIRD};port.emit();return ACCOUNT;});
  await assert.rejects(repo.connect('fixture-wallet'),/account changed/);assert.equal(repo.account,null);
  port.handlers.set('connect',()=>{port.account={chain:'-239',address:OWNER};return port.account;});await assert.rejects(repo.connect('fixture-wallet'),/testnet/);
});

test('a late permission approval cannot restore a session explicitly disconnected or cancelled locally',async()=>{
  for(const action of ['disconnect','cancel']){
    const port=new Port(),repo=new TonWalletRepository(port,()=>{},journal(),{now:()=>NOW}),gate=deferred(),entered=deferred();
    port.handlers.set('connect',async()=>{entered.resolve();await gate.promise;port.account={...ACCOUNT};port.emit();return port.account;});
    const connecting=repo.connect('fixture-wallet');await entered.promise;
    if(action==='disconnect')await assert.rejects(repo.disconnect(),/Disconnected locally/);else repo.cancel();
    gate.resolve();await assert.rejects(connecting,/cancelled locally/);assert.equal(repo.account,null);assert.equal(repo.review,null);assert.equal(port.count('disconnect'),0);
    port.handlers.delete('connect');await repo.connect('fixture-wallet');assert.equal(repo.account.address,OWNER);
  }
});

test('manual balance uses exact public observation and discards late account-changed replies',async()=>{
  const {repo,port}=await setup();const balance=await repo.readBalance();assert.deepEqual(balance,{units:10000000000n,observedAt:NOW});assert.equal(Object.isFrozen(balance),true);
  const gate=deferred(),entered=deferred();port.handlers.set('readBalance',()=>{entered.resolve();return gate.promise;});
  const pending=repo.readBalance();await entered.promise;port.account={chain:'-3',address:OTHER};port.emit();gate.resolve({units:99n,observedAt:NOW});
  await assert.rejects(pending,/context changed/);assert.equal(repo.account,null);assert.equal(repo.balance,null);
});

test('malformed/stale balances and missing positive fee headroom cannot create a review or submit',async()=>{
  for(const result of [{units:1,observedAt:NOW},{units:-1n,observedAt:NOW},{units:1n,observedAt:NOW-60001},{units:1n,observedAt:NOW+5001},{units:1n,observedAt:'now'},{units:1n,observedAt:NOW,unexpected:'x'}]){
    const {repo,port}=await setup();port.handlers.set('readBalance',()=>result);await assert.rejects(repo.prepare({recipient:RECIPIENT,amount:'0.000000001'}));assert.equal(repo.review,null);assert.equal(port.count('sendTransaction'),0);
  }
  for(const units of [0n,999999999n,1000000000n]){const {repo,port}=await setup();port.units=units;await assert.rejects(repo.prepare({recipient:RECIPIENT,amount:'1'}),/positive TON balance/);assert.equal(repo.review,null);assert.equal(port.count('sendTransaction'),0);}
});

test('prepare is an exact immutable review; cancellation/context change never removes durable reservations',async()=>{
  const {repo,port,store}=await prepared();assert.equal(repo.review.request.messages[0].amount,'1000000000');assert.equal(port.count('sendTransaction'),0);assert.equal(store.raw,null);
  assert.equal(Object.isFrozen(repo.review.request),true);repo.cancelReview();assert.equal(repo.review,null);assert.equal(repo.account.address,OWNER);
  await repo.prepare({recipient:RECIPIENT,amount:'1'});port.emit();assert.equal(repo.review,null);assert.equal(repo.account,null);
  await repo.connect('fixture-wallet');const gate=deferred(),entered=deferred();port.handlers.set('readBalance',()=>{entered.resolve();return gate.promise;});
  const preparing=repo.prepare({recipient:RECIPIENT,amount:'1'});await entered.promise;repo.cancelReview();gate.resolve({units:10000000000n,observedAt:NOW});await assert.rejects(preparing,/context changed/);assert.equal(repo.review,null);
});

test('send persists a reservation before physical dispatch and BOC only becomes submitted-unverified',async()=>{
  const {repo,port,store,events}=await prepared();
  port.handlers.set('sendTransaction',request=>{
    assert.equal(store.raw.records[0].status,'awaiting-wallet');assert.equal(repo.review,null);
    assert.deepEqual(Object.keys(request),['network','from','validUntil','messages']);assert.deepEqual(Object.keys(request.messages[0]),['address','amount']);return {boc:BOC};
  });
  const result=await repo.send();assert.equal(result.status,'submitted-unverified');assert.equal(repo.pending.status,'submitted-unverified');assert.equal(result.responseBytes,7);
  assert.equal(port.count('sendTransaction'),1);assert.equal(JSON.stringify(store.raw).includes(BOC),false);assert.equal(JSON.stringify(result).includes('boc'),false);assert.equal('hash' in result,false);
  assert.equal(events.at(-1),'idle');assert.equal(repo.busy,false);await assert.rejects(repo.send(),/unresolved/);await assert.rejects(repo.prepare({recipient:RECIPIENT,amount:'1'}),/unresolved/);assert.equal(port.count('sendTransaction'),1);
  const reopened=new TonWalletRepository(new Port(),()=>{},store,{now:()=>NOW});assert.equal(reopened.pending.status,'submitted-unverified');assert.equal(reopened.history.length,1);
});

test('generic failure, missing or malformed BOC stay unknown across cancel/reconnect/disconnect/restart',async()=>{
  for(const handler of [()=>{throw new Error('lost reply');},()=>({}),()=>({boc:'not a boc'}),()=>{throw {code:300};}]){
    const {repo,port,store}=await prepared();port.handlers.set('sendTransaction',handler);await assert.rejects(repo.send(),/unknown or unverified/);assert.equal(repo.pending.status,'unknown');assert.equal(store.raw.records[0].status,'unknown');
    repo.cancel();await repo.disconnect();await repo.connect('fixture-wallet');await repo.readBalance();await assert.rejects(repo.prepare({recipient:RECIPIENT,amount:'1'}),/unresolved/);assert.equal(port.count('sendTransaction'),1);
    const reopened=new TonWalletRepository(new Port(),()=>{},store,{now:()=>NOW});assert.equal(reopened.pending.status,'unknown');assert.equal(reopened.account,null);
  }
});

test('only exact SDK rejection is terminal, and no retry is automatic',async()=>{
  const {repo,port,store}=await prepared();port.handlers.set('sendTransaction',()=>{throw new Rejected();});await assert.rejects(repo.send(),/Rejected explicitly/);
  assert.equal(repo.pending,null);assert.equal(store.raw.records[0].status,'rejected');assert.equal(port.count('sendTransaction'),1);
  await repo.prepare({recipient:RECIPIENT,amount:'1'});assert.equal(port.count('sendTransaction'),1);assert.notEqual(repo.review,null);
});

test('stale balance, expiry and cancellation immediately before physical entry never dispatch',async()=>{
  for(const change of ['balance','expiry','cancel-on-submission']){
    let now=NOW;const port=new Port(),store=journal();let repo;
    repo=new TonWalletRepository(port,event=>{if(event==='submission'&&change==='cancel-on-submission')repo.cancelReview();},store,{now:()=>now});await repo.connect('fixture-wallet');await repo.prepare({recipient:RECIPIENT,amount:'1'});
    if(change==='balance')port.units=1000000000n;
    if(change==='expiry')now=NOW+60000;
    await assert.rejects(repo.send());assert.equal(port.count('sendTransaction'),0);
    if(change==='cancel-on-submission')assert.equal(repo.pending.status,'unknown');
  }
});

test('pre-dispatch storage failure prevents entry; post-dispatch save failure retains an unknown reservation',async()=>{
  for(const stage of ['before','after']){
    const {repo,port,store}=await prepared();const save=store.save;store.save=next=>{if(stage==='before'||next.records.some(r=>r.status==='submitted-unverified'))throw new Error('storage failed');save(next);};
    await assert.rejects(repo.send());assert.equal(port.count('sendTransaction'),stage==='before'?0:1);
    if(stage==='after'){assert.equal(repo.pending.status,'unknown');assert.equal(store.raw.records[0].status,'unknown');}
  }
  const {repo,port,store}=await prepared();store.save=()=>{};await assert.rejects(repo.send(),/persist exactly/);assert.equal(port.count('sendTransaction'),0);
});

test('an interrupted durable awaiting-wallet reservation restores unknown without startup port calls',async()=>{
  const {repo,port,store}=await prepared(),gate=deferred(),entered=deferred();port.handlers.set('sendTransaction',()=>{entered.resolve();return gate.promise;});
  const sending=repo.send();await entered.promise;assert.equal(store.raw.records[0].status,'awaiting-wallet');
  const freshPort=new Port(),reopened=new TonWalletRepository(freshPort,()=>{},store,{now:()=>NOW});assert.equal(reopened.pending.status,'unknown');assert.deepEqual(freshPort.calls,[]);
  await reopened.connect('fixture-wallet');await assert.rejects(reopened.prepare({recipient:RECIPIENT,amount:'1'}),/unresolved/);
  gate.resolve({boc:BOC});await sending;assert.equal(port.count('sendTransaction'),1);
});

test('two sessions freshly respect the shared durable fence and only one physically submits',async()=>{
  const shared=journal(),first=await prepared({store:shared}),second=await prepared({store:shared}),gate=deferred(),entered=deferred();
  first.port.handlers.set('sendTransaction',()=>{entered.resolve();return gate.promise;});const sending=first.repo.send();await entered.promise;
  await assert.rejects(second.repo.send(),/Another tab/);assert.equal(second.port.count('sendTransaction'),0);
  gate.resolve({boc:BOC});await sending;await assert.rejects(second.repo.send(),/unresolved/);assert.equal(second.port.count('sendTransaction'),0);assert.equal(shared.raw.records.length,1);
});

test('missing cross-tab lock never enters send and invalid persisted state fails before subscription',async()=>{
  const store=journal();store.exclusive=undefined;const {repo,port}=await prepared({store});await assert.rejects(repo.send(),/locking/);assert.equal(port.count('sendTransaction'),0);
  const freshPort=new Port();assert.throws(()=>new TonWalletRepository(freshPort,()=>{},journal({schema:'wrong',records:[]})),/history/);assert.equal(freshPort.listeners.size,0);assert.deepEqual(freshPort.calls,[]);
});

test('logical timeout keeps the physical provider occupied and an unknown reservation after late BOC',async t=>{
  t.mock.timers.enable({apis:['setTimeout']});const {repo,port,store}=await prepared(),gate=deferred(),entered=deferred();port.handlers.set('sendTransaction',()=>{entered.resolve();return gate.promise;});
  const sending=repo.send();await entered.promise;const rejected=assert.rejects(sending,/unknown or unverified/);t.mock.timers.tick(20001);await rejected;assert.equal(repo.pending.status,'unknown');assert.equal(port.count('sendTransaction'),1);
  await assert.rejects(repo.connect('fixture-wallet'),/still open/);assert.equal(port.count('connect'),1);
  const replacement=new TonWalletRepository(port,()=>{},store,{now:()=>NOW});await assert.rejects(replacement.connect('fixture-wallet'),/still open/);assert.equal(port.count('connect'),1);
  gate.resolve({boc:BOC});await Promise.resolve();await Promise.resolve();await Promise.resolve();assert.equal(store.raw.records[0].status,'unknown');assert.equal(port.count('sendTransaction'),1);
  await replacement.connect('fixture-wallet');await assert.rejects(replacement.prepare({recipient:RECIPIENT,amount:'1'}),/unresolved/);assert.equal(port.count('sendTransaction'),1);
});

test('disconnect/dispose can invalidate local authority while a physical send remains reserved',async()=>{
  for(const action of ['disconnect','dispose']){
    const {repo,port,store}=await prepared(),gate=deferred(),entered=deferred();port.handlers.set('sendTransaction',()=>{entered.resolve();return gate.promise;});const sending=repo.send();await entered.promise;
    if(action==='disconnect')await assert.rejects(repo.disconnect(),/Disconnected locally/);else repo.dispose();
    assert.equal(repo.account,null);assert.equal(repo.review,null);assert.notEqual(repo.pending,null);assert.equal(port.count('disconnect'),0);
    gate.resolve({boc:BOC});if(action==='dispose')await assert.rejects(sending,/unknown or unverified/);else await sending;
    assert.equal(repo.account,null);assert.equal(store.raw.records[0].status,action==='dispose'?'unknown':'submitted-unverified');assert.equal(port.count('sendTransaction'),1);
  }
});

test('missing/malformed/failed message identity remains unknown even after a valid BOC response',async()=>{
  for(const identity of [null,undefined,'bad','0x'+'a'.repeat(64),'A'.repeat(64),()=>{throw new Rejected();}]){
    const {repo,port,store}=await prepared();port.handlers.set('messageIdentity',typeof identity==='function'?identity:()=>identity);
    await assert.rejects(repo.send(),/unknown or unverified/);assert.equal(repo.pending.status,'unknown');assert.equal(repo.pending.responseBytes,7);assert.equal(repo.pending.messageHash,null);
    assert.equal(store.raw.records[0].status,'unknown');await assert.rejects(repo.reconcile(),/no verified external-message identity/);assert.equal(port.count('reconcile'),0);assert.equal(port.count('sendTransaction'),1);
  }
});

test('exact verified receipt evidence is durably stored before a new independent manual send is allowed',async()=>{
  const {repo,port,store}=await prepared();const submitted=await repo.send();assert.equal(submitted.messageHash,'a'.repeat(64));
  port.handlers.set('reconcile',record=>receipt(record));
  const observed=await repo.reconcile(submitted.id);assert.equal(observed.status,'observed-testnet-receipt');assert.equal(observed.receipt.status,'OBSERVED_TESTNET_RECEIPT');assert.equal(repo.pending,null);
  assert.equal(store.raw.records[0].receipt.recordId,submitted.id);assert.equal(port.count('sendTransaction'),1);assert.equal(port.count('reconcile'),1);
  const reopened=new TonWalletRepository(new Port(),()=>{},store,{now:()=>NOW});assert.equal(reopened.pending,null);assert.equal(reopened.history[0].status,'observed-testnet-receipt');
  await repo.prepare({recipient:RECIPIENT,amount:'1'});assert.notEqual(repo.review,null);assert.equal(port.count('sendTransaction'),1);
});

test('status text, wrong intent/identity/source and unconfirmed observations cannot release a reservation',async()=>{
  const changes=[
    ()=>'OBSERVED_TESTNET_RECEIPT',()=>({status:'OBSERVED_TESTNET_RECEIPT'}),r=>({...receipt(r),recordId:'other'}),r=>({...receipt(r),intent:'other'}),
    r=>({...receipt(r),messageHash:'e'.repeat(64)}),r=>({...receipt(r),network:'-239'}),r=>({...receipt(r),owner:OTHER}),r=>({...receipt(r),recipient:OWNER}),r=>({...receipt(r),amount:'1'}),
    r=>({...receipt(r),provider:'other'}),r=>({...receipt(r),verification:'STATUS_ONLY'}),r=>({...receipt(r),transactionHash:'invalid'}),r=>({...receipt(r),extra:'field'}),
    ()=>({status:'UNCONFIRMED',reason:'unbounded error message'}),()=>({status:'UNCONFIRMED',reason:'NO_OBSERVATION',raw:'Forbidden'}),
  ];
  for(const change of changes){const {repo,port,store}=await prepared();await repo.send();const before=store.raw;port.handlers.set('reconcile',change);await assert.rejects(repo.reconcile());assert.deepEqual(store.raw,before);assert.notEqual(repo.pending,null);assert.equal(port.count('sendTransaction'),1);}
  const {repo,port}=await prepared();await repo.send();const unknown=await repo.reconcile();assert.equal(unknown.status,'unknown');assert.equal(unknown.messageHash,'a'.repeat(64));assert.notEqual(repo.pending,null);assert.equal(port.count('sendTransaction'),1);
});

test('a recycled old BOC/message identity cannot satisfy another intent even in the same second',async()=>{
  const {repo,port,store}=await prepared();await repo.send();port.handlers.set('reconcile',record=>receipt(record));const first=await repo.reconcile();
  await repo.prepare({recipient:RECIPIENT,amount:'1'});await assert.rejects(repo.send(),/unknown or unverified/);
  assert.equal(store.raw.records.length,2);assert.equal(store.raw.records[0].status,'observed-testnet-receipt');assert.equal(store.raw.records[1].status,'unknown');assert.equal(store.raw.records[1].messageHash,null);
  assert.equal(store.raw.records[0].intent,store.raw.records[1].intent);assert.notEqual(store.raw.records[0].id,store.raw.records[1].id);assert.equal(repo.pending.id,store.raw.records[1].id);
  await assert.rejects(repo.reconcile(),/no verified external-message identity/);assert.equal(port.count('reconcile'),1);assert.equal(port.count('sendTransaction'),2);assert.equal(first.messageHash,'a'.repeat(64));
});

test('reconciliation persistence failure and concurrent durable changes retain the reservation',async()=>{
  for(const failure of ['write','changed']){
    const {repo,port,store}=await prepared();await repo.send();const save=store.save;
    if(failure==='write'){store.save=value=>{if(value.records.some(record=>record.status==='observed-testnet-receipt'))throw new Error('disk failed');save(value);};port.handlers.set('reconcile',record=>receipt(record));}
    else port.handlers.set('reconcile',record=>{const changed=store.raw;changed.records[0].updatedAt++;save(changed);return receipt(record);});
    await assert.rejects(repo.reconcile());assert.notEqual(repo.pending,null);assert.equal(store.raw.records[0].status,'submitted-unverified');assert.equal(store.raw.records[0].receipt,null);assert.equal(port.count('sendTransaction'),1);
  }
});

test('a fresh unconfirmed check reactivates a historical barrier without deleting a newer submission',async()=>{
  const {repo,port,store}=await prepared();await repo.send();port.handlers.set('reconcile',record=>receipt(record));const first=await repo.reconcile();
  port.messageHash='e'.repeat(64);await repo.prepare({recipient:RECIPIENT,amount:'1'});const second=await repo.send();
  port.handlers.set('reconcile',()=>({status:'UNCONFIRMED',reason:'NO_OBSERVATION'}));await repo.reconcile(first.id);
  assert.equal(store.raw.records[0].status,'unknown');assert.notEqual(store.raw.records[0].receipt,null);assert.equal(store.raw.records[1].status,'submitted-unverified');
  assert.equal(loadTonHistory(store.raw).records.length,2);await assert.rejects(repo.prepare({recipient:RECIPIENT,amount:'1'}),/unresolved/);
  port.handlers.set('reconcile',record=>receipt(record));await repo.reconcile(second.id);assert.equal(repo.pending.id,first.id);await repo.reconcile(first.id);assert.equal(repo.pending,null);assert.equal(port.count('sendTransaction'),2);
});

test('disconnect/context invalidation during reconciliation prevents late journal promotion',async()=>{
  const {repo,port,store}=await prepared();await repo.send();const gate=deferred(),entered=deferred();port.handlers.set('reconcile',record=>{entered.resolve(record);return gate.promise;});
  const checking=repo.reconcile();const record=await entered.promise;await assert.rejects(repo.disconnect(),/Disconnected locally/);gate.resolve(receipt(record));await assert.rejects(checking,/context changed/);
  assert.equal(repo.account,null);assert.equal(store.raw.records[0].status,'submitted-unverified');assert.equal(store.raw.records[0].receipt,null);assert.notEqual(repo.pending,null);assert.equal(port.count('sendTransaction'),1);
});

test('native mainnet keeps uncertain requests reserved across reload, never replays or mixes testnet',async()=>{
  const store=journal(),account={chain:'-239',address:OWNER};
  const recipient=parseMainnetTonAccount({...account,address:OTHER}).friendly;
  const input={recipient,amount:'0.000000001'};
  const connect=async()=>{
    const port=new Port();
    port.handlers.set('connect',async()=>{port.account=account;port.emit();return account;});
    const repo=new MainnetTonWalletRepository(port,()=>{},store,{now:()=>NOW});
    await repo.connect('fixture');return {port,repo};
  };
  const {repo,port}=await connect();
  assert.notEqual(TON_MAIN_JOURNAL.TON_JOURNAL_KEY,TON_TEST_JOURNAL.TON_JOURNAL_KEY);
  await repo.prepare(input);
  assert.equal(port.count('sendTransaction'),0);
  port.handlers.set('sendTransaction',async request=>{
    assert.equal(store.load().records[0].status,'awaiting-wallet');
    assert.equal(request.network,'-239');
    assert.equal(request.messages[0].amount,'1');
    throw Error('ambiguous');
  });
  const result=await Promise.allSettled([repo.send(),repo.send()]);
  assert.deepEqual(result.map(x=>x.status),['rejected','rejected']);
  assert.equal(port.count('sendTransaction'),1);
  assert.equal(repo.pending.status,'unknown');repo.dispose();
  assert.throws(()=>loadTonHistory(store.load()));
  assert.throws(()=>TON_MAIN_JOURNAL.loadTonHistory(emptyTonHistory()));
  const again=await connect();
  await assert.rejects(again.repo.prepare(input),/unresolved/);
  assert.equal(again.port.count('sendTransaction'),0);again.repo.dispose();
});
