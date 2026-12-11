// SPDX-License-Identifier: Apache-2.0
// Anonymous indexed TON-mainnet account history only. No signing or send route.
export const TON_TRANSACTIONS_SOURCE='https://toncenter.com/api/v3/transactions';
export const TON_TRANSACTIONS_SCHEMA='yldx.ton-mainnet-transactions.v1';
const RAW=/^0:[0-9a-f]{64}$/,UPSTREAM_RAW=/^0:[0-9a-fA-F]{64}$/,ZERO='0:'+'0'.repeat(64);
const LIMIT=262144,OUTPUT_LIMIT=16384,TTL=30000,DEADLINE=8000,MAX_COINS=(1n<<120n)-1n,MAX_LT=(1n<<64n)-1n;
export class TonTransactionsReadError extends Error{
  constructor(status,code){super(status===400?'Unsupported public TON history read.':status===404?'Not found.':status===405?'Only GET is supported.':status===429?'The public TON history reader is busy. Try again later.':status===499?'Public TON history read cancelled.':'Public TON history is unavailable. No transaction outcome is assumed.');this.status=status;this.code=code;}
}
function fail(status=502,code='TON_TRANSACTIONS_UNAVAILABLE'){throw new TonTransactionsReadError(status,code);}
function plain(value){if(!value||typeof value!=='object'||Array.isArray(value)||![Object.prototype,null].includes(Object.getPrototypeOf(value)))fail();}
function own(value,key,optional=false){plain(value);const d=Object.getOwnPropertyDescriptor(value,key);if(!d&&optional)return undefined;if(!d?.enumerable||!('value'in d))fail();return d.value;}
function rows(value,max){if(!Array.isArray(value)||value.length>max)fail();const out=[];for(let i=0;i<value.length;i++){const d=Object.getOwnPropertyDescriptor(value,String(i));if(!d?.enumerable||!('value'in d))fail();out.push(d.value);}return out;}
function address(value,upstream=false){if(typeof value!=='string'||!(upstream?UPSTREAM_RAW:RAW).test(value)||value.toLowerCase()===ZERO)fail();return value.toLowerCase();}
function integer(value,max){if(typeof value!=='string'||!/^(?:0|[1-9][0-9]{0,38})$/.test(value)||BigInt(value)>max)fail();return value;}
function time(value){if(!Number.isSafeInteger(value)||value<0||value>253402300769999)fail();return value;}
function hash(value){if(typeof value!=='string')fail();if(/^[0-9a-fA-F]{64}$/.test(value))return value.toLowerCase();if(!/^[A-Za-z0-9+/]{43}=$/.test(value))fail();const bytes=Buffer.from(value,'base64');if(bytes.length!==32||bytes.toString('base64')!==value)fail();return bytes.toString('hex');}
/** An indexer row is not a receipt, settlement, delivery, balance change or profit. */
export function sanitizeTonTransactions(value,owner,observedAt){
  const expected=address(owner);time(observedAt);const sourceRows=rows(own(value,'transactions'),21),hashes=new Set(),transactions=[];let previous=null;
  for(const row of sourceRows){
    if(address(own(row,'account'),true)!==expected||own(row,'emulated')!==false)fail();
    const id=hash(own(row,'hash')),logicalTime=integer(own(row,'lt'),MAX_LT),timestamp=own(row,'now'),totalFeesNano=integer(own(row,'total_fees'),MAX_COINS);
    if(hashes.has(id)||previous!==null&&BigInt(logicalTime)>=previous||!Number.isSafeInteger(timestamp)||timestamp<0||timestamp>4294967295||timestamp>Math.floor(observedAt/1000)+300)fail();hashes.add(id);previous=BigInt(logicalTime);
    const description=own(row,'description',true);let aborted=null;if(description!==undefined&&description!==null){const flag=own(description,'aborted',true);if(flag!==undefined&&typeof flag!=='boolean')fail();aborted=flag??null;}
    if(transactions.length<20)transactions.push(Object.freeze({hash:id,logicalTime,timestamp,totalFeesNano,aborted}));
  }
  const result=Object.freeze({schema:TON_TRANSACTIONS_SCHEMA,network:'-239',address:expected,source:TON_TRANSACTIONS_SOURCE,observedAt:new Date(observedAt).toISOString(),expiresAt:new Date(observedAt+TTL).toISOString(),transactions:Object.freeze(transactions),complete:sourceRows.length<21,truncated:sourceRows.length===21});
  if(Buffer.byteLength(JSON.stringify(result),'utf8')>OUTPUT_LIMIT)fail();return result;
}
export function tonTransactionsReadRequest(url,method='GET'){
  if(!(url instanceof URL)||!['http:','https:'].includes(url.protocol)||url.pathname!=='/api/ton/mainnet/transactions')fail(404,'TON_TRANSACTIONS_NOT_FOUND');if(method!=='GET')fail(405,'TON_TRANSACTIONS_METHOD_NOT_ALLOWED');
  const keys=[...url.searchParams.keys()],owner=url.searchParams.get('address');if(url.hash||url.username||url.password||keys.length!==1||keys[0]!=='address'||typeof owner!=='string'||!RAW.test(owner)||owner===ZERO)fail(400,'INVALID_TON_TRANSACTIONS_READ');
  return Object.freeze({kind:'mainnet-transactions',address:owner});
}
function capability(value){try{plain(value);if(Reflect.ownKeys(value).length!==2||own(value,'kind')!=='mainnet-transactions')fail();return address(own(value,'address'));}catch{fail(400,'INVALID_TON_TRANSACTIONS_READ');}}
async function json(fetchImpl,url,signal){
  signal.throwIfAborted();const response=await fetchImpl(url,{method:'GET',headers:{Accept:'application/json','User-Agent':'YLDX-Wallet-Public-Reader'},credentials:'omit',cache:'no-store',redirect:'error',referrerPolicy:'no-referrer',signal});signal.throwIfAborted();
  const length=response.headers.get('content-length');if(!response.ok||response.redirected||response.headers.get('content-type')?.split(';')[0].trim().toLowerCase()!=='application/json'||length!==null&&(!/^\d+$/.test(length)||Number(length)>LIMIT)){void response.body?.cancel().catch(()=>{});if(response.status===429)fail(429,'TON_TRANSACTIONS_PROVIDER_BUSY');fail();}
  const reader=response.body?.getReader();if(!reader)fail();const decoder=new TextDecoder('utf-8',{fatal:true});let text='',bytes=0;
  try{for(;;){signal.throwIfAborted();const part=await reader.read();signal.throwIfAborted();if(part.done)break;if(!(part.value instanceof Uint8Array))fail();bytes+=part.value.byteLength;if(bytes>LIMIT)fail();text+=decoder.decode(part.value,{stream:true});}text+=decoder.decode();return JSON.parse(text);}catch(error){void reader.cancel().catch(()=>{});throw error;}finally{try{reader.releaseLock();}catch{}}
}
/** One server instance: bounded owner cache, one active fetch, no anonymous burst. */
export function createTonTransactionsProxy({fetchImpl=globalThis.fetch,now=()=>Date.now()}={}){
  const cache=new Map();let active=false,lastAttempt=-Infinity;
  return async function read(input,signal){
    const owner=capability(input);if(signal?.aborted)fail(499,'TON_TRANSACTIONS_CANCELLED');const started=time(now());for(const [key,row]of cache)if(started<row.at||started>=row.at+TTL)cache.delete(key);const cached=cache.get(owner);if(cached)return cached.value;
    if(active||started-lastAttempt<1100)fail(429,'TON_TRANSACTIONS_RATE_LIMITED');active=true;lastAttempt=started;const controller=new AbortController();let timer,abort;
    const stopped=new Promise((_,reject)=>{abort=()=>{controller.abort();reject(new TonTransactionsReadError(499,'TON_TRANSACTIONS_CANCELLED'));};signal?.addEventListener('abort',abort,{once:true});timer=setTimeout(()=>{controller.abort();reject(new TonTransactionsReadError(504,'TON_TRANSACTIONS_TIMEOUT'));},DEADLINE);});
    try{
      const url=new URL(TON_TRANSACTIONS_SOURCE);for(const [key,value]of Object.entries({account:owner,limit:'21',offset:'0',sort:'desc'}))url.searchParams.set(key,value);
      const source=await Promise.race([json(fetchImpl,url,controller.signal),stopped]);if(signal?.aborted)fail(499,'TON_TRANSACTIONS_CANCELLED');const at=time(now()),value=sanitizeTonTransactions(source,owner,at);if(cache.size>=64)cache.delete(cache.keys().next().value);cache.set(owner,{at,value});return value;
    }catch(error){if(error instanceof TonTransactionsReadError)throw error;fail();}finally{clearTimeout(timer);signal?.removeEventListener('abort',abort);controller.abort();active=false;}
  };
}
