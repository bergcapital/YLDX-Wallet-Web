// SPDX-License-Identifier: Apache-2.0
// Fixed-host public balances (mainnet/testnet) and chain-bound trace reads. No send endpoint.
import {setTimeout as delay} from 'node:timers/promises';
const RAW=/^0:[0-9a-f]{64}$/;
const HASH=/^[0-9a-f]{64}$/;
export class TonReadError extends Error{constructor(status,message){super(message);this.status=status;}}
const unavailable=()=>{throw new TonReadError(502,'TON data is unavailable. No receipt is confirmed.');};
const invalid=()=>{throw new TonReadError(400,'Unsupported TON read.');};
function exactQuery(url,keys){if([...url.searchParams.keys()].some(k=>!keys.includes(k))||keys.some(k=>url.searchParams.getAll(k).length!==1))invalid();}
export function tonReadRequest(url){
  if(url.pathname==='/api/ton/testnet/balance'||url.pathname==='/api/ton/mainnet/balance'){
    exactQuery(url,['address']);const address=url.searchParams.get('address');if(!RAW.test(address)||address==='0:'+'0'.repeat(64))invalid();return {kind:url.pathname.includes('/mainnet/')?'mainnet-balance':'balance',address};
  }
  if(url.pathname==='/api/ton/testnet/trace'||url.pathname==='/api/ton/mainnet/trace'){
    exactQuery(url,['messageHash']);const messageHash=url.searchParams.get('messageHash');if(!HASH.test(messageHash))invalid();return {kind:url.pathname.includes('/mainnet/')?'mainnet-trace':'trace',messageHash};
  }
  throw new TonReadError(404,'Not found.');
}
async function json(fetchImpl,url,signal,limit){
  const response=await fetchImpl(url,{method:'GET',headers:{Accept:'application/json'},credentials:'omit',redirect:'error',signal});
  if(response.status===429)throw new TonReadError(429,'The TON testnet provider is busy. Try again later.');
  if(response.status===404)throw new TonReadError(404,'No indexed TON testnet trace is available. The operation remains unconfirmed.');
  if(!response.ok||response.headers.get('content-type')?.split(';')[0].trim().toLowerCase()!=='application/json')unavailable();
  const length=response.headers.get('content-length');if(length&&(!/^\d+$/.test(length)||Number(length)>limit))unavailable();
  const reader=response.body?.getReader();if(!reader)unavailable();let size=0;const chunks=[];
  try{for(;;){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>limit)unavailable();chunks.push(value);}}
  catch(error){await reader.cancel().catch(()=>{});throw error;}
  try{return JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(Buffer.concat(chunks)));}catch{unavailable();}
}
function block(value){
  if(typeof value!=='string')unavailable();
  const match=/^\(0,([0-9a-fA-F]{16}),([1-9][0-9]{0,9})\)$/.exec(value);if(!match)unavailable();
  const seqno=Number(match[2]);if(!Number.isSafeInteger(seqno))unavailable();return {workchain:0,shard:match[1].toLowerCase(),seqno};
}
const blockKey=id=>`(${id.workchain},${id.shard},${id.seqno})`;
export function sanitizeTonTrace(value){
  let count=0;const blocks=new Map();
  function node(input,depth){
    if(++count>16||depth>4||!input||typeof input!=='object'||Array.isArray(input)||input.emulated!==false)unavailable();
    const children=input.children===undefined?[]:input.children;if(!Array.isArray(children)||children.length>16)unavailable();
    const tx=input.transaction;if(!tx||typeof tx!=='object'||typeof tx.raw!=='string'||tx.raw.length<22||tx.raw.length>128*1024||! /^(?:[0-9a-fA-F]{2})+$/.test(tx.raw)||typeof tx.hash!=='string'||!HASH.test(tx.hash)||typeof tx.account?.address!=='string'||!RAW.test(tx.account.address))unavailable();
    const id=block(tx.block);blocks.set(blockKey(id),id);
    return {emulated:false,transaction:{raw:tx.raw,hash:tx.hash,account:{address:tx.account.address},block:id},children:children.map(child=>node(child,depth+1))};
  }
  const trace=node(value,0);return {trace,blocks:[...blocks.values()]};
}
export function sanitizeTonHeader(value,expected,chain=-3){
  if(!value||value.workchain_id!==0||typeof value.shard!=='string'||! /^[0-9a-fA-F]{16}$/.test(value.shard)||!Number.isSafeInteger(value.seqno)||value.seqno<1||![-3,-239].includes(chain)||value.global_id!==chain)unavailable();
  const id={workchain:value.workchain_id,shard:value.shard.toLowerCase(),seqno:value.seqno};if(blockKey(id)!==blockKey(expected))unavailable();
  return {id,global_id:chain};
}
export function createTonReadProxy({fetchImpl=globalThis.fetch,now=()=>Date.now(),wait=(ms,signal)=>delay(ms,undefined,{signal})}={}){
  const balances=new Map();let balanceAt=-Infinity,balanceActive=false,traceAt=-Infinity,traceActive=false;
  async function tonApi(url,signal,limit){const remaining=4200-(now()-traceAt);if(remaining>0)await wait(remaining,signal);signal?.throwIfAborted();traceAt=now();return json(fetchImpl,url,signal,limit);}
  return async function read(request,signal){
    if(!request||typeof request!=='object'||Array.isArray(request)||![Object.prototype,null].includes(Object.getPrototypeOf(request)))invalid();
    const descriptors=Object.getOwnPropertyDescriptors(request);
    if(Reflect.ownKeys(request).length!==2||Object.values(descriptors).some(d=>!('value' in d)||!d.enumerable)||!descriptors.kind||!['balance','mainnet-balance','trace','mainnet-trace'].includes(descriptors.kind.value))invalid();
    const balanceKind=request.kind==='balance'||request.kind==='mainnet-balance';const key=balanceKind?'address':'messageHash';if(!descriptors[key])invalid();
    if(balanceKind&&(!RAW.test(request.address)||request.address==='0:'+'0'.repeat(64))||!balanceKind&&(typeof request.messageHash!=='string'||!HASH.test(request.messageHash)))invalid();
    const timestamp=now();
    if(balanceKind){
      const cacheKey=request.kind+':'+request.address;
      for(const [key,value]of balances)if(timestamp-value.at>300000)balances.delete(key);
      const cached=balances.get(cacheKey);if(cached&&timestamp-cached.at<2000)return cached.value;
      if(balanceActive||timestamp-balanceAt<1100)throw new TonReadError(429,'The public TON balance provider allows one read per second. Try again later.');
      balanceActive=true;balanceAt=timestamp;
      try{
        const url=new URL(request.kind==='mainnet-balance'?'https://toncenter.com/api/v2/getAddressBalance':'https://testnet.toncenter.com/api/v2/getAddressBalance');url.searchParams.set('address',request.address);
        const data=await json(fetchImpl,url,signal,4096);if(data?.ok!==true||typeof data.result!=='string'||! /^(?:0|[1-9][0-9]{0,35})$/.test(data.result))unavailable();
        if(request.kind==='mainnet-balance'&&BigInt(data.result)>((1n<<64n)-1n))unavailable();
        const value={network:request.kind==='mainnet-balance'?'-239':'-3',address:request.address,nanoTon:data.result};if(balances.size>=64)balances.delete(balances.keys().next().value);balances.set(cacheKey,{at:now(),value});return value;
      }finally{balanceActive=false;}
    }
    const main=request.kind==='mainnet-trace',chain=main?-239:-3;
    const api=main?'https://tonapi.io':'https://testnet.tonapi.io';
    if(traceActive||timestamp-traceAt<4200)throw new TonReadError(429,'A TON trace lookup is already in progress or was requested recently. Try again later.');
    traceActive=true;
    try{
      const raw=await tonApi(new URL(api+'/v2/traces/'+request.messageHash),signal,1024*1024);
      const {trace,blocks}=sanitizeTonTrace(raw);const blockHeaders=[];
      // Narrow verifier supports a sender plus direct recipient only. Reject a
      // complex trace before multiplying public-provider requests.
      if(trace.children.length!==1||trace.children[0].children.length!==0||blocks.length>2)unavailable();
      for(const id of blocks){const header=await tonApi(new URL(api+'/v2/blockchain/blocks/'+encodeURIComponent(blockKey(id))),signal,65536);blockHeaders.push(sanitizeTonHeader(header,id,chain));}
      return {network:String(chain),messageHash:request.messageHash,trace,blockHeaders,fetchedAt:new Date(now()).toISOString()};
    }finally{traceActive=false;}
  };
}
