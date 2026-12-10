// SPDX-License-Identifier: Apache-2.0
import {network,publicAddress,quantity,hash,word,addressWord,precision,abiAddress,tokenPage,transactionPage,poolYield,lpComposition,label} from './watch-domain.mjs';
const MAX_BODY=1024*1024;
export async function boundedJson(response,limit=MAX_BODY){
  if(!response.ok)throw new Error(response.status===429?'The public data service is busy. Try again later.':'Public data is unavailable ('+response.status+').');
  if(!response.headers.get('content-type')?.toLowerCase().includes('application/json'))throw new Error('The data provider did not return JSON.');
  const length=response.headers.get('content-length');if(length&&(!/^\d+$/.test(length)||Number(length)>limit))throw new Error('Data response exceeds supported limits.');
  if(!response.body?.getReader)throw new Error('Streaming responses are unavailable.');
  const reader=response.body.getReader(),parts=[];let total=0;
  try{for(;;){const {done,value}=await reader.read();if(done)break;total+=value.byteLength;if(total>limit)throw new Error('Data response exceeds supported limits.');parts.push(value);}}catch(e){await reader.cancel().catch(()=>{});throw e;}
  const bytes=new Uint8Array(total);let offset=0;for(const p of parts){bytes.set(p,offset);offset+=p.length;}
  try{return JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes));}catch{throw new Error('The provider returned malformed JSON.');}
}
export class WatchRepository{
  constructor({fetchImpl=globalThis.fetch,timeoutMs=14000}={}){this.fetch=fetchImpl.bind(globalThis);this.timeoutMs=timeoutMs;this.rpcId=0;}
  async request(path,{signal,body,limit=MAX_BODY}={}){
    const timeout=AbortSignal.timeout(this.timeoutMs),combined=signal?AbortSignal.any([signal,timeout]):timeout;
    try{return await boundedJson(await this.fetch(path,{method:body?'POST':'GET',credentials:'omit',cache:'no-store',redirect:'error',referrerPolicy:'no-referrer',signal:combined,headers:body?{'Content-Type':'application/json'}:{Accept:'application/json'},...(body?{body:JSON.stringify(body)}:{})}),limit);}catch(e){if(signal?.aborted)throw new DOMException('Search cancelled.','AbortError');if(timeout.aborted)throw new Error('The public data service timed out. Try again later.');throw e;}
  }
  async rpc(key,method,params,signal){network(key);const id=++this.rpcId;const p=await this.request('/api/watch/'+key+'/rpc',{signal,body:{jsonrpc:'2.0',id,method,params},limit:131072});if(p?.id!==id||p.jsonrpc!=='2.0'||p.error||!Object.hasOwn(p,'result'))throw new Error('The public RPC cannot complete this read.');return p.result;}
  async context(key,signal){const n=network(key);if(quantity(await this.rpc(key,'eth_chainId',[],signal))!==BigInt(n.id))throw new Error('The RPC returned the wrong network.');const tag='0x'+quantity(await this.rpc(key,'eth_blockNumber',[],signal)).toString(16);const block=await this.rpc(key,'eth_getBlockByNumber',[tag,false],signal);if(!block||quantity(block.number)!==quantity(tag))throw new Error('Canonical block unavailable.');return {tag,hash:hash(block.hash)};}
  async unchanged(key,context,signal){const block=await this.rpc(key,'eth_getBlockByNumber',[context.tag,false],signal);if(!block||hash(block.hash)!==context.hash||quantity(block.number)!==quantity(context.tag))throw new Error('The observed block changed. Search again.');}
  async balance(key,owner,signal){owner=publicAddress(owner);const context=await this.context(key,signal),amount=quantity(await this.rpc(key,'eth_getBalance',[owner,context.tag],signal)).toString();await this.unchanged(key,context,signal);return {...context,amount};}
  async page(key,owner,kind,cursor,signal){network(key);owner=publicAddress(owner);if(!['tokens','transactions'].includes(kind))throw new Error('Unsupported observation.');if(cursor&&(typeof cursor!=='string'||cursor.length>3000))throw new Error('Unsupported page cursor.');const query=new URLSearchParams({address:owner});if(cursor)query.set('cursor',cursor);const payload=await this.request('/api/watch/'+key+'/'+kind+'?'+query,{signal});return kind==='tokens'?tokenPage(payload,key):transactionPage(payload,key,owner);}
  async inspect(key,owner,contract,signal){
    const n=network(key);owner=publicAddress(owner);contract=publicAddress(contract);const context=await this.context(key,signal);
    const call=(to,data)=>this.rpc(key,'eth_call',[{to,data},context.tag],signal);
    const code=await this.rpc(key,'eth_getCode',[contract,context.tag],signal);if(typeof code!=='string'||!/^0x(?:[0-9a-fA-F]{2}){1,65536}$/.test(code))throw new Error('No supported contract code at this address.');
    const decimals=precision(Number(word(await call(contract,'0x313ce567')))),amount=word(await call(contract,'0x70a08231'+abiAddress(owner))).toString();
    let lp=null,lpReason='Not verified as a supported Uniswap v2 LP. Other protocols and NFT positions are outside current coverage.';
    try{
      const factory=addressWord(await call(contract,'0xc45a0155'));
      if(factory!==n.factory)throw new Error('Unrecognized factory.');
      const token0=addressWord(await call(contract,'0x0dfe1681')),token1=addressWord(await call(contract,'0xd21220a7'));
      if(token0>=token1)throw new Error('Invalid underlying ordering.');
      if(addressWord(await call(factory,'0xe6a43905'+abiAddress(token0)+abiAddress(token1)))!==contract)throw new Error('Factory pair differs.');
      const supply=word(await call(contract,'0x18160ddd'));if(supply===0n||BigInt(amount)>supply||decimals!==18)throw new Error('Contradictory LP balance, decimals or supply.');
      const reserves=await call(contract,'0x0902f1ac');if(typeof reserves!=='string'||!/^0x[0-9a-fA-F]{192}$/.test(reserves))throw new Error('Unsupported reserve data.');
      const r0=BigInt('0x'+reserves.slice(2,66)),r1=BigInt('0x'+reserves.slice(66,130)),ts=BigInt('0x'+reserves.slice(130));if(r0>=(1n<<112n)||r1>=(1n<<112n)||ts>=(1n<<32n))throw new Error('Invalid reserves.');
      lp={verified:true,protocol:'Uniswap v2',factory,token0,token1,totalSupply:supply.toString(),reserve0:r0.toString(),reserve1:r1.toString(),block:context.tag,blockHash:context.hash};
      lpReason='Canonical Uniswap v2 factory registration verified at this block. This does not audit the underlying tokens or value.';
    }catch(e){if(signal?.aborted)throw e;}
    if(lp){
      // Metadata is optional and cannot undo the canonical pair/reserve check.
      // Both bounded reads use the same block as balance, supply and reserves.
      const underlyingDecimals=[];
      for(const token of [lp.token0,lp.token1]){
        try{
          const value=word(await call(token,'0x313ce567'));
          if(value>36n)throw new Error('Unsupported underlying decimals.');
          underlyingDecimals.push(precision(Number(value)));
        }catch(e){if(signal?.aborted)throw e;underlyingDecimals.push(null);}
      }
      lp={...lp,composition:lpComposition(key,amount,lp,underlyingDecimals)};
    }
    await this.unchanged(key,context,signal);
    return {network:key,contract,amount,decimals,name:'Contract '+contract.slice(0,10)+'…',symbol:lp?'UNI-V2':'ERC20',verified:true,lp,lpReason,block:context.tag,blockHash:context.hash};
  }
  async yield(key,lp,signal){
    const n=network(key);if(key==='sepolia'||!lp?.verified||lp.factory!==n.factory||lp.protocol!=='Uniswap v2')return {apy:null,reason:'APY is unavailable for this unverified or testnet position.'};
    const token0=publicAddress(lp.token0),token1=publicAddress(lp.token1);if(token0>=token1)throw new Error('Invalid canonical underlying pair.');
    const query=new URLSearchParams({network:key,token0,token1});
    const payload=await this.request('/api/watch/yields?'+query,{signal,limit:8192});
    if(!Array.isArray(payload?.data)||payload.data.length>2||typeof payload.ambiguous!=='boolean'||typeof payload.providerFetchedAt!=='string'||payload.providerFetchedAt.length>32||!Number.isFinite(Date.parse(payload.providerFetchedAt))||!Number.isInteger(payload.cacheAgeSeconds)||payload.cacheAgeSeconds<0||payload.cacheAgeSeconds>300)throw new Error('The provider pool observation metadata is unavailable.');
    const value=payload.ambiguous?{apy:null,reason:'Multiple provider pools match this pair; no estimate is selected.'}:poolYield(payload,key,lp);
    return {...value,providerFetchedAt:payload.providerFetchedAt,cacheAgeSeconds:payload.cacheAgeSeconds,observedAt:new Date().toISOString()};
  }
}
