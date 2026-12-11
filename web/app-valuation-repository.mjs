// SPDX-License-Identifier: Apache-2.0
// Same-origin public price reads only. Wallet addresses and account credentials
// never form part of this request.
const PATH='/api/prices/current',MAX_BODY=65536,ID=/^(?:coingecko:ethereum|(?:ethereum|base):0x[0-9a-f]{40})$/;
const aborted=signal=>{if(signal?.aborted)throw new DOMException('Price read cancelled.','AbortError');};
async function json(response,signal){
 if(!response?.ok||!/^application\/json(?:\s*;|$)/i.test(response.headers?.get('content-type')??''))throw new Error('PRICE_SERVICE_UNAVAILABLE');
 const length=response.headers.get('content-length');if(length!==null&&(!/^\d+$/.test(length)||Number(length)>MAX_BODY))throw new Error('PRICE_RESPONSE_LIMIT');
 if(!response.body?.getReader)throw new Error('PRICE_STREAM_REQUIRED');
 const reader=response.body.getReader(),parts=[];let total=0;
 const cancel=()=>{void reader.cancel().catch(()=>{});};signal.addEventListener('abort',cancel,{once:true});
 try{
  for(;;){aborted(signal);const {done,value}=await reader.read();aborted(signal);if(done)break;if(!(value instanceof Uint8Array)||total+value.byteLength>MAX_BODY)throw new Error('PRICE_RESPONSE_LIMIT');parts.push(value);total+=value.byteLength;}
  const body=new Uint8Array(total);let offset=0;for(const part of parts){body.set(part,offset);offset+=part.byteLength;}
  try{return JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(body));}catch{throw new Error('PRICE_JSON_INVALID');}
 }catch(error){cancel();throw error;}finally{signal.removeEventListener('abort',cancel);}
}
export class AssetPriceRepository{
 constructor({fetchImpl=globalThis.fetch,timeoutMs=8000}={}){
  if(typeof fetchImpl!=='function'||!Number.isInteger(timeoutMs)||timeoutMs<1||timeoutMs>15000)throw new Error('PRICE_CONFIGURATION_REQUIRED');this.fetch=fetchImpl;this.timeoutMs=timeoutMs;
 }
 async current(assetIds,{signal}={}){
  if(!Array.isArray(assetIds)||assetIds.length===0||assetIds.length>60||assetIds.some(id=>typeof id!=='string'||!ID.test(id)||/:0x0{40}$/.test(id))||new Set(assetIds).size!==assetIds.length)throw new Error('PRICE_ASSET_IDS_REQUIRED');
  aborted(signal);const ids=[...assetIds].sort(),controller=new AbortController();let timeout=false,timer,abortListener;
  const externalAbort=()=>controller.abort();signal?.addEventListener('abort',externalAbort,{once:true});
  const interrupted=new Promise((_,reject)=>{abortListener=()=>reject(new DOMException('Price read cancelled.','AbortError'));controller.signal.addEventListener('abort',abortListener,{once:true});});
  timer=setTimeout(()=>{timeout=true;controller.abort();},this.timeoutMs);
  try{
   const request=(async()=>{const response=await this.fetch(PATH+'?assets='+encodeURIComponent(ids.join(',')),{method:'GET',credentials:'omit',cache:'no-store',redirect:'error',referrerPolicy:'no-referrer',headers:{Accept:'application/json'},signal:controller.signal});aborted(controller.signal);const value=await json(response,controller.signal);aborted(controller.signal);return value;})();
   const value=await Promise.race([request,interrupted]);aborted(signal);return value;
  }catch(error){aborted(signal);if(timeout)throw new Error('PRICE_TIMEOUT');throw error;}
  finally{clearTimeout(timer);signal?.removeEventListener('abort',externalAbort);controller.signal.removeEventListener('abort',abortListener);}
 }
}
