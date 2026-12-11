// SPDX-License-Identifier: Apache-2.0
// Fixed anonymous sale aggregates only. No private orders, account or payment I/O.
export const CARD_PREORDER_PUBLIC_SCHEMA='yldx.card-preorder-public-sale.v1';
export const CARD_PREORDER_PUBLIC_SOURCE='https://defiguru.ai/api/wallet-card/orders/sale';
const TTL=15_000,DEADLINE=8_000,LIMIT=4096,RAW_SCHEMA='defiguru.wallet-card-sale.v2';
const TOKEN='0x833589fcd6edb6e08f4c7c32d4f71b54bda02913',RECIPIENT='0xa6e9fe50150c5f51acab892e0089ef49eccb5cd7';
export class CardPreorderPublicReadError extends Error{constructor(status,code){super(status===429?'Public preorder information is busy. Try again later.':status===400?'Unsupported public preorder read.':status===404?'Not found.':status===405?'Only GET is supported.':status===499?'Public preorder read cancelled.':'Public preorder information is unavailable.');this.status=status;this.code=code;}}
const fail=(status=502,code='PUBLIC_CARD_PREORDER_UNAVAILABLE')=>{throw new CardPreorderPublicReadError(status,code);};
function exact(value,keys){if(!value||typeof value!=='object'||Array.isArray(value)||![Object.prototype,null].includes(Object.getPrototypeOf(value))||Reflect.ownKeys(value).length!==keys.length)fail();for(const key of Reflect.ownKeys(value)){const d=Object.getOwnPropertyDescriptor(value,key);if(typeof key!=='string'||!keys.includes(key)||!d?.enumerable||!('value'in d))fail();}}
const address=(value,wanted)=>typeof value==='string'&&/^0x[0-9a-fA-F]{40}$/.test(value)&&value.toLowerCase()===wanted;
const counter=value=>Number.isSafeInteger(value)&&!Object.is(value,-0)&&value>=0&&value<=1_000_000;
function price(value){if(typeof value!=='number'||!Number.isFinite(value)||Object.is(value,-0)||value<=0)fail();const raw=String(value);if(!/^(?:0|[1-9][0-9]{0,5})(?:\.[0-9]{1,2})?$/.test(raw))fail();const [whole,fraction='']=raw.split('.');return whole+'.'+fraction.padEnd(2,'0');}
export function sanitizeCardPreorderPublicSale(value,observedAt){
  const keys=['schema','chainId','paymentToken','recipient','launchTarget','status','customArtworkEnabled','paidCards','uniqueBuyers','firstTierRemaining','nextPriceUsd'];
  // The canonical unavailable response omits finality and disables custom artwork.
  exact(value,Object.hasOwn(value??{},'finality')?[...keys,'finality']:keys);
  if(!Number.isSafeInteger(observedAt)||observedAt<0||observedAt>253_402_300_784_999||value.schema!==RAW_SCHEMA||value.chainId!==8453||!address(value.paymentToken,TOKEN)||!address(value.recipient,RECIPIENT)||value.launchTarget!==200||!['ready','unavailable'].includes(value.status))fail();
  let launchTarget=null,paidCards=null,uniqueBuyers=null,firstTierRemaining=null,nextPriceUsd=null,finality=null;
  if(value.status==='ready'){
    if(!counter(value.paidCards)||!counter(value.uniqueBuyers)||!counter(value.firstTierRemaining)||value.uniqueBuyers>value.paidCards||(value.paidCards===0)!==(value.uniqueBuyers===0)||value.firstTierRemaining>value.launchTarget||value.customArtworkEnabled!==true||value.finality!=='safe')fail();
    launchTarget=value.launchTarget;paidCards=value.paidCards;uniqueBuyers=value.uniqueBuyers;firstTierRemaining=value.firstTierRemaining;nextPriceUsd=price(value.nextPriceUsd);finality='safe';
  }else if(value.customArtworkEnabled!==false||['paidCards','uniqueBuyers','firstTierRemaining','nextPriceUsd'].some(key=>value[key]!==null)||Object.hasOwn(value,'finality')&&value.finality!==null)fail();
  const clean=Object.freeze({schema:CARD_PREORDER_PUBLIC_SCHEMA,source:CARD_PREORDER_PUBLIC_SOURCE,observedAt:new Date(observedAt).toISOString(),expiresAt:new Date(observedAt+TTL).toISOString(),status:value.status,launchTarget,paidCards,uniqueBuyers,firstTierRemaining,nextPriceUsd,customArtworkEnabled:value.status==='ready',finality,quote:false,purchaseEnabled:false});if(Buffer.byteLength(JSON.stringify(clean),'utf8')>LIMIT)fail();return clean;
}
export function cardPreorderPublicReadRequest(url,method='GET'){
  if(!(url instanceof URL)||!['http:','https:'].includes(url.protocol)||url.pathname!=='/api/cards/preorders/sale')fail(404,'PUBLIC_CARD_PREORDER_NOT_FOUND');if(method!=='GET')fail(405,'PUBLIC_CARD_PREORDER_METHOD_NOT_ALLOWED');if(url.search||url.hash||url.username||url.password)fail(400,'INVALID_PUBLIC_CARD_PREORDER_READ');return Object.freeze({kind:'sale'});
}
function request(value){try{exact(value,['kind']);if(value.kind!=='sale')fail();}catch{fail(400,'INVALID_PUBLIC_CARD_PREORDER_READ');}}
async function readJson(fetchImpl,signal){
  signal.throwIfAborted();const response=await fetchImpl(CARD_PREORDER_PUBLIC_SOURCE,{method:'GET',headers:{Accept:'application/json'},credentials:'omit',cache:'no-store',redirect:'error',referrerPolicy:'no-referrer',signal});signal.throwIfAborted();
  const length=response.headers.get('content-length');if(!response.ok||response.redirected||response.headers.get('content-type')?.split(';')[0].trim().toLowerCase()!=='application/json'||length!==null&&(!/^\d+$/.test(length)||Number(length)>LIMIT)){void response.body?.cancel().catch(()=>{});fail();}const reader=response.body?.getReader();if(!reader)fail();const decoder=new TextDecoder('utf-8',{fatal:true});let text='',bytes=0;
  try{for(;;){signal.throwIfAborted();const part=await reader.read();signal.throwIfAborted();if(part.done)break;if(!(part.value instanceof Uint8Array))fail();bytes+=part.value.byteLength;if(bytes>LIMIT)fail();text+=decoder.decode(part.value,{stream:true});}text+=decoder.decode();return JSON.parse(text);}catch(error){void reader.cancel().catch(()=>{});throw error;}finally{try{reader.releaseLock();}catch{}}
}
/** Process-wide 15-second observation cache and one-second upstream attempt budget. */
export function createCardPreorderPublicProxy({fetchImpl=globalThis.fetch,now=()=>Date.now()}={}){
  let active=false,lastAttempt=-Infinity,cached=null;
  return async function read(input,signal){
    request(input);if(signal?.aborted)fail(499,'PUBLIC_CARD_PREORDER_CANCELLED');const time=now();if(!Number.isSafeInteger(time)||time<0)fail();if(cached&&time>=cached.at&&time<cached.at+TTL)return cached.value;if(active||time-lastAttempt<1000)fail(429,'PUBLIC_CARD_PREORDER_RATE_LIMITED');active=true;lastAttempt=time;const controller=new AbortController();let timer,abort;
    const stopped=new Promise((_,reject)=>{abort=()=>{controller.abort();reject(new CardPreorderPublicReadError(499,'PUBLIC_CARD_PREORDER_CANCELLED'));};signal?.addEventListener('abort',abort,{once:true});timer=setTimeout(()=>{controller.abort();reject(new CardPreorderPublicReadError(504,'PUBLIC_CARD_PREORDER_TIMEOUT'));},DEADLINE);});
    try{const raw=await Promise.race([readJson(fetchImpl,controller.signal),stopped]);if(signal?.aborted)fail(499,'PUBLIC_CARD_PREORDER_CANCELLED');const at=now(),value=sanitizeCardPreorderPublicSale(raw,at);cached={at,value};return value;}catch(error){if(error instanceof CardPreorderPublicReadError)throw error;fail();}finally{clearTimeout(timer);signal?.removeEventListener('abort',abort);controller.abort();active=false;}
  };
}
