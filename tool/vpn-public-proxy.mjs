// SPDX-License-Identifier: Apache-2.0
// Anonymous public catalogue only. No account, payment route or secret relay.
export const VPN_PUBLIC_PLANS_SOURCE='https://api.vpn.defiguru.ai/plans';
export const VPN_PUBLIC_PLANS_SCHEMA='yldx.vpn-public-plans.v1';
const TTL_MS=30_000,DEADLINE_MS=8_000,MAX_BYTES=16_384;
export class VpnPublicReadError extends Error{
  constructor(status,code){super(status===429?'Public VPN plans are busy. Try again later.':status===400?'Unsupported public VPN read.':status===404?'Not found.':status===405?'Only GET is supported.':status===499?'Public VPN read cancelled.':'Public VPN plans are unavailable.');this.status=status;this.code=code;}
}
const fail=(status=502,code='VPN_PLANS_UNAVAILABLE')=>{throw new VpnPublicReadError(status,code);};
function plain(value){if(!value||typeof value!=='object'||Array.isArray(value)||![Object.prototype,null].includes(Object.getPrototypeOf(value)))fail();}
function field(value,key,optional=false){plain(value);const d=Object.getOwnPropertyDescriptor(value,key);if(!d&&optional)return undefined;if(!d||!d.enumerable||!('value'in d))fail();return d.value;}
const integer=(value,min,max)=>{if(!Number.isSafeInteger(value)||value<min||value>max)fail();return value;};
function price(value){
  if(typeof value!=='number'||!Number.isFinite(value)||Object.is(value,-0))fail();
  const raw=String(value);if(!/^(?:0|[1-9][0-9]{0,5})(?:\.[0-9]{1,2})?$/.test(raw))fail();
  const [whole,fraction='']=raw.split('.');return whole+'.'+fraction.padEnd(2,'0');
}
export function sanitizeVpnPublicPlans(value,observedAt){
  integer(observedAt,0,253_402_300_769_999);
  if(field(value,'currency')!=='USD'||typeof field(value,'projective')!=='boolean')fail();
  const raw=field(value,'plans');if(!Array.isArray(raw)||raw.length>24)fail();const seen=new Set(),plans=[];
  for(let i=0;i<raw.length;i++){
    const descriptor=Object.getOwnPropertyDescriptor(raw,String(i));if(!descriptor?.enumerable||!('value'in descriptor))fail();const item=descriptor.value,id=field(item,'id');if(typeof id!=='string'||!/^[a-z][a-z0-9_-]{0,31}$/.test(id)||seen.has(id))fail();seen.add(id);
    plans.push(Object.freeze({id,months:integer(field(item,'months'),1,60),priceUsd:price(field(item,'priceUsd')),maxDevices:integer(field(item,'maxDevices'),1,100)}));
  }
  const inputTrial=field(value,'trial',true);let trial=null;
  if(inputTrial!==undefined&&inputTrial!==null)trial=Object.freeze({days:integer(field(inputTrial,'days'),1,31),maxDevices:integer(field(inputTrial,'maxDevices'),1,100)});
  return Object.freeze({schema:VPN_PUBLIC_PLANS_SCHEMA,source:VPN_PUBLIC_PLANS_SOURCE,observedAt:new Date(observedAt).toISOString(),expiresAt:new Date(observedAt+TTL_MS).toISOString(),currency:'USD',projective:field(value,'projective'),plans:Object.freeze(plans),trial});
}
export function vpnPublicReadRequest(url,method='GET'){
  if(!(url instanceof URL)||url.pathname!=='/api/vpn/plans')fail(404,'VPN_PUBLIC_NOT_FOUND');
  if(method!=='GET')fail(405,'VPN_PUBLIC_METHOD_NOT_ALLOWED');
  if(url.search||url.hash||url.username||url.password)fail(400,'INVALID_VPN_PUBLIC_READ');
  return Object.freeze({kind:'plans'});
}
function request(value){
  try{plain(value);const keys=Reflect.ownKeys(value);if(keys.length!==1||keys[0]!=='kind'||field(value,'kind')!=='plans')fail(400,'INVALID_VPN_PUBLIC_READ');}
  catch(error){if(error instanceof VpnPublicReadError&&error.status===400)throw error;fail(400,'INVALID_VPN_PUBLIC_READ');}
}
async function json(fetchImpl,signal){
  signal.throwIfAborted();
  const response=await fetchImpl(VPN_PUBLIC_PLANS_SOURCE,{method:'GET',headers:{Accept:'application/json'},credentials:'omit',cache:'no-store',redirect:'error',referrerPolicy:'no-referrer',signal});
  signal.throwIfAborted();
  if(!response.ok||response.headers.get('content-type')?.split(';')[0].trim().toLowerCase()!=='application/json'){void response.body?.cancel().catch(()=>{});fail();}
  const length=response.headers.get('content-length');if(length!==null&&(!/^[0-9]+$/.test(length)||Number(length)>MAX_BYTES)){void response.body?.cancel().catch(()=>{});fail();}
  const reader=response.body?.getReader();if(!reader)fail();let bytes=0,text='';const decoder=new TextDecoder('utf-8',{fatal:true});
  try{for(;;){signal.throwIfAborted();const part=await reader.read();signal.throwIfAborted();if(part.done)break;if(!(part.value instanceof Uint8Array))fail();bytes+=part.value.byteLength;if(bytes>MAX_BYTES)fail();text+=decoder.decode(part.value,{stream:true});}text+=decoder.decode();return JSON.parse(text);}
  catch(error){void reader.cancel().catch(()=>{});throw error;}
  finally{try{reader.releaseLock();}catch{}}
}
/** One cache and upstream budget per server process; never caller-controlled. */
export function createVpnPublicProxy({fetchImpl=globalThis.fetch,now=()=>Date.now()}={}){
  let cached=null,active=false,lastAttempt=-Infinity;
  return async function read(input,signal){
    request(input);if(signal?.aborted)fail(499,'VPN_PUBLIC_CANCELLED');
    const time=now();integer(time,0,253_402_300_769_999);
    if(cached&&time>=cached.at&&time<cached.at+TTL_MS)return cached.value;
    if(active||time-lastAttempt<1_000)fail(429,'VPN_PUBLIC_RATE_LIMITED');
    active=true;lastAttempt=time;const controller=new AbortController();let cancelled=false,timer,abort;
    const stopped=new Promise((_,reject)=>{abort=()=>{cancelled=true;controller.abort();reject(new VpnPublicReadError(499,'VPN_PUBLIC_CANCELLED'));};signal?.addEventListener('abort',abort,{once:true});timer=setTimeout(()=>{controller.abort();reject(new VpnPublicReadError(504,'VPN_PUBLIC_TIMEOUT'));},DEADLINE_MS);});
    try{
      const raw=await Promise.race([json(fetchImpl,controller.signal),stopped]);
      if(cancelled||signal?.aborted)fail(499,'VPN_PUBLIC_CANCELLED');const at=now(),value=sanitizeVpnPublicPlans(raw,at);cached={at,value};return value;
    }catch(error){if(error instanceof VpnPublicReadError)throw error;fail();}
    finally{clearTimeout(timer);signal?.removeEventListener('abort',abort);controller.abort();active=false;}
  };
}
