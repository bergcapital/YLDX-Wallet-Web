// SPDX-License-Identifier: Apache-2.0
// No real provider requests or transaction broadcasting; every upstream is injected.
import test from 'node:test';
import assert from 'node:assert/strict';
import {ethereumTransferRpcRequest,createEthereumTransferProxy,ETHEREUM_TRANSFER_RPC_URL} from '../tool/ethereum-transfer-proxy.mjs';
import {FROM,TO,blockHash} from './support/ethereum-transfer-fixtures.mjs';
const req=(method,params=[])=>({jsonrpc:'2.0',id:1,method,params});
test('proxy is off by default and malformed methods cannot contact an upstream',async()=>{
 let calls=0;const run=createEthereumTransferProxy({fetchImpl:()=>{calls++;assert.fail('Unauthorized fetch');}});await assert.rejects(run(req('eth_chainId')));assert.equal(calls,0);
 for(const r of[req('eth_sendTransaction',[{}]),req('personal_sign',['a']),req('debug_traceTransaction',[blockHash(1)]),req('eth_call',[{to:TO,data:'0xa9059cbb'},'0x64']),req('eth_estimateGas',[{from:FROM,to:TO,value:'0x1',data:'0x1234'},'0x64']),req('eth_estimateGas',[{from:FROM,to:TO,value:'0x1',data:'0x',gas:'0xffff'},'0x64']),req('eth_getBalance',[FROM,'latest']),{...req('eth_chainId'),url:'http://169.254.169.254'}])assert.throws(()=>ethereumTransferRpcRequest(r));
});
test('proxy snapshots data without invoking toJSON/getters and only permits bounded public methods',()=>{
 const p=[];Object.defineProperty(p,0,{get(){assert.fail('Getter invoked');},enumerable:true});p.length=1;assert.throws(()=>ethereumTransferRpcRequest(req('eth_getTransactionByHash',p)));
 for(const r of[req('eth_chainId'),req('eth_getBlockByNumber',['finalized',false]),req('eth_getCode',[FROM,'0x64']),req('eth_getTransactionCount',[FROM,'pending']),req('eth_getTransactionReceipt',[blockHash(1)]),req('eth_estimateGas',[{from:FROM,to:TO,value:'0x1',data:'0x'},'0x64'])])assert.equal(ethereumTransferRpcRequest(r).request.method,r.method);
});
test('fixed provider receives no caller credentials/headers and success envelope IDs remain exact',async()=>{
 const calls=[],proxy=createEthereumTransferProxy({enabled:true,fetchImpl:async(url,options)=>{calls.push({url,options});return new Response('{"jsonrpc":"2.0","id":1,"result":"0x1"}',{headers:{'Content-Type':'application/json'}});}});
 assert.deepEqual(await proxy(req('eth_chainId')),{jsonrpc:'2.0',id:1,result:'0x1'});assert.equal(calls.length,1);assert.equal(calls[0].url,ETHEREUM_TRANSFER_RPC_URL);assert.deepEqual(Object.keys(calls[0].options.headers).sort(),['Accept','Content-Type']);assert.equal(calls[0].options.credentials,'omit');assert.equal(calls[0].options.redirect,'error');
});
for(const [name,text]of[['mismatched id','{"jsonrpc":"2.0","id":2,"result":"0x1"}'],['error data','{"jsonrpc":"2.0","id":1,"error":{"message":"PRIVATE_DETAIL"}}'],['duplicate key','{"jsonrpc":"2.0","id":1,"id":1,"result":"0x1"}']])test('sanitized upstream rejection: '+name,async()=>{
 const p=createEthereumTransferProxy({enabled:true,fetchImpl:async()=>new Response(text,{headers:{'Content-Type':'application/json'}})});try{await p(req('eth_chainId'));assert.fail('Expected rejection');}catch(e){assert.equal(e.message,'Ethereum transfer request could not be verified.');assert.equal(e.status,502);assert.ok(!e.message.includes('PRIVATE'));}
});
test('provider body cancellation finishes before physical lease can be released',async()=>{
 let finish,cancelCalled=false,done=false;const cancel=new Promise(r=>finish=r),bytes=new TextEncoder().encode('{"jsonrpc":"2.0","id":1,"result":"0x1"}');let read=false;
 const p=createEthereumTransferProxy({enabled:true,fetchImpl:async()=>({status:200,redirected:false,headers:new Headers({'Content-Type':'application/json'}),body:{getReader:()=>({read:async()=>read?{done:true}:(read=true,{done:false,value:bytes}),cancel:()=>{cancelCalled=true;return cancel;},releaseLock(){}})}})});
 const work=p(req('eth_chainId')).then(v=>{done=true;return v;});for(let i=0;i<20;i++)await Promise.resolve();assert.equal(cancelCalled,true);assert.equal(done,false);finish();await work;assert.equal(done,true);
});
