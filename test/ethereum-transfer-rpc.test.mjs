// SPDX-License-Identifier: Apache-2.0
import test from 'node:test';
import assert from 'node:assert/strict';
import {createEthereumTransferRpc} from '../web/ethereum-transfer-rpc.mjs';
import {strictTransferJson} from '../web/ethereum-transfer-values.mjs';
import {fakeEthereum,fixturePlan,FROM,TO,blockHash} from './support/ethereum-transfer-fixtures.mjs';
const input = () => ({profileId:'browser-v1',from:FROM,to:TO,amountEth:'0.01'});
test('preparation observes one canonical block, EOA codes, exact nonce/balance/fees and dualclock without broadcasting',async()=>{
  const f=fakeEthereum(),rpc=createEthereumTransferRpc(f),observed=await rpc.observe(input());assert.deepEqual(observed.plan,fixturePlan());assert.equal(await rpc.recheck(observed.plan,observed.anchor),true);assert.equal(f.state.sendCalls,0);
});
for(const [name,mutate] of [
  ['wrong chain',(m,p,r)=>m==='eth_chainId'?'0x2105':r],
  ['sender or recipient code',(m,p,r)=>m==='eth_getCode'?'0xef0100'+'1'.repeat(40):r],
  ['pending nonce differs',(m,p,r)=>m==='eth_getTransactionCount'&&p[1]==='pending'?'0x1':r],
  ['balance deficit',(m,p,r)=>m==='eth_getBalance'?'0x1':r],
  ['invalid gas estimate',(m,p,r)=>m==='eth_estimateGas'?'0x0':r],
  ['stale block',(m,p,r)=>m==='eth_getBlockByNumber'?{...r,timestamp:'0x1'}:r],
  ['canonical fork',(m,p,r)=>m==='eth_getBlockByNumber'&&p[0]==='0x64'?{...r,hash:blockHash(900)}:r],
  ['negative clock progress',(m,p,r,n,s)=>{if(n===6)s.mono-=2000;return r;}],
]) test('preparation fails closed: '+name,async()=>{const f=fakeEthereum({mutate});await assert.rejects(createEthereumTransferRpc(f).observe(input()));assert.equal(f.state.sendCalls,0);});
test('preparation descriptor boundary rejects a getter before any network request',async()=>{const f=fakeEthereum(),v=input();Object.defineProperty(v,'to',{get(){assert.fail('Getter called');},enumerable:true});await assert.rejects(createEthereumTransferRpc(f).observe(v));assert.equal(f.state.requests.length,0);});
test('recheck rejects changed nonce, fee, balance, code and expired/rolled clocks',async()=>{
  for(const field of ['nonce','fee','balance','code','expiry','clock']){let changed=false;const f=fakeEthereum({mutate:(m,p,r,n,s)=>{if(!changed)return r;if(field==='nonce'&&m==='eth_getTransactionCount')return '0x1';if(field==='fee'&&m==='eth_estimateGas')return '0x99999';if(field==='balance'&&m==='eth_getBalance')return '0x0';if(field==='code'&&m==='eth_getCode')return '0x01';return r;}}),rpc=createEthereumTransferRpc(f),o=await rpc.observe(input());changed=true;if(field==='expiry'){f.state.wall+=60000;f.state.mono+=60000;}if(field==='clock')f.state.wall--;await assert.rejects(rpc.recheck(o.plan,o.anchor));assert.equal(f.state.sendCalls,0);}
});
test('strict RPC JSON rejects decoded duplicate keys, prototype keys, malformed Unicode and deep containers',()=>{
  for(const value of ['{"id":1,"\\u0069d":2}','{"x":{"a":1,"a":2}}','{"__proto__":{}}','{"x":"\\ud800"}','['.repeat(18)+'0'+']'.repeat(18)])assert.throws(()=>strictTransferJson(value));
});
test('client deadline rejects an ignored-abort fetch and cancels its eventual late body without another RPC',async()=>{
 let finish,cancelled=false,calls=0;const deferred=new Promise(r=>finish=r),keeper=setTimeout(()=>{},1000);
 const rpc=createEthereumTransferRpc({fetchImpl:()=>{calls++;return deferred;},timeoutMs:5});
 try{await assert.rejects(rpc.observe(input()));assert.equal(calls,1);finish({body:{cancel:async()=>{cancelled=true;}}});for(let i=0;i<5;i++)await Promise.resolve();assert.equal(cancelled,true);assert.equal(calls,1);}finally{clearTimeout(keeper);}
});
test('client deadline rejects a stalled public stream and issues its cancellation',async()=>{
 let cancelled=false,calls=0;const keeper=setTimeout(()=>{},1000),rpc=createEthereumTransferRpc({timeoutMs:5,fetchImpl:async()=>{calls++;return{ok:true,headers:new Headers({'Content-Type':'application/json'}),body:{getReader:()=>({read:()=>new Promise(()=>{}),cancel:async()=>{cancelled=true;}})}};}});
 try{await assert.rejects(rpc.observe(input()));assert.equal(calls,1);assert.equal(cancelled,true);}finally{clearTimeout(keeper);}
});
for(const field of['baseFeePerGas','timestamp'])test('same canonical hash cannot change '+field,async()=>{
 const f=fakeEthereum({mutate:(m,p,r)=>m==='eth_getBlockByNumber'&&p[0]==='0x64'?{...r,[field]:field==='baseFeePerGas'?'0x1234':'0x1'}:r});await assert.rejects(createEthereumTransferRpc(f).observe(input()));assert.equal(f.state.sendCalls,0);
});
test('recheck rejects a latest head below the reviewed block and an unrelated clock anchor',async()=>{
 let changed=false;const f=fakeEthereum({mutate:(m,p,r)=>changed&&m==='eth_getBlockByNumber'&&p[0]==='latest'?{...r,number:'0x63',hash:blockHash(99)}:r}),rpc=createEthereumTransferRpc(f),observed=await rpc.observe(input());
 changed=true;await assert.rejects(rpc.recheck(observed.plan,observed.anchor));assert.equal(f.state.sendCalls,0);changed=false;
 await assert.rejects(rpc.recheck(observed.plan,{...observed.anchor,wall:observed.anchor.wall-1}));
});
