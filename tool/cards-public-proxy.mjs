// SPDX-License-Identifier: Apache-2.0
// Anonymous public card terms, never issuance, funding, account or eligibility.
export const CARDS_PUBLIC_SCHEMA='yldx.cards-public-terms.v1';
export const CARDS_PUBLIC_SOURCES=Object.freeze(['https://laso.finance/version','https://laso.finance/get-pricing','https://laso.finance/get-supported-countries']);
const TTL=30_000,DEADLINE=12_000,LIMIT=8192,PRODUCTS=Object.freeze(['usa_prepaid_card','international_prepaid_card','reloadable_card','card_balance_funding']);
export class CardsPublicReadError extends Error{constructor(status,code){super(status===429?'Public card terms are busy. Try again later.':status===400?'Unsupported public card terms read.':status===404?'Not found.':status===405?'Only GET is supported.':status===499?'Public card terms read cancelled.':'Public card terms are unavailable.');this.status=status;this.code=code;}}
const fail=(status=502,code='PUBLIC_CARD_TERMS_UNAVAILABLE')=>{throw new CardsPublicReadError(status,code);};
function plain(value){if(!value||typeof value!=='object'||Array.isArray(value)||![Object.prototype,null].includes(Object.getPrototypeOf(value)))fail();}
function own(value,key,optional=false){plain(value);const d=Object.getOwnPropertyDescriptor(value,key);if(!d&&optional)return undefined;if(!d?.enumerable||!('value'in d))fail();return d.value;}
function array(value,limit){if(!Array.isArray(value)||value.length>limit)fail();const rows=[];for(let i=0;i<value.length;i++){const d=Object.getOwnPropertyDescriptor(value,String(i));if(!d?.enumerable||!('value'in d))fail();rows.push(d.value);}return rows;}
function decimal(value,places=2){
  if(typeof value!=='number'||!Number.isFinite(value)||Object.is(value,-0))fail();const raw=String(value),pattern=places===4?/^(?:0|1)(?:\.[0-9]{1,4})?$/:/^(?:0|[1-9][0-9]{0,7})(?:\.[0-9]{1,2})?$/;if(!pattern.test(raw))fail();const [whole,fraction='']=raw.split('.');return whole+'.'+fraction.padEnd(places,'0');
}
const minor=value=>BigInt(value.replace('.',''));
function index(value){const out=new Map();for(const row of array(own(value,'products'),32)){const id=own(row,'product');if(typeof id!=='string'||!/^[a-z][a-z0-9_]{0,40}$/.test(id))fail();if(!PRODUCTS.includes(id))continue;if(out.has(id))fail();out.set(id,row);}return out;}
function codes(value){if(value===null||value===undefined)return null;const rows=array(value,250),seen=new Set();for(const code of rows){if(typeof code!=='string'||!/^[A-Z]{2}$/.test(code)||seen.has(code))fail();seen.add(code);}return Object.freeze(rows);}
function pricing(value){const currencies=array(own(value,'amount_currencies'),3);if(currencies.length!==1||currencies[0]!=='USD')fail();const min=decimal(own(value,'min_amount')),max=decimal(own(value,'max_amount')),minimumFee=decimal(own(value,'min_fee')),feeBps=Number(minor(decimal(own(value,'fee_rate'),4)));if(minor(min)<=0n||minor(max)<minor(min)||feeBps>10000)fail();return Object.freeze({currency:'USD',minAmount:min,maxAmount:max,feeBps,minFee:minimumFee});}
function countries(value){return Object.freeze({countries:codes(own(value,'countries')),unavailableCountries:codes(own(value,'unavailable_countries',true)),unavailableUsStates:codes(own(value,'unavailable_us_states',true))});}
export function sanitizeCardsPublicTerms({version,prices,coverage},observedAt){
  if(!Number.isSafeInteger(observedAt)||observedAt<0||observedAt>253_402_300_769_999)fail();const api=own(version,'api_version'),docs=own(version,'docs_version');if(typeof api!=='string'||!/^\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(api)||typeof docs!=='string'||!/^[a-f0-9]{8,64}$/.test(docs))fail();
  const priceRows=index(prices),countryRows=index(coverage),products=[];for(const id of PRODUCTS){const priced=id!=='reloadable_card',located=id!=='card_balance_funding';if(priced&&!priceRows.has(id)||located&&!countryRows.has(id))fail();products.push(Object.freeze({id,pricing:priced?pricing(priceRows.get(id)):null,countryRules:located?countries(countryRows.get(id)):null,eligibility:'NOT_ASSESSED'}));}
  const value=Object.freeze({schema:CARDS_PUBLIC_SCHEMA,provider:'laso',sources:CARDS_PUBLIC_SOURCES,observedAt:new Date(observedAt).toISOString(),expiresAt:new Date(observedAt+TTL).toISOString(),version:Object.freeze({api,docs}),products:Object.freeze(products),accountApi:'NOT_BOUND',quote:false,purchaseEnabled:false});if(Buffer.byteLength(JSON.stringify(value),'utf8')>LIMIT)fail();return value;
}
export function cardsPublicReadRequest(url,method='GET'){
  if(!(url instanceof URL)||url.pathname!=='/api/cards/laso/terms')fail(404,'PUBLIC_CARD_TERMS_NOT_FOUND');if(method!=='GET')fail(405,'PUBLIC_CARD_TERMS_METHOD_NOT_ALLOWED');if(url.search||url.hash||url.username||url.password)fail(400,'INVALID_PUBLIC_CARD_TERMS_READ');return Object.freeze({kind:'terms'});
}
function request(value){try{plain(value);if(Reflect.ownKeys(value).length!==1||own(value,'kind')!=='terms')fail();}catch{fail(400,'INVALID_PUBLIC_CARD_TERMS_READ');}}
async function json(fetchImpl,url,signal){
  signal.throwIfAborted();const response=await fetchImpl(url,{method:'GET',headers:{Accept:'application/json'},credentials:'omit',cache:'no-store',redirect:'error',referrerPolicy:'no-referrer',signal});signal.throwIfAborted();
  const length=response.headers.get('content-length');if(!response.ok||response.headers.get('content-type')?.split(';')[0].trim().toLowerCase()!=='application/json'||length!==null&&(!/^\d+$/.test(length)||Number(length)>LIMIT)){void response.body?.cancel().catch(()=>{});fail();}
  const reader=response.body?.getReader();if(!reader)fail();const decoder=new TextDecoder('utf-8',{fatal:true});let text='',bytes=0;
  try{for(;;){signal.throwIfAborted();const part=await reader.read();signal.throwIfAborted();if(part.done)break;if(!(part.value instanceof Uint8Array))fail();bytes+=part.value.byteLength;if(bytes>LIMIT)fail();text+=decoder.decode(part.value,{stream:true});}text+=decoder.decode();return JSON.parse(text);}catch(error){void reader.cancel().catch(()=>{});throw error;}finally{try{reader.releaseLock();}catch{}}
}
/** Fixed three anonymous reads share one process cache, deadline and rate budget. */
export function createCardsPublicProxy({fetchImpl=globalThis.fetch,now=()=>Date.now()}={}){
  let active=false,lastAttempt=-Infinity,cached=null;
  return async function read(input,signal){
    request(input);if(signal?.aborted)fail(499,'PUBLIC_CARD_TERMS_CANCELLED');const time=now();if(!Number.isSafeInteger(time)||time<0)fail();if(cached&&time>=cached.at&&time<cached.at+TTL)return cached.value;if(active||time-lastAttempt<1000)fail(429,'PUBLIC_CARD_TERMS_RATE_LIMITED');active=true;lastAttempt=time;const controller=new AbortController();let timer,abort;
    const stopped=new Promise((_,reject)=>{abort=()=>{controller.abort();reject(new CardsPublicReadError(499,'PUBLIC_CARD_TERMS_CANCELLED'));};signal?.addEventListener('abort',abort,{once:true});timer=setTimeout(()=>{controller.abort();reject(new CardsPublicReadError(504,'PUBLIC_CARD_TERMS_TIMEOUT'));},DEADLINE);});
    try{const source=Promise.all(CARDS_PUBLIC_SOURCES.map(url=>json(fetchImpl,url,controller.signal)));const [version,prices,coverage]=await Promise.race([source,stopped]);if(signal?.aborted)fail(499,'PUBLIC_CARD_TERMS_CANCELLED');const at=now(),value=sanitizeCardsPublicTerms({version,prices,coverage},at);cached={at,value};return value;}catch(error){if(error instanceof CardsPublicReadError)throw error;fail();}finally{clearTimeout(timer);signal?.removeEventListener('abort',abort);controller.abort();active=false;}
  };
}
