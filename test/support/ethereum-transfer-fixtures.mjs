// SPDX-License-Identifier: Apache-2.0
// Local fake chain only. The published BIP39 fixture MUST NEVER BE FUNDED.
import {decodeSignedEthereumTransfer} from '../../web/ethereum-signed-transfer.mjs';
import {createEthereumTransferPlan} from '../../web/ethereum-transfer-domain.mjs';
export const PHRASE = 'abandon '.repeat(11) + 'about';
export const PASSWORD = 'public-test-password-only';
export const FROM = '0x9858EfFD232B4033E47d90003D41EC34EcaEda94';
export const TO = '0x1111111111111111111111111111111111111111';
export const WALL = 1797062400000, MONO = 1000000;
export const blockHash = n => '0x' + BigInt(n).toString(16).padStart(64,'0');
export function fixturePlan(profileId = 'browser-v1') {return createEthereumTransferPlan({profileId,from:FROM,to:TO,amountEth:'0.01',observation:{chainId:1,balanceWei:'1000000000000000000',nonce:'0',estimatedGas:'21000',baseFeePerGas:'1000000000',maxPriorityFeePerGas:'2000000000',blockNumber:'100',blockHash:blockHash(100),observedAtMs:WALL}},WALL);}
const hex = n => '0x' + BigInt(n).toString(16);
export function fakeEthereum({mutate = (_method,_params,result) => result} = {}) {
  const s = {wall:WALL,mono:MONO,mined:false,pending:false,reverted:false,sendCalls:0,requests:[],signed:null,failSend:false};
  const block = number => ({number:hex(number),hash:blockHash(number),timestamp:hex(WALL/1000),baseFeePerGas:hex(1000000000),transactions:number===101&&s.signed?[s.signed.hash]:[]});
  const fetchImpl = async (_url, options) => {
    const r = JSON.parse(options.body), {method,params} = r; s.requests.push({method,params});
    let result;
    if(method==='eth_chainId')result='0x1';
    else if(method==='eth_getBlockByNumber')result=params[0]==='latest'?block(s.mined?103:100):params[0]==='finalized'?(s.mined?block(102):null):block(Number(BigInt(params[0])));
    else if(method==='eth_getCode')result='0x';
    else if(method==='eth_getTransactionCount')result=hex(s.mined||params[1]==='pending'&&s.pending?1:0);
    else if(method==='eth_getBalance')result=hex(1000000000000000000n);
    else if(method==='eth_estimateGas')result='0x5208';
    else if(method==='eth_maxPriorityFeePerGas')result=hex(2000000000);
    else if(method==='eth_sendRawTransaction'){s.sendCalls++;s.signed=decodeSignedEthereumTransfer(params[0]);s.pending=true;if(s.failSend)throw new Error('PRIVATE_PROVIDER_DETAIL_MUST_NOT_ESCAPE');result=s.signed.hash;}
    else if(method==='eth_getTransactionByHash')result=s.signed?{hash:s.signed.hash,from:s.signed.from,to:s.signed.to,chainId:'0x1',type:'0x2',nonce:hex(s.signed.nonce),value:hex(s.signed.valueWei),gas:hex(s.signed.gasLimit),maxPriorityFeePerGas:hex(s.signed.maxPriorityFeePerGas),maxFeePerGas:hex(s.signed.maxFeePerGas),input:'0x',accessList:[],blockNumber:s.mined?'0x65':null,blockHash:s.mined?blockHash(101):null,transactionIndex:s.mined?'0x0':null}:null;
    else if(method==='eth_getTransactionReceipt')result=s.mined&&s.signed?{transactionHash:s.signed.hash,from:FROM,to:TO,blockNumber:'0x65',blockHash:blockHash(101),transactionIndex:'0x0',status:s.reverted?'0x0':'0x1',type:'0x2',contractAddress:null,logs:[],gasUsed:'0x5208',effectiveGasPrice:hex(3000000000)}:null;
    else throw new Error('Unexpected fake-chain method');
    result=mutate(method,params,result,s.requests.length,s);
    return new Response(JSON.stringify({jsonrpc:'2.0',id:r.id,result}),{headers:{'Content-Type':'application/json'}});
  };
  return {state:s,fetchImpl,wallNow:()=>s.wall,monotonicNow:()=>s.mono,stamp:()=>({wall:s.wall,mono:s.mono})};
}
