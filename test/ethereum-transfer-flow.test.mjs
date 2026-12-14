// SPDX-License-Identifier: Apache-2.0
// Full local cryptography + real in-memory IDB + fake RPC. NEVER FUND/BROADCAST.
import test from 'node:test';
import assert from 'node:assert/strict';
import {webcrypto} from 'node:crypto';
import {IDBFactory,IDBKeyRange} from './support/fake-indexeddb.mjs';
import * as crypto from '../web/vault-crypto.mjs';
import {createVaultStore} from '../web/vault-store.mjs';
import {createEthereumTransferStore} from '../web/ethereum-transfer-store.mjs';
import {createEthereumTransferRpc} from '../web/ethereum-transfer-rpc.mjs';
import {createEthereumTransferController} from '../web/ethereum-transfer-controller.mjs';
import {createEthereumTransferAuthorizer} from '../web/ethereum-transfer-authorizer.mjs';
import {putTransferHandoff,takeTransferHandoff} from '../web/ethereum-transfer-handoff.mjs';
import {reviewFingerprint} from '../web/ethereum-transfer-values.mjs';
import {fakeEthereum,PHRASE,PASSWORD,FROM,TO,blockHash} from './support/ethereum-transfer-fixtures.mjs';
Object.defineProperty(globalThis,'isSecureContext',{value:true,configurable:true});Object.defineProperty(globalThis,'crypto',{value:webcrypto,configurable:true});Object.defineProperty(globalThis,'IDBKeyRange',{value:IDBKeyRange,configurable:true});
async function setup(t,options={},controllerStore=store=>store){
 const factory=new IDBFactory(),vault=createVaultStore(factory),store=createEthereumTransferStore(factory),f=fakeEthereum(options),rpc=createEthereumTransferRpc(f);
 const capsule=await crypto.sealVault({mnemonic:PHRASE,password:PASSWORD,context:{profileId:'browser-v1',network:'ethereum',chainId:1}}),head=await vault.create('browser-v1',JSON.stringify(capsule));
 await store.publishReceiver({version:1,profileId:'browser-v1',revision:head.revision,chainId:1,address:FROM});
 const controller=createEthereumTransferController({store:controllerStore(store),rpc,profileId:'browser-v1',stamp:f.stamp}),authorizer=createEthereumTransferAuthorizer({vaultStore:vault,transferStore:store,crypto,profileId:'browser-v1',stamp:f.stamp});
 t.after(async()=>{controller.dispose();authorizer.dispose();await vault.close();await store.close();});await controller.hydrate();
 const prepare=()=>controller.prepare({to:TO,amountEth:'0.01'}),authorize=row=>authorizer.authorize(row.id,PASSWORD,reviewFingerprint(row),{confirmed:true});
 return{factory,vault,store,head,f,rpc,controller,authorizer,prepare,authorize};
}
async function recentMatchesStore(f,id,expected){const row=f.controller.snapshot().history.find(value=>value.id===id);assert.ok(row,'recent row is immediately available');assert.equal(row.state,expected);assert.deepEqual(row,await f.store.get(id,'browser-v1'));assert.equal(Object.isFrozen(row),true);assert.equal(Object.isFrozen(f.controller.snapshot().history),true);}
test('full exact review → password → encrypted one-shot handoff → one relay → finalized receipt',async t=>{
 const f=await setup(t),row=await f.prepare();assert.equal(row.state,'review');await recentMatchesStore(f,row.id,'review');const unsignedHistory=f.controller.snapshot().history;const signed=await f.authorize(row);assert.equal(signed.row.state,'signed');assert.equal(Object.hasOwn(signed,'rawTransaction'),false);assert.equal(JSON.stringify(signed.row).includes(PHRASE),false);
 const map=new Map(),win={sessionStorage:{setItem:(k,v)=>map.set(k,v),getItem:k=>map.get(k)??null,removeItem:k=>map.delete(k)}};
 putTransferHandoff(win,signed.row,signed.key,f.f.state.wall);const key=takeTransferHandoff(win,signed.row,f.f.state.wall);assert.equal(map.size,0);assert.throws(()=>takeTransferHandoff(win,signed.row,f.f.state.wall));
 await f.controller.hydrate(row.id);assert.equal(await f.controller.acceptHandoff(row.id,key),true);await recentMatchesStore(f,row.id,'signed');const signedHistory=f.controller.snapshot().history;
 const result=await Promise.allSettled([f.controller.broadcast(),f.controller.broadcast()]);assert.equal(result.filter(x=>x.status==='fulfilled'&&x.value===true).length,1);assert.equal(f.f.state.sendCalls,1);assert.equal((await f.store.get(row.id,'browser-v1')).state,'pending');
 await recentMatchesStore(f,row.id,'pending');assert.equal(unsignedHistory[0].state,'review');assert.equal(signedHistory[0].state,'signed');assert.notEqual(signedHistory,f.controller.snapshot().history);
 f.f.state.mined=true;const terminal=await f.controller.reconcile(row.id);assert.equal(terminal.state,'success');assert.equal(terminal.receipt.finalizedBlockNumber,'102');assert.equal(f.f.state.sendCalls,1);await recentMatchesStore(f,row.id,'success');
});
test('lost acknowledgement stays UNKNOWN and double-click/reload cannot broadcast again',async t=>{
 const f=await setup(t),row=await f.prepare(),signed=await f.authorize(row);await f.controller.hydrate(row.id);await f.controller.acceptHandoff(row.id,signed.key);f.f.state.failSend=true;
 assert.equal(await f.controller.broadcast(),false);const saved=await f.store.get(row.id,'browser-v1');assert.equal(saved.state,'unknown');assert.equal(saved.broadcastClaimed,true);assert.equal(saved.envelope,null);await recentMatchesStore(f,row.id,'unknown');await assert.rejects(f.controller.broadcast());assert.equal(f.f.state.sendCalls,1);
 await f.controller.hydrate(row.id);await assert.rejects(f.controller.broadcast());assert.equal(f.f.state.sendCalls,1);
});
test('wrong password or absent human confirmation creates no signature claim',async t=>{
 const f=await setup(t),row=await f.prepare();await assert.rejects(f.authorizer.authorize(row.id,PASSWORD,reviewFingerprint(row),{confirmed:false}));await assert.rejects(f.authorizer.authorize(row.id,'incorrect-public-password',reviewFingerprint(row),{confirmed:true}));assert.equal((await f.store.get(row.id,'browser-v1')).state,'review');assert.equal(f.f.state.sendCalls,0);
});
test('lost/wrong one-shot key cannot export signed bytes and nonce remains reserved after recovery',async t=>{
 const f=await setup(t),row=await f.prepare(),signed=await f.authorize(row);await f.controller.hydrate(row.id);assert.equal(await f.controller.acceptHandoff(row.id,'0'.repeat(64)),false);assert.equal((await f.store.get(row.id,'browser-v1')).state,'unknown');assert.equal(f.f.state.sendCalls,0);
 const replacement=await f.vault.replace('browser-v1',f.head.revision,JSON.stringify(await crypto.sealVault({mnemonic:PHRASE,password:PASSWORD,context:{profileId:'browser-v1',network:'ethereum',chainId:1}})));await f.store.publishReceiver({version:1,profileId:'browser-v1',revision:replacement.revision,chainId:1,address:FROM});await f.controller.hydrate();assert.equal(await f.prepare(),null);assert.equal(f.f.state.sendCalls,0);assert.ok(signed.key);
});
test('handoff authenticates exact recipient/review/head/hash; mutation cannot reach a relay',async t=>{
 const f=await setup(t),row=await f.prepare(),signed=await f.authorize(row);const other={...signed.row,plan:{...signed.row.plan,to:'0x2222222222222222222222222222222222222222'}};
 const {openTransferHandoff}=await import('../web/ethereum-transfer-handoff.mjs');await assert.rejects(openTransferHandoff(other,signed.key));await assert.rejects(f.authorizer.authorize(row.id,PASSWORD,blockHash(7),{confirmed:true}));assert.equal(f.f.state.sendCalls,0);
});
test('post-sign clock expiry or backgrounding prevents relay and retains UNKNOWN',async t=>{
 for(const mode of ['expiry','background']){const f=await setup(t),row=await f.prepare(),signed=await f.authorize(row);await f.controller.hydrate(row.id);await f.controller.acceptHandoff(row.id,signed.key);
  if(mode==='expiry'){f.f.state.wall+=60000;f.f.state.mono+=60000;assert.equal(await f.controller.broadcast(),false);}else{f.controller.suspend();await assert.rejects(f.controller.broadcast());await new Promise(r=>setImmediate(r));}
  assert.equal((await f.store.get(row.id,'browser-v1')).state,'unknown');await recentMatchesStore(f,row.id,'unknown');assert.equal(f.f.state.sendCalls,0);
 }
});
test('recent unsigned cancellation updates immediately, retains old snapshot and stays ordered/capped at64',async t=>{
 const f=await setup(t);let initial;
 for(let i=0;i<65;i++){
  f.f.state.wall++;f.f.state.mono++;const row=await f.prepare();assert.ok(row);if(i===0)initial=f.controller.snapshot().history;
  await f.controller.cancelReview();await recentMatchesStore(f,row.id,'cancelled');assert.equal(f.controller.snapshot().attempt,null);
 }
 const history=f.controller.snapshot().history;assert.equal(history.length,64);assert.equal(initial[0].state,'review');assert.deepEqual(history,await f.store.list('browser-v1'));
 assert.ok(history.every((row,i)=>i===0||history[i-1].createdAt>row.createdAt));assert.equal(f.f.state.sendCalls,0);
});
test('recent updates consume existing verified writes without adding journal reads or network calls',async t=>{
 let gets=0,lists=0;const f=await setup(t,{},store=>({...store,get(...args){gets++;return store.get(...args);},list(...args){lists++;return store.list(...args);}}));
 const row=await f.prepare(),signed=await f.authorize(row);await f.controller.hydrate(row.id);await f.controller.acceptHandoff(row.id,signed.key);gets=lists=0;
 assert.equal(await f.controller.broadcast(),true);assert.equal(gets,0);assert.equal(lists,0);await recentMatchesStore(f,row.id,'pending');
 f.f.state.mined=true;gets=lists=0;await f.controller.reconcile(row.id);assert.equal(gets,1);assert.equal(lists,0);await recentMatchesStore(f,row.id,'success');assert.equal(f.f.state.sendCalls,1);
});
test('finalized RPC result cannot become recent success when durable terminal write fails',async t=>{
 const f=await setup(t,{},store=>({...store,reconcile:async()=>{throw new Error('PUBLIC_SYNTHETIC_FAILED_PERSIST');}})),row=await f.prepare(),signed=await f.authorize(row);
 await f.controller.hydrate(row.id);await f.controller.acceptHandoff(row.id,signed.key);await f.controller.broadcast();f.f.state.mined=true;
 assert.equal(await f.controller.reconcile(row.id),null);await recentMatchesStore(f,row.id,'unknown');assert.ok(f.controller.snapshot().history.every(value=>value.state!=='success'&&value.state!=='reverted'));assert.equal(f.f.state.sendCalls,1);
});
for(const [name,mutate] of [
 ['finality lag',(m,p,r)=>m==='eth_getBlockByNumber'&&p[0]==='finalized'?{...r,number:'0x64',hash:blockHash(100)}:r],
 ['wrong index',(m,p,r)=>m==='eth_getTransactionReceipt'?{...r,transactionIndex:'0x1'}:r],
 ['block excludes exact hash',(m,p,r)=>m==='eth_getBlockByNumber'&&p[0]==='0x65'?{...r,transactions:[blockHash(500)]}:r],
 ['finalized ahead',(m,p,r)=>m==='eth_getBlockByNumber'&&p[0]==='finalized'?{...r,number:'0x999',hash:blockHash(2457)}:r],
 ['fee identity mismatch',(m,p,r)=>m==='eth_getTransactionReceipt'?{...r,effectiveGasPrice:'0x1'}:r],
])test('full reconciliation boundary: '+name,async t=>{
 let fault=false;const f=await setup(t,{mutate:(...args)=>fault?mutate(...args):args[2]}),row=await f.prepare(),signed=await f.authorize(row);await f.controller.hydrate(row.id);await f.controller.acceptHandoff(row.id,signed.key);await f.controller.broadcast();f.f.state.mined=true;fault=true;const out=await f.controller.reconcile(row.id);assert.equal(out?.state,name==='finality lag'?'pending':undefined);const saved=await f.store.get(row.id,'browser-v1');assert.equal(saved.state,name==='finality lag'?'pending':'unknown');assert.equal(f.f.state.sendCalls,1);
});
for(const target of['mined/latest','finalized/latest'])test('same-height metadata consistency: '+target,async t=>{
 let fault=false;const f=await setup(t,{mutate:(m,p,r)=>{
  if(!fault||m!=='eth_getBlockByNumber')return r;
  if(p[0]==='latest')return{...r,number:target==='mined/latest'?'0x65':'0x66',hash:blockHash(target==='mined/latest'?101:102),baseFeePerGas:'0x77359400'};
  return r;
 }}),row=await f.prepare(),signed=await f.authorize(row);await f.controller.hydrate(row.id);await f.controller.acceptHandoff(row.id,signed.key);await f.controller.broadcast();f.f.state.mined=true;fault=true;
 assert.equal(await f.controller.reconcile(row.id),null);assert.equal((await f.store.get(row.id,'browser-v1')).state,'unknown');assert.equal(f.f.state.sendCalls,1);
});
