// SPDX-License-Identifier: Apache-2.0
// Credential-free, fixed-origin indicative prices. No owner address or transaction.
import {types} from 'node:util';

export const ASSET_PRICES_SOURCE='DefiLlama';
export const ASSET_PRICES_SCHEMA='yldx.asset-prices.v1';
export const ASSET_PRICE_MAX_AGE_MS=15*60*1000;
const MAX_ASSETS=60,TTL=30000,MAX_BYTES=131072;
const exact=(v,keys)=>plain(v)&&Object.keys(v).sort().join('|')===[...keys].sort().join('|');
const plain=v=>v!==null&&typeof v==='object'&&!types.isProxy(v)&&!Array.isArray(v)&&[Object.prototype,null].includes(Object.getPrototypeOf(v))&&Reflect.ownKeys(v).every(k=>typeof k==='string'&&Object.getOwnPropertyDescriptor(v,k)?.enumerable===true&&'value'in Object.getOwnPropertyDescriptor(v,k));
export class AssetPricesError extends Error{constructor(status,message){super(message);this.status=status;}}
const invalid=()=>{throw new AssetPricesError(400,'Unsupported asset-price request.');};
const unavailable=()=>{throw new AssetPricesError(502,'Asset prices are unavailable. Values remain unknown.');};
const safe=n=>Number.isSafeInteger(n)&&n>=0&&n<=8640000000000000;
function assetId(v){return typeof v==='string'&&(v==='coingecko:ethereum'||/^(ethereum|base):0x[0-9a-f]{40}$/.test(v)&&!/:0x0{40}$/.test(v));}
function selection(ids){
 if(types.isProxy(ids)||!Array.isArray(ids)||ids.length<1||ids.length>MAX_ASSETS||Reflect.ownKeys(ids).length!==ids.length+1)invalid();
 const values=[];for(let i=0;i<ids.length;i++){const d=Object.getOwnPropertyDescriptor(ids,String(i));if(!d||!('value'in d)||!assetId(d.value)||values.includes(d.value))invalid();values.push(d.value);}
 return Object.freeze(values.sort());
}
export function assetPriceReadRequest(url,method='GET'){
 if(method!=='GET')throw new AssetPricesError(405,'Method not allowed.');
 if(!(url instanceof URL)||url.pathname!=='/api/prices/current'||url.hash||url.href.length>16384||[...url.searchParams.keys()].join('|')!=='assets'||url.searchParams.getAll('assets').length!==1)invalid();
 return Object.freeze({assetIds:selection(url.searchParams.get('assets').split(','))});
}
// Convert the supplier's finite JSON number to a bounded plain decimal. This is
// an indicative feed, never a settlement amount; later quantity math is BigInt.
export function indicativePriceDecimal(value){
 if(typeof value!=='number'||!Number.isFinite(value)||value<1e-18||value>1e12)return null;
 const [base,rawExponent='0']=String(value).toLowerCase().split('e'),exponent=Number(rawExponent);
 const [whole,fraction='']=base.split('.');let digits=whole+fraction,scale=fraction.length-exponent;
 if(scale<0){digits+='0'.repeat(-scale);scale=0;}
 if(scale>18)return null;
 digits=digits.replace(/^0+(?=\d)/,'');const padded=digits.padStart(scale+1,'0');
 let result=scale?padded.slice(0,-scale)+'.'+padded.slice(-scale):padded;
 result=result.replace(/(\.\d*?)0+$/,'$1').replace(/\.$/,'');return result;
}
/** Only explicit requested contracts, known chain slugs and fresh trusted prices. */
export function normalizeAssetPrices(payload,requested,at){
 const ids=selection(requested);if(!safe(at)||!exact(payload,['coins'])||!plain(payload.coins)||Object.keys(payload.coins).length>MAX_ASSETS)unavailable();
 if(Object.keys(payload.coins).some(k=>!ids.includes(k)))unavailable();
 const prices=[],missing=[];let expiresAt=at+TTL;if(!safe(expiresAt))unavailable();
 for(const key of ids){
  const row=Object.getOwnPropertyDescriptor(payload.coins,key)?.value;
  if(row===undefined){missing.push(key);continue;}
  if(!plain(row)){missing.push(key);continue;}
  const value=indicativePriceDecimal(row.price),timestamp=safe(row.timestamp)?row.timestamp*1000:NaN;
  const decimals=key==='coingecko:ethereum'?(row.decimals===undefined?null:row.decimals):row.decimals;
  if(value===null||!safe(row.timestamp)||!safe(timestamp)||timestamp>at+30000||at-timestamp>=ASSET_PRICE_MAX_AGE_MS||typeof row.confidence!=='number'||!Number.isFinite(row.confidence)||row.confidence<0.9||row.confidence>1||!(decimals===null&&key==='coingecko:ethereum'||Number.isInteger(decimals)&&decimals>=0&&decimals<=36)||key==='coingecko:ethereum'&&decimals!==null&&decimals!==18){
   missing.push(key);continue;
  }
  expiresAt=Math.min(expiresAt,timestamp+ASSET_PRICE_MAX_AGE_MS);
  prices.push(Object.freeze({assetId:key,priceUsd:value,timestamp,confidence:row.confidence,decimals}));
 }
 if(expiresAt<=at)unavailable();
 return Object.freeze({schema:ASSET_PRICES_SCHEMA,source:ASSET_PRICES_SOURCE,currency:'USD',observedAt:at,expiresAt,prices:Object.freeze(prices),missing:Object.freeze(missing)});
}
function strictJson(bytes){
 const raw=new TextDecoder('utf-8',{fatal:true}).decode(bytes),parsed=JSON.parse(raw),stack=[];let containers=0;
 for(let i=0;i<raw.length;i++){
  const c=raw[i];
  if(c==='"'){
   const start=i++;for(;i<raw.length;i++){if(raw[i]==='\\'){i++;continue;}if(raw[i]==='"')break;}
   const text=JSON.parse(raw.slice(start,i+1));if(!text.isWellFormed())unavailable();let next=i+1;while(next<raw.length&&/\s/.test(raw[next]))next++;
   if(raw[next]===':'){const keys=stack.at(-1);if(!(keys instanceof Set)||keys.has(text))unavailable();keys.add(text);}
  }else if(c==='{'||c==='['){if(++containers>1024||stack.length>=8)unavailable();stack.push(c==='{'?new Set():null);}
  else if(c==='}'||c===']')stack.pop();
 }
 return parsed;
}
/** Inert factory; fixed GET origin, no retries, bounded cache and one live read. */
export function createAssetPricesProxy({fetchImpl=globalThis.fetch,now=()=>Date.now(),timeoutMs=8000}={}){
 if(typeof fetchImpl!=='function'||typeof now!=='function'||!Number.isInteger(timeoutMs)||timeoutMs<10||timeoutMs>12000)throw new Error('ASSET_PRICE_CONFIGURATION_REQUIRED');
 const cache=new Map();let active=false,lastAt=-Infinity,lastClock=-1;
 const clock=()=>{let t;try{t=now();}catch{unavailable();}if(!safe(t)||t<lastClock)unavailable();lastClock=t;return t;};
 return async function read(request,signal){
  if(!exact(request,['assetIds'])||signal!==undefined&&!(signal instanceof AbortSignal))invalid();const ids=selection(request.assetIds),key=ids.join(','),at=clock();signal?.throwIfAborted();
  for(const [k,v]of cache)if(v.expiresAt<=at)cache.delete(k);
  const previous=cache.get(key);if(previous&&previous.expiresAt>at)return previous;
  if(active||at-lastAt<1000)throw new AssetPricesError(429,'Asset prices were requested recently. Try again later.');
  const controller=new AbortController(),abort=()=>controller.abort();signal?.addEventListener('abort',abort,{once:true});if(signal?.aborted)controller.abort();active=true;lastAt=at;let timer;
  const pending=(async()=>{
   try{
    const response=await fetchImpl('https://coins.llama.fi/prices/current/'+key,{method:'GET',headers:{Accept:'application/json'},credentials:'omit',redirect:'error',signal:controller.signal});
    controller.signal.throwIfAborted();if(response.status===429)throw new AssetPricesError(429,'The price provider is busy. Try again later.');
    if(response.status!==200||response.redirected||!/^application\/json(?:\s*;|$)/i.test(response.headers?.get?.('content-type')||''))unavailable();
    const length=response.headers.get('content-length');if(length!==null&&(!/^\d+$/.test(length)||Number(length)>MAX_BYTES))unavailable();
    const reader=response.body?.getReader?.();if(!reader)unavailable();let count=0;const chunks=[];
    try{
     while(true){controller.signal.throwIfAborted();const {done,value}=await reader.read();controller.signal.throwIfAborted();if(done)break;count+=value.byteLength;if(count>MAX_BYTES)unavailable();chunks.push(Buffer.from(value));}
     const parsed=strictJson(Buffer.concat(chunks));controller.signal.throwIfAborted();const value=normalizeAssetPrices(parsed,ids,clock());if(cache.size>=64)cache.delete(cache.keys().next().value);cache.set(key,value);return value;
    }finally{void reader.cancel().catch(()=>{});}
   }finally{active=false;}
  })();
  // Keep the upstream slot occupied until an injected fetch that ignores abort
  // actually settles. A timeout cannot create unlimited detached requests.
  try{return await Promise.race([pending,new Promise((_,reject)=>{timer=setTimeout(()=>{controller.abort();reject(new AssetPricesError(502,'Asset prices are unavailable. Values remain unknown.'));},timeoutMs);})]);}
  catch(error){
   // A trusted fetch port may accidentally throw our exported error class.
   // Admit only the exact locally authored public busy messages, never its text.
   const status=error!==null&&typeof error==='object'&&!types.isProxy(error)?Object.getOwnPropertyDescriptor(error,'status')?.value:null;
   const message=error!==null&&typeof error==='object'&&!types.isProxy(error)?Object.getOwnPropertyDescriptor(error,'message')?.value:null;
   if(status===429&&['Asset prices were requested recently. Try again later.','The price provider is busy. Try again later.'].includes(message))throw new AssetPricesError(429,message);
   unavailable();
  }
  finally{clearTimeout(timer);controller.abort();signal?.removeEventListener('abort',abort);}
 };
}
