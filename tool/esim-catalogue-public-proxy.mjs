// SPDX-License-Identifier: Apache-2.0
// Fixed internal retail-catalogue read. No provider key, customer, quote or order relay.
export const ESIM_CATALOGUE_SCHEMA='yldx.esim-retail-catalogue.v1';
export const ESIM_CATALOGUE_SOURCE='https://api.esimaccess.com/api/v1/open/package/list';
const INTERNAL='http://yldx-wallet-esim-catalogue-live-20261211-r1:8795/v1/catalogue',LIMIT=65536,TTL=30000,ID=/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,127}$/,COUNTRY=/^[A-Z]{2}$/;
export class EsimCataloguePublicReadError extends Error{constructor(status,code){super(status===400?'Unsupported eSIM catalogue request.':status===404?'Not found.':status===405?'Only GET is supported.':status===429?'The eSIM catalogue is busy. Try again later.':status===499?'The eSIM catalogue request was cancelled.':'eSIM plans are unavailable. No price or availability is assumed.');this.status=status;this.code=code;}}
const fail=(status=502,code='ESIM_CATALOGUE_UNVERIFIED')=>{throw new EsimCataloguePublicReadError(status,code);};
function object(value,keys){if(!value||typeof value!=='object'||Array.isArray(value)||![Object.prototype,null].includes(Object.getPrototypeOf(value)))fail();const actual=Reflect.ownKeys(value);if(actual.length!==keys.length||actual.some(key=>typeof key!=='string'||!keys.includes(key)||!Object.getOwnPropertyDescriptor(value,key)?.enumerable||!('value'in Object.getOwnPropertyDescriptor(value,key))))fail();}
function array(value,max){if(!Array.isArray(value)||value.length>max||Reflect.ownKeys(value).length!==value.length+1)fail();return Array.from({length:value.length},(_,i)=>{const d=Object.getOwnPropertyDescriptor(value,String(i));if(!d?.enumerable||!('value'in d))fail();return d.value;});}
function text(value,max,nullable=false){if(nullable&&value===null)return null;if(typeof value!=='string'||!value.length||value.length>max||/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/u.test(value))fail();return value;}
function clock(value){if(!Number.isSafeInteger(value)||value<0||value>253402300769999)fail();return value;}
function iso(value){if(typeof value!=='string')fail();const at=Date.parse(value);if(!Number.isSafeInteger(at)||new Date(at).toISOString()!==value)fail();return at;}
function country(value){if(typeof value!=='string'||!COUNTRY.test(value))fail(400,'ESIM_CATALOGUE_REQUEST_INVALID');return value;}
/** Already-retail information only. Reject unknown fields rather than relay wholesale/private data. */
export function parseEsimRetailCatalogue(value,expectedCountry,now){
  country(expectedCountry);clock(now);object(value,['schema','providerId','source','country','platform','observedAt','expiresAt','pricingPolicyId','plans','complete','truncated','quote','purchaseEnabled']);
  const observed=iso(value.observedAt),expires=iso(value.expiresAt);
  if(value.schema!==ESIM_CATALOGUE_SCHEMA||value.providerId!=='esimaccess'||value.source!==ESIM_CATALOGUE_SOURCE||value.country!==expectedCountry||value.platform!=='web'||(typeof value.pricingPolicyId!=='string'||!ID.test(value.pricingPolicyId))||value.complete!==false||typeof value.truncated!=='boolean'||value.quote!==false||value.purchaseEnabled!==false||observed>now+5000||expires<=now||expires<=observed||expires-observed>TTL)fail();
  const seen=new Set(),mapping={'1':['total-data','package'],'2':['daily-speed-reduced','day'],'3':['daily-service-cutoff','day'],'4':['daily-unlimited','day']};
  const plans=array(value.plans,50).map(plan=>{
    object(plan,['packageCode','name','coverage','retail','priceBasis','dataType','dataKind','volumeBytes','allowancePeriod','duration','durationUnit','speed','fupPolicy','supportTopUpType','topupEligibilityVerified']);
    if(typeof plan.packageCode!=='string'||!ID.test(plan.packageCode)||seen.has(plan.packageCode))fail();seen.add(plan.packageCode);
    object(plan.coverage,['country','sourceField','kind']);if(plan.coverage.country!==expectedCountry||plan.coverage.sourceField!=='location'||!['single-country','multi-country'].includes(plan.coverage.kind))fail();
    object(plan.retail,['kind','currency','decimals','amount','chain','asset']);const retail=plan.retail;if(retail.kind!=='fiat'||retail.currency!=='USD'||retail.decimals!==2||typeof retail.amount!=='string'||!/^[1-9][0-9]{0,15}$/.test(retail.amount)||BigInt(retail.amount)>1200000000000000n||retail.chain!==null||retail.asset!==null)fail();
    const period=typeof plan.dataType==='string'?mapping[plan.dataType]:null;
    if(!period||plan.dataKind!==period[0]||plan.allowancePeriod!==period[1]||plan.priceBasis!=='catalogue-entry-not-a-quote'||typeof plan.volumeBytes!=='string'||!/^(?:0|[1-9][0-9]{0,19})$/.test(plan.volumeBytes)||!Number.isSafeInteger(plan.duration)||plan.duration<1||plan.duration>3660||plan.durationUnit!=='DAY'||![null,1,2,3].includes(plan.supportTopUpType)||plan.topupEligibilityVerified!==false)fail();
    return Object.freeze({packageCode:plan.packageCode,name:text(plan.name,256),coverage:Object.freeze({...plan.coverage}),retail:Object.freeze({...retail}),priceBasis:plan.priceBasis,dataType:plan.dataType,dataKind:plan.dataKind,volumeBytes:plan.volumeBytes,allowancePeriod:plan.allowancePeriod,duration:plan.duration,durationUnit:plan.durationUnit,speed:text(plan.speed,1024,true),fupPolicy:text(plan.fupPolicy,8192,true),supportTopUpType:plan.supportTopUpType,topupEligibilityVerified:false});
  });
  const result=Object.freeze({schema:ESIM_CATALOGUE_SCHEMA,providerId:'esimaccess',source:ESIM_CATALOGUE_SOURCE,country:expectedCountry,platform:'web',observedAt:value.observedAt,expiresAt:value.expiresAt,pricingPolicyId:value.pricingPolicyId,plans:Object.freeze(plans),complete:false,truncated:value.truncated,quote:false,purchaseEnabled:false});
  if(Buffer.byteLength(JSON.stringify(result),'utf8')>LIMIT)fail();return result;
}
export function esimCataloguePublicReadRequest(url,method='GET'){
  if(!(url instanceof URL)||url.pathname!=='/api/esim/catalogue')fail(404,'ESIM_CATALOGUE_NOT_FOUND');if(method!=='GET')fail(405,'ESIM_CATALOGUE_METHOD_NOT_ALLOWED');
  const keys=[...url.searchParams.keys()];if(url.hash||url.username||url.password||keys.length!==1||keys[0]!=='country')fail(400,'ESIM_CATALOGUE_REQUEST_INVALID');return Object.freeze({kind:'catalogue',country:country(url.searchParams.get('country'))});
}
function capability(input){try{object(input,['kind','country']);if(input.kind!=='catalogue')fail();return country(input.country);}catch{fail(400,'ESIM_CATALOGUE_REQUEST_INVALID');}}
async function readJson(fetchImpl,url,signal){
  signal.throwIfAborted();const response=await fetchImpl(url,{method:'GET',headers:{Accept:'application/json'},credentials:'omit',cache:'no-store',redirect:'error',referrerPolicy:'no-referrer',signal});signal.throwIfAborted();
  if(!response.ok){void response.body?.cancel().catch(()=>{});fail(response.status===429?429:503,response.status===429?'ESIM_CATALOGUE_BUSY':'ESIM_CATALOGUE_UNAVAILABLE');}
  const length=response.headers.get('content-length');if(response.redirected||response.url&&response.url!==url.href||response.headers.get('content-type')?.split(';')[0].trim().toLowerCase()!=='application/json'||length!==null&&(!/^\d+$/.test(length)||Number(length)>LIMIT)){void response.body?.cancel().catch(()=>{});fail();}
  const reader=response.body?.getReader();if(!reader)fail();const decoder=new TextDecoder('utf-8',{fatal:true});let text='',bytes=0;
  try{for(;;){signal.throwIfAborted();const part=await reader.read();signal.throwIfAborted();if(part.done)break;if(!(part.value instanceof Uint8Array))fail();bytes+=part.value.byteLength;if(bytes>LIMIT)fail();text+=decoder.decode(part.value,{stream:true});}text+=decoder.decode();return JSON.parse(text);}catch(error){void reader.cancel().catch(()=>{});throw error;}finally{try{reader.releaseLock();}catch{}}
}
export function createEsimCataloguePublicProxy({fetchImpl=globalThis.fetch,now=()=>Date.now(),timeoutMs=15000}={}){
  if(typeof fetchImpl!=='function'||typeof now!=='function'||!Number.isSafeInteger(timeoutMs)||timeoutMs<1||timeoutMs>15000)throw new TypeError('Invalid eSIM catalogue adapter.');
  // One upstream call at a time, at least one second between starts. Only
  // anonymous, validated country codes can share a job. Leave two server
  // slots for other services even when the small catalogue queue is full.
  const cache=new Map(),jobs=new Map();
  let active=null,lastAttempt=-Infinity,wakeup,waiting=0;
  const busy=()=>new EsimCataloguePublicReadError(429,'ESIM_CATALOGUE_BUSY');
  const timeout=()=>new EsimCataloguePublicReadError(504,'ESIM_CATALOGUE_TIMEOUT');
  const cancelled=()=>new EsimCataloguePublicReadError(499,'ESIM_CATALOGUE_CANCELLED');
  function finish(job,error,value){
    if(jobs.get(job.country)===job)jobs.delete(job.country);
    for(const client of job.clients)client.done(error,value);
  }
  async function load(job){
    const url=new URL(INTERNAL);url.searchParams.set('country',job.country);
    const raw=await readJson(fetchImpl,url,job.controller.signal);
    job.controller.signal.throwIfAborted();
    const checked=clock(now()),value=parseEsimRetailCatalogue(raw,job.country,checked);
    if(!job.clients.size||performance.now()>=job.deadline)throw timeout();
    if(cache.size>=64)cache.delete(cache.keys().next().value);
    cache.set(job.country,{at:checked,value});
    return value;
  }
  function pump(){
    if(active||wakeup||!jobs.size)return;
    const job=jobs.values().next().value;
    try{
      const at=clock(now());
      if(at<lastAttempt)throw busy();
      const left=lastAttempt+1000-at;
      if(left>0){
        wakeup=setTimeout(()=>{wakeup=undefined;pump();},left);
        return;
      }
      if(performance.now()>=job.deadline)throw timeout();
      active=job;lastAttempt=at;
      // Keep capacity occupied until the physical request settles, even if a
      // transport ignores cancellation. No timeout or status triggers retry.
      function settle(error,value){
        active=null;finish(job,error,value);pump();
      }
      void load(job).then(value=>settle(null,value),error=>settle(
        error instanceof EsimCataloguePublicReadError?error:new EsimCataloguePublicReadError(503,'ESIM_CATALOGUE_UNAVAILABLE')
      ));
    }catch(error){finish(job,error);pump();}
  }
  return async function read(input,signal){
    const target=capability(input);
    if(signal?.aborted)throw cancelled();
    const at=clock(now());
    for(const [key,row]of cache)if(at<row.at||at>=Date.parse(row.value.expiresAt))cache.delete(key);
    const hit=cache.get(target);if(hit)return hit.value;
    if(waiting>=6||active?.controller.signal.aborted)throw busy();
    let job=jobs.get(target);
    if(!job){
      if(jobs.size>=4)throw busy();
      job={country:target,controller:new AbortController(),clients:new Set(),deadline:performance.now()+timeoutMs};
      jobs.set(target,job);
    }
    return new Promise((resolve,reject)=>{
      const abort=()=>client.done(cancelled());
      const timer=setTimeout(()=>client.done(timeout()),Math.max(1,Math.ceil(job.deadline-performance.now())));
      const client={done(error,value){
        if(!job.clients.delete(client))return;
        waiting--;clearTimeout(timer);signal?.removeEventListener('abort',abort);
        if(!job.clients.size&&jobs.get(target)===job){
          jobs.delete(target);job.controller.abort();
          if(!jobs.size){clearTimeout(wakeup);wakeup=undefined;}
        }
        if(error)reject(error);else resolve(value);
      }};
      job.clients.add(client);waiting++;signal?.addEventListener('abort',abort,{once:true});
      if(signal?.aborted)abort();else pump();
    });
  };
}
