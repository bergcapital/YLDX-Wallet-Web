// SPDX-License-Identifier: Apache-2.0
// Public synthetic fixtures only. No network, signing key or real broadcast.
import test from 'node:test';
import assert from 'node:assert/strict';
import {EventEmitter} from 'node:events';
import {WalletRepository} from '../web/wallet-repository.mjs';
import {WalletController} from '../web/controller.mjs';
import {CHAIN,TRANSFER_TOPIC,balanceOf,transferData} from '../web/domain.mjs';
import {loadHistory,HISTORY_LIMIT} from '../web/journal.mjs';
const OWNER=`0x${'1'.repeat(40)}`,TO=`0x${'2'.repeat(40)}`,TOKEN=`0x${'3'.repeat(40)}`,OTHER=`0x${'4'.repeat(40)}`;
const HASH=`0x${'a'.repeat(64)}`,BLOCK=`0x${'b'.repeat(64)}`,FINAL=`0x${'c'.repeat(64)}`,NEWBLOCK=`0x${'d'.repeat(64)}`;
const word=n=>'0x'+BigInt(n).toString(16).padStart(64,'0'),hex=n=>'0x'+BigInt(n).toString(16),topic=a=>'0x'+a.slice(2).padStart(64,'0');
function deferred(){let resolve;const promise=new Promise(r=>{resolve=r;});return {promise,resolve};}
function journal(initial=null){let value=structuredClone(initial),locked=false;return {load:()=>structuredClone(value),save(v){value=structuredClone(v);},async exclusive(fn){if(locked)throw new Error('Another tab is processing a transfer');locked=true;try{return await fn();}finally{locked=false;}},get raw(){return structuredClone(value);}};}
class Provider extends EventEmitter{
  calls=[];handlers=new Map();nonce=7n;chain=CHAIN.id;accounts=[OWNER];simulation=word(1);finalNumber=106n;
  tx={hash:HASH,from:OWNER,to:TOKEN,chainId:CHAIN.id,value:'0x0',input:transferData(TO,10n**18n),nonce:'0x7',gas:'0x11170',gasPrice:'0x2',blockNumber:'0x69',blockHash:BLOCK,transactionIndex:'0x0'};
  receipt={transactionHash:HASH,from:OWNER,to:TOKEN,contractAddress:null,status:'0x1',blockNumber:'0x69',blockHash:BLOCK,transactionIndex:'0x0',gasUsed:'0xc350',effectiveGasPrice:'0x2',logs:[{address:TOKEN,topics:[TRANSFER_TOPIC,topic(OWNER),topic(TO)],data:word(10n**18n),removed:false,transactionHash:HASH,transactionIndex:'0x0',blockHash:BLOCK,blockNumber:'0x69',logIndex:'0x0'}]};
  block={number:'0x69',hash:BLOCK,transactions:[HASH]};
  async request({method,params=[]}){this.calls.push({method,params:structuredClone(params)});if(this.handlers.has(method))return this.handlers.get(method)(params);
    switch(method){case 'eth_requestAccounts':case 'eth_accounts':return [...this.accounts];case 'eth_chainId':return this.chain;case 'eth_getCode':return '0x6000';case 'eth_getBalance':return hex(10n**18n);case 'eth_call':if(params[0].data==='0x313ce567')return word(18);if(params[0].data===balanceOf(OWNER))return word(100n*10n**18n);if(params[0].data.startsWith('0xa9059cbb'))return this.simulation;throw new Error('Unexpected fixture calldata');case 'eth_getTransactionCount':return hex(this.nonce);case 'eth_blockNumber':return '0x64';case 'eth_estimateGas':return '0x11170';case 'eth_gasPrice':return '0x2';case 'eth_sendTransaction':return HASH;case 'eth_getTransactionByHash':return structuredClone(this.tx);case 'eth_getTransactionReceipt':return structuredClone(this.receipt);case 'eth_getBlockByNumber':if(params[0]==='0x69')return structuredClone(this.block);if(params[0]==='finalized'||params[0]===hex(this.finalNumber))return {number:hex(this.finalNumber),hash:FINAL,transactions:[]};throw new Error('Unexpected fixture block');default:throw new Error('Unexpected fixture RPC '+method);}}
  count(method){return this.calls.filter(c=>c.method===method).length;}
}
async function setup({unknown=false}={}){const store=journal(),provider=new Provider(),repo=new WalletRepository(provider,()=>{},store);await repo.connect();await repo.addToken({contract:TOKEN,label:'Test LP'});await repo.prepare({contract:TOKEN,recipient:TO,amount:'1'});if(unknown)provider.handlers.set('eth_sendTransaction',()=>{throw new Error('lost reply');});if(unknown)await assert.rejects(repo.send(),/unknown/);else await repo.send();return {store,provider,repo};}

test('manual finalized success verifies exact transaction/logs/receipt and persists a nonce floor before releasing',async()=>{
  const {repo,store,provider}=await setup();assert.equal(provider.count('eth_getTransactionReceipt'),0);
  const result=await repo.reconcile();assert.equal(result.status,'success');assert.equal(result.feeWei,'100000');assert.equal(repo.pending,null);assert.equal(store.raw.schema,'yldx.wallet.history.v2');assert.equal(store.raw.nonceFloors[OWNER],'8');assert.equal(store.raw.records[0].status,'success');assert.equal(provider.count('eth_sendTransaction'),1);
  const reopened=new WalletRepository(new Provider(),()=>{},store);assert.equal(reopened.pending,null);assert.equal(reopened.history[0].status,'success');
  provider.nonce=8n;await repo.prepare({contract:TOKEN,recipient:TO,amount:'1'});assert.equal(repo.pending.nonce,8n);assert.equal(provider.count('eth_sendTransaction'),1);
});

test('a finalized EVM revert releases only after exact payload and empty canonical receipt logs',async()=>{
  const {repo,provider,store}=await setup();provider.receipt.status='0x0';provider.receipt.logs=[];assert.equal((await repo.reconcile()).status,'reverted');assert.equal(repo.pending,null);assert.equal(store.raw.nonceFloors[OWNER],'8');assert.equal(provider.count('eth_sendTransaction'),1);
});

test('missing transaction or receipt never releases the unresolved reservation',async t=>{
  for(const missing of ['transaction','receipt'])await t.test(missing,async()=>{const {repo,provider,store}=await setup({unknown:true});if(missing==='transaction')provider.tx=null;else provider.receipt=null;const result=await repo.reconcile({hash:HASH});assert.equal(result.status,missing==='transaction'?'unknown':'pending');assert.notEqual(repo.pending,null);await assert.rejects(repo.prepare({contract:TOKEN,recipient:TO,amount:'1'}));assert.deepEqual(store.raw.nonceFloors,{});assert.equal(provider.count('eth_sendTransaction'),1);});
});

test('a mined transfer remains reserved until a later explicit finalized check',async()=>{
  const {repo,provider,store}=await setup();provider.finalNumber=104n;assert.equal((await repo.reconcile()).status,'mined');assert.equal(repo.pending.status,'mined');assert.deepEqual(store.raw.nonceFloors,{});const reads=provider.count('eth_getTransactionReceipt');await Promise.resolve();assert.equal(provider.count('eth_getTransactionReceipt'),reads);provider.finalNumber=106n;assert.equal((await repo.reconcile()).status,'success');assert.equal(provider.count('eth_sendTransaction'),1);
});

test('old identical transaction hashes, altered payloads and unapproved fees cannot resolve an unknown send',async t=>{
  for(const [name,change]of [
    ['hash',p=>{p.tx.hash=NEWBLOCK;}],['chain',p=>{p.tx.chainId='0x1';}],['sender',p=>{p.tx.from=OTHER;}],['contract',p=>{p.tx.to=OTHER;}],['value',p=>{p.tx.value='0x1';}],['recipient',p=>{p.tx.input=transferData(OTHER,10n**18n);}],['amount',p=>{p.tx.input=transferData(TO,2n*10n**18n);}],['arbitrary calldata',p=>{p.tx.input='0x095ea7b3';}],['older nonce',p=>{p.tx.nonce='0x6';}],['gas',p=>{p.tx.gas='0x11171';}],['price',p=>{p.tx.gasPrice='0x3';}],['before prepared block',p=>{p.tx.blockNumber='0x63';}],['already in observed review block',p=>{
      p.tx.blockNumber='0x64';p.receipt.blockNumber='0x64';p.block.number='0x64';
      for(const log of p.receipt.logs)log.blockNumber='0x64';
      p.handlers.set('eth_getBlockByNumber',([tag])=>tag==='0x64'?structuredClone(p.block):{number:hex(p.finalNumber),hash:FINAL,transactions:[]});
    }],
  ])await t.test(name,async()=>{const {repo,store,provider}=await setup({unknown:true});const before=store.raw;change(provider);await assert.rejects(repo.reconcile({hash:HASH}));assert.deepEqual(store.raw,before);assert.equal(repo.pending.status,'unknown');assert.equal(provider.count('eth_sendTransaction'),1);});
});

test('success status without one exact canonical Transfer event is never proof of the token transfer',async t=>{
  for(const [name,change]of [
    ['no event',p=>{p.receipt.logs=[];}],['wrong receipt hash',p=>{p.receipt.transactionHash=NEWBLOCK;}],['wrong recipient',p=>{p.receipt.logs[0].topics[2]=topic(OTHER);}],['wrong amount',p=>{p.receipt.logs[0].data=word(1);}],['wrong contract',p=>{p.receipt.logs[0].address=OTHER;}],['removed log',p=>{p.receipt.logs[0].removed=true;}],['duplicate log',p=>{p.receipt.logs.push(structuredClone(p.receipt.logs[0]));}],['noncanonical log index',p=>{p.receipt.logs[0].logIndex='0x00';}],['wrong receipt from',p=>{p.receipt.from=OTHER;}],['wrong block context',p=>{p.receipt.logs[0].blockHash=NEWBLOCK;}],['wrong fee',p=>{p.receipt.effectiveGasPrice='0x3';}],['invalid status',p=>{p.receipt.status='0x2';}],['excess gas used',p=>{p.receipt.gasUsed='0xffffff';}],['revert with logs',p=>{p.receipt.status='0x0';}],['too many logs',p=>{p.receipt.logs=Array(513).fill(p.receipt.logs[0]);}],
  ])await t.test(name,async()=>{const {repo,store,provider}=await setup();const before=store.raw;change(provider);await assert.rejects(repo.reconcile());assert.deepEqual(store.raw,before);assert.notEqual(repo.pending,null);});
});

test('a canonical-block mismatch records reorg; a later explicit canonical reinclusion can recover',async()=>{
  const {repo,provider,store}=await setup();provider.block.hash=NEWBLOCK;assert.equal((await repo.reconcile()).status,'reorg');assert.equal(repo.pending.status,'reorg');provider.block.hash=BLOCK;assert.equal((await repo.reconcile()).status,'success');assert.equal(repo.pending,null);assert.equal(store.raw.nonceFloors[OWNER],'8');
});

test('a historical finalized receipt disappearing reactivates a barrier without lowering the nonce floor',async()=>{
  const {repo,provider,store}=await setup();const result=await repo.reconcile();provider.receipt=null;assert.equal((await repo.reconcile({id:result.id})).status,'reorg');assert.equal(repo.pending.status,'reorg');assert.equal(store.raw.nonceFloors[OWNER],'8');await assert.rejects(repo.prepare({contract:TOKEN,recipient:TO,amount:'1'}));await assert.rejects(repo.removeHistory([result]));assert.equal(repo.pending.status,'reorg');
});

test('a forged finalized anchor or a changing receipt cannot release a reservation',async t=>{
  await t.test('anchor',async()=>{const {repo,provider,store}=await setup();provider.handlers.set('eth_getBlockByNumber',params=>params[0]==='0x69'?structuredClone(provider.block):{number:'0x6a',hash:params[0]==='finalized'?FINAL:NEWBLOCK,transactions:[]});await assert.rejects(repo.reconcile(),/not canonical/);assert.equal(store.raw.records[0].status,'submitted');});
  await t.test('receipt changed',async()=>{const {repo,provider,store}=await setup();let count=0;provider.handlers.set('eth_getTransactionReceipt',()=>{const r=structuredClone(provider.receipt);if(++count===2)r.logs=[];return r;});await assert.rejects(repo.reconcile());assert.equal(store.raw.records[0].status,'submitted');});
});

test('conflicting finalized and receipt hashes at the same height retain the reservation',async()=>{
  const {repo,provider,store}=await setup();
  // Model a load-balanced provider which is internally consistent per call kind
  // yet returns conflicting canonical/finalized views at the same height.
  let numericReads=0;
  provider.handlers.set('eth_getBlockByNumber',([tag])=>{
    if(tag==='finalized')return {number:'0x69',hash:FINAL,transactions:[]};
    if(tag==='0x69'&&++numericReads===2)return {number:'0x69',hash:FINAL,transactions:[]};
    return structuredClone(provider.block);
  });
  assert.equal((await repo.reconcile()).status,'reorg');
  assert.equal(repo.pending.status,'reorg');
  assert.deepEqual(store.raw.nonceFloors,{});
  assert.equal(provider.count('eth_sendTransaction'),1);
});

test('a finalized anchor at the receipt height can release only with the same hash',async()=>{
  const {repo,provider,store}=await setup();
  provider.handlers.set('eth_getBlockByNumber',()=>structuredClone(provider.block));
  assert.equal((await repo.reconcile()).status,'success');
  assert.equal(repo.pending,null);
  assert.equal(store.raw.nonceFloors[OWNER],'8');
});

test('legacy v1 reservations migrate conservatively and an old identical finalized hash cannot release them',async()=>{
  const store=journal({status:'unknown',chain:CHAIN.id,owner:OWNER,contract:TOKEN,recipient:TO,label:'Legacy LP',decimals:18,amount:'1',hash:null}),provider=new Provider(),repo=new WalletRepository(provider,()=>{},store);
  assert.equal(provider.calls.length,0);await assert.rejects(repo.connect());await repo.connectForReconciliation();const result=await repo.reconcile({hash:HASH});assert.equal(result.status,'unknown');assert.equal(result.legacy,true);assert.equal(result.nonce,null);assert.equal(store.raw.schema,'yldx.wallet.history.v2');assert.deepEqual(store.raw.nonceFloors,{});assert.deepEqual(repo.reviewHistoryRemoval(),[]);assert.equal(provider.count('eth_sendTransaction'),0);assert.equal(new WalletRepository(new Provider(),()=>{},store).pending.status,'unknown');
});

test('terminal persistence failure keeps the reservation and restart never infers completion',async()=>{
  const {repo,provider,store}=await setup();const save=store.save;store.save=value=>{if(value.records.some(r=>r.status==='success'))throw new Error('disk failed');save(value);};await assert.rejects(repo.reconcile(),/could not be saved/);assert.equal(repo.pending.status,'unknown');assert.equal(store.raw.records[0].status,'submitted');assert.equal(new WalletRepository(new Provider(),()=>{},store).pending.status,'submitted');assert.equal(provider.count('eth_sendTransaction'),1);
});

test('revocation during receipt reads stops later physical requests and prevents late journal promotion',async()=>{
  const {repo,provider,store}=await setup(),gate=deferred(),entered=deferred();provider.handlers.set('eth_getTransactionByHash',()=>{entered.resolve();return gate.promise;});const before=store.raw,checking=repo.reconcile();await entered.promise;repo.dispose();const calls=provider.calls.length;gate.resolve(provider.tx);await assert.rejects(checking);assert.equal(provider.calls.length,calls);assert.deepEqual(store.raw,before);
});

test('a physical reconciliation request surviving a timeout still owns provider capacity',async t=>{
  t.mock.timers.enable({apis:['setTimeout']});const {repo,provider,store}=await setup(),gate=deferred(),entered=deferred();provider.handlers.set('eth_getTransactionByHash',()=>{entered.resolve();return gate.promise;});const checking=repo.reconcile();await entered.promise;const rejected=assert.rejects(checking);t.mock.timers.tick(20001);await rejected;const count=provider.calls.length;await assert.rejects(repo.reconcile());assert.equal(provider.calls.length,count);assert.equal(store.raw.records[0].status,'submitted');gate.resolve(provider.tx);await Promise.resolve();await Promise.resolve();assert.equal(provider.count('eth_sendTransaction'),1);
});

test('history removal is explicit, exact, terminal-only and retains nonce floors across restart',async()=>{
  const {repo,provider,store}=await setup();await repo.reconcile();const reviewed=repo.reviewHistoryRemoval();assert.equal(reviewed.length,1);const altered=structuredClone(reviewed);altered[0].amount='2';await assert.rejects(repo.removeHistory(altered));await repo.removeHistory(reviewed);assert.deepEqual(repo.history,[]);assert.equal(store.raw.nonceFloors[OWNER],'8');await assert.rejects(repo.prepare({contract:TOKEN,recipient:TO,amount:'1'}),/unsafe account nonce/);provider.nonce=8n;await repo.prepare({contract:TOKEN,recipient:TO,amount:'1'});assert.equal(repo.pending.nonce,8n);
  const exported=JSON.parse(repo.exportHistory());assert.equal(exported.nonceFloors[OWNER],'8');assert.equal(exported.records.length,0);
  provider.handlers.set('eth_sendTransaction',()=>{throw new Error('lost new reply');});await assert.rejects(repo.send(),/unknown/);await assert.rejects(repo.reconcile({hash:HASH}),/nonce/);assert.equal(repo.pending.status,'unknown');assert.equal(store.raw.records[0].nonce,'8');assert.equal(store.raw.nonceFloors[OWNER],'8');
});

test('the bounded history never silently trims and only reviewed completed records free capacity',async()=>{
  const fixture=await setup();const template=fixture.store.raw.records[0],full={schema:'yldx.wallet.history.v2',records:Array.from({length:HISTORY_LIMIT},(_,i)=>({...template,id:'completed-'+i,status:'rejected'})),nonceFloors:{}};
  const store=journal(full),provider=new Provider(),repo=new WalletRepository(provider,()=>{},store);await repo.connect();await repo.addToken({contract:TOKEN,label:'LP'});const before=store.raw;await assert.rejects(repo.prepare({contract:TOKEN,recipient:TO,amount:'1'}),/History is full/);assert.deepEqual(store.raw,before);const reviewed=repo.reviewHistoryRemoval();await repo.removeHistory(reviewed);assert.equal(store.raw.records.length,0);await repo.prepare({contract:TOKEN,recipient:TO,amount:'1'});assert.equal(repo.pending.status,'review');
});

test('unresolved history cannot be removed by a forged review and terminal states require durable safety floors',async()=>{
  const {repo,store}=await setup();await assert.rejects(repo.removeHistory(store.raw.records));assert.deepEqual(repo.reviewHistoryRemoval(),[]);const corrupt=store.raw;corrupt.records[0]={...corrupt.records[0],status:'success',blockHash:BLOCK,blockNumber:'105',feeWei:'100000'};assert.throws(()=>loadHistory(corrupt),/nonce floor/);
});

test('ERC20 false/missing return and a changed account nonce prevent any provider submission',async t=>{
  for(const response of [word(0),'0x',word(2)])await t.test(response.slice(0,12),async()=>{const provider=new Provider(),repo=new WalletRepository(provider);await repo.connect();await repo.addToken({contract:TOKEN,label:'LP'});provider.simulation=response;await assert.rejects(repo.prepare({contract:TOKEN,recipient:TO,amount:'1'}));assert.equal(provider.count('eth_sendTransaction'),0);});
  await t.test('changed nonce and simulation after review',async()=>{const provider=new Provider(),repo=new WalletRepository(provider);await repo.connect();await repo.addToken({contract:TOKEN,label:'LP'});await repo.prepare({contract:TOKEN,recipient:TO,amount:'1'});provider.nonce=8n;await assert.rejects(repo.send());assert.equal(provider.count('eth_sendTransaction'),0);});
});

test('startup history renders locally; consent guards reconciliation and local export/removal needs no provider',async()=>{
  const {store,repo}=await setup();await repo.reconcile();const provider=new Provider(),renders=[],controller=new WalletController(state=>renders.push(state),store);controller.addProvider({info:{uuid:'fake',name:'Fixture'},provider});assert.equal(controller.state.history.length,1);assert.equal(provider.calls.length,0);await controller.reconcile({providerUuid:'fake'});assert.equal(provider.calls.length,0);assert.match(controller.state.message,/Allow public-data/);assert.equal(JSON.parse(controller.exportHistory()).records.length,1);controller.reviewHistoryRemoval();await controller.removeReviewedHistory();assert.equal(controller.state.history.length,0);assert.equal(store.raw.nonceFloors[OWNER],'8');assert.equal(provider.calls.length,0);
});
