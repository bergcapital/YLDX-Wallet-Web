// SPDX-License-Identifier: Apache-2.0
// Anonymous indexed TON-mainnet jetton balances only. No signing or send route.
export const TON_JETTONS_SOURCE='https://toncenter.com/api/v3/jetton/wallets';
export const TON_JETTONS_SCHEMA='yldx.ton-mainnet-jettons.v1';
const RAW=/^0:[0-9a-f]{64}$/,UPSTREAM_RAW=/^0:[0-9a-fA-F]{64}$/,ZERO='0:'+'0'.repeat(64);
const LIMIT=262144,OUTPUT_LIMIT=65536,TTL=30000,DEADLINE=8000,MAX_BALANCE=(1n<<256n)-1n,MAX_LT=(1n<<64n)-1n;
export class TonJettonsReadError extends Error{
  constructor(status,code){super(status===400?'Unsupported public TON token read.':status===404?'Not found.':status===405?'Only GET is supported.':status===429?'The public TON token reader is busy. Try again later.':status===499?'Public TON token read cancelled.':'Public TON token data is unavailable. No token balance is assumed.');this.status=status;this.code=code;}
}
function fail(status=502,code='TON_JETTONS_UNAVAILABLE'){throw new TonJettonsReadError(status,code);}
function plain(value){if(!value||typeof value!=='object'||Array.isArray(value)||![Object.prototype,null].includes(Object.getPrototypeOf(value)))fail();}
function own(value,key,optional=false){plain(value);const d=Object.getOwnPropertyDescriptor(value,key);if(!d&&optional)return undefined;if(!d?.enumerable||!('value'in d))fail();return d.value;}
function rows(value,max){if(!Array.isArray(value)||value.length>max)fail();const out=[];for(let i=0;i<value.length;i++){const d=Object.getOwnPropertyDescriptor(value,String(i));if(!d?.enumerable||!('value'in d))fail();out.push(d.value);}return out;}
function address(value,upstream=false){if(typeof value!=='string'||!(upstream?UPSTREAM_RAW:RAW).test(value)||value.toLowerCase()===ZERO)fail();return value.toLowerCase();}
function integer(value,max){if(typeof value!=='string'||!/^(?:0|[1-9][0-9]{0,77})$/.test(value)||BigInt(value)>max)fail();return value;}
function time(value){if(!Number.isSafeInteger(value)||value<0||value>253402300769999)fail();return value;}
function safeText(value,max){return typeof value==='string'&&value.length<=max&&value.length>0&&value.trim()===value&&!/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069<>]/u.test(value)&&!/(?:https?|data|javascript|ipfs):|(?:^|\s)www\./i.test(value)?value:null;}
function decimals(value){if(typeof value==='number')return Number.isSafeInteger(value)&&value>=0&&value<=255?value:null;if(typeof value==='string'&&/^(?:0|[1-9][0-9]{0,2})$/.test(value)&&Number(value)<=255)return Number(value);return null;}
const unknownMetadata=()=>Object.freeze({name:null,symbol:null,decimals:null,verified:false});
function metadataIndex(value){
  if(value===undefined)return new Map();plain(value);const keys=Reflect.ownKeys(value);if(keys.length>256)fail();const out=new Map();
  for(const key of keys){if(typeof key!=='string'||!UPSTREAM_RAW.test(key))continue;const canonical=key.toLowerCase();if(out.has(canonical))fail();out.set(canonical,key);}return out;
}
function tokenMetadata(value,index,master){
  const key=index.get(master);if(key===undefined)return unknownMetadata();const info=own(value,key),indexed=own(info,'is_indexed',true);if(indexed!==true)return unknownMetadata();
  const candidates=rows(own(info,'token_info'),8).filter(row=>own(row,'type',true)==='jetton_masters');
  // Ambiguous metadata must not choose a symbol or decimal scale arbitrarily.
  if(candidates.length!==1)return unknownMetadata();const row=candidates[0],extra=own(row,'extra',true);let scale=null;
  if(extra!==undefined&&extra!==null){plain(extra);scale=decimals(own(extra,'decimals',true));}
  return Object.freeze({name:safeText(own(row,'name',true),80),symbol:safeText(own(row,'symbol',true),16),decimals:scale,verified:false});
}
/** Indexer observations are not cryptographic proofs, fiat value or entitlement. */
export function sanitizeTonJettons(value,owner,observedAt){
  const expected=address(owner);time(observedAt);const sourceRows=rows(own(value,'jetton_wallets'),51),metadata=own(value,'metadata',true),index=metadataIndex(metadata),wallets=new Set(),masters=new Set(),jettons=[];
  for(const row of sourceRows){
    const ownerAddress=address(own(row,'owner'),true),walletAddress=address(own(row,'address'),true),masterAddress=address(own(row,'jetton'),true);
    if(ownerAddress!==expected||wallets.has(walletAddress)||masters.has(masterAddress))fail();wallets.add(walletAddress);masters.add(masterAddress);
    const balanceAtomic=integer(own(row,'balance'),MAX_BALANCE),lt=own(row,'last_transaction_lt',true),lastTransactionLt=lt===undefined||lt===null?null:integer(lt,MAX_LT);
    const entry=Object.freeze({walletAddress,masterAddress,ownerAddress,balanceAtomic,lastTransactionLt,metadata:tokenMetadata(metadata,index,masterAddress)});if(jettons.length<50)jettons.push(entry);
  }
  const result=Object.freeze({schema:TON_JETTONS_SCHEMA,network:'-239',address:expected,source:TON_JETTONS_SOURCE,observedAt:new Date(observedAt).toISOString(),expiresAt:new Date(observedAt+TTL).toISOString(),jettons:Object.freeze(jettons),complete:sourceRows.length<51,truncated:sourceRows.length===51});
  if(Buffer.byteLength(JSON.stringify(result),'utf8')>OUTPUT_LIMIT)fail();return result;
}
export function tonJettonsReadRequest(url,method='GET'){
  if(!(url instanceof URL)||url.pathname!=='/api/ton/mainnet/jettons')fail(404,'TON_JETTONS_NOT_FOUND');if(method!=='GET')fail(405,'TON_JETTONS_METHOD_NOT_ALLOWED');
  const keys=[...url.searchParams.keys()],owner=url.searchParams.get('address');if(url.hash||url.username||url.password||keys.length!==1||keys[0]!=='address'||typeof owner!=='string'||!RAW.test(owner)||owner===ZERO)fail(400,'INVALID_TON_JETTONS_READ');
  return Object.freeze({kind:'mainnet-jettons',address:owner});
}
function capability(value){try{plain(value);if(Reflect.ownKeys(value).length!==2||own(value,'kind')!=='mainnet-jettons')fail();return address(own(value,'address'));}catch{fail(400,'INVALID_TON_JETTONS_READ');}}
async function json(fetchImpl,url,signal){
  signal.throwIfAborted();const response=await fetchImpl(url,{method:'GET',headers:{Accept:'application/json'},credentials:'omit',cache:'no-store',redirect:'error',referrerPolicy:'no-referrer',signal});signal.throwIfAborted();
  const length=response.headers.get('content-length');if(!response.ok||response.redirected||response.headers.get('content-type')?.split(';')[0].trim().toLowerCase()!=='application/json'||length!==null&&(!/^\d+$/.test(length)||Number(length)>LIMIT)){void response.body?.cancel().catch(()=>{});if(response.status===429)fail(429,'TON_JETTONS_PROVIDER_BUSY');fail();}
  const reader=response.body?.getReader();if(!reader)fail();const decoder=new TextDecoder('utf-8',{fatal:true});let text='',bytes=0;
  try{for(;;){signal.throwIfAborted();const part=await reader.read();signal.throwIfAborted();if(part.done)break;if(!(part.value instanceof Uint8Array))fail();bytes+=part.value.byteLength;if(bytes>LIMIT)fail();text+=decoder.decode(part.value,{stream:true});}text+=decoder.decode();return JSON.parse(text);}catch(error){void reader.cancel().catch(()=>{});throw error;}finally{try{reader.releaseLock();}catch{}}
}
/** One server instance: bounded owner cache, one active fetch, no anonymous burst. */
export function createTonJettonsProxy({fetchImpl=globalThis.fetch,now=()=>Date.now()}={}){
  const cache=new Map();let active=false,lastAttempt=-Infinity;
  return async function read(input,signal){
    const owner=capability(input);if(signal?.aborted)fail(499,'TON_JETTONS_CANCELLED');const started=time(now());for(const [key,row]of cache)if(started<row.at||started>=row.at+TTL)cache.delete(key);const cached=cache.get(owner);if(cached)return cached.value;
    if(active||started-lastAttempt<1100)fail(429,'TON_JETTONS_RATE_LIMITED');active=true;lastAttempt=started;const controller=new AbortController();let timer,abort;
    const stopped=new Promise((_,reject)=>{abort=()=>{controller.abort();reject(new TonJettonsReadError(499,'TON_JETTONS_CANCELLED'));};signal?.addEventListener('abort',abort,{once:true});timer=setTimeout(()=>{controller.abort();reject(new TonJettonsReadError(504,'TON_JETTONS_TIMEOUT'));},DEADLINE);});
    try{
      const url=new URL(TON_JETTONS_SOURCE);for(const [key,value]of Object.entries({owner_address:owner,exclude_zero_balance:'true',limit:'51',offset:'0'}))url.searchParams.set(key,value);
      const source=await Promise.race([json(fetchImpl,url,controller.signal),stopped]);if(signal?.aborted)fail(499,'TON_JETTONS_CANCELLED');const at=time(now()),value=sanitizeTonJettons(source,owner,at);if(cache.size>=64)cache.delete(cache.keys().next().value);cache.set(owner,{at,value});return value;
    }catch(error){if(error instanceof TonJettonsReadError)throw error;fail();}finally{clearTimeout(timer);signal?.removeEventListener('abort',abort);controller.abort();active=false;}
  };
}
