// SPDX-License-Identifier: Apache-2.0
// Telegram launch data is an ephemeral credential, never profile or storage data.
const ACCOUNT=/^wa_[A-Za-z0-9_-]{32}$/;
const ORIGIN='https://wallet.yldx.ai';
const fail=()=>{throw new Error('ACCOUNT_UNAVAILABLE');};
const memory=()=>{const values=new Map();return {getItem:k=>values.has(k)?values.get(k):null,setItem:(k,v)=>values.set(k,String(v)),removeItem:k=>values.delete(k)};};
function exactAccount(value){return value&&typeof value==='object'&&!Array.isArray(value)&&Object.getPrototypeOf(value)===Object.prototype&&Object.keys(value).sort().join('|')==='accountId|platform|schema|verified'&&value.schema==='yldx.wallet.account.v1'&&ACCOUNT.test(value.accountId)&&value.verified===true&&value.platform==='telegram';}
async function bounded(response){if(!response.ok||response.headers.get('content-type')?.split(';')[0].trim().toLowerCase()!=='application/json')fail();const length=response.headers.get('content-length');if(length&&(!/^\d+$/.test(length)||Number(length)>1024))fail();const reader=response.body?.getReader();if(!reader)fail();let bytes=0;const chunks=[];try{for(;;){const item=await reader.read();if(item.done)break;bytes+=item.value.length;if(bytes>1024)fail();chunks.push(item.value);}const all=new Uint8Array(bytes);let at=0;for(const b of chunks){all.set(b,at);at+=b.length;}const result=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(all));if(!exactAccount(result))fail();return result;}catch{await reader.cancel().catch(()=>{});fail();}}

/** No cookie or commercial grant. accountId scopes local presentation only. */
export function createAppAccountSession({window:win,onChange=()=>{},timeoutMs=8000}={}){
 if(!win||!Number.isInteger(timeoutMs)||timeoutMs<1||timeoutMs>8000)fail();
 let durable=false;
 let state=Object.freeze({status:'checking',accountId:null}),revision=0,controller=null,disposed=false,lastLaunch,local=memory(),session=memory(),pending=null,telegramContext=false;
 const launch=()=>{try{const sdk=win.Telegram?.WebApp;if(!sdk)return {present:telegramContext,data:null};const data=sdk.initData;if(!telegramContext&&sdk.platform==='unknown'&&data===''&&win.parent===win)return {present:false,data:null};telegramContext=true;return {present:true,data};}catch{telegramContext=true;return {present:true,data:null};}};
 const emit=next=>{state=Object.freeze(next);try{onChange(state);}catch{}};
 const persistent=(key,kind)=>{const source=kind==='session'?win.sessionStorage:win.localStorage;return {getItem:name=>source.getItem(key+name),setItem:(name,value)=>source.setItem(key+name,String(value)),removeItem:name=>source.removeItem(key+name)};};
 const activeStorage=(kind)=>{
  const selected=kind==='session'?session:local,epoch=revision;
  return Object.freeze({getItem(key){if(disposed||epoch!==revision||changed())fail();return selected.getItem(String(key));},setItem(key,value){if(disposed||epoch!==revision||changed())fail();selected.setItem(String(key),String(value));},removeItem(key){if(disposed||epoch!==revision||changed())fail();selected.removeItem(String(key));}});
 };
 function changed(){const current=launch();return current.present!==lastLaunch?.present||current.data!==lastLaunch?.data;}
 function snapshot(){return state;}
 async function refresh({force=false}={}){
  if(disposed)return state;
  if(!force&&!changed()&&state.status!=='checking')return state;
  if(!force&&!changed()&&pending)return pending;
  const current=launch(),epoch=++revision;lastLaunch=current;controller?.abort();controller=null;durable=false;local=memory();session=memory();emit({status:'checking',accountId:null});
  if(!current.present){try{local=persistent('yldx:browser:v2:','local');session=persistent('yldx:browser:v2:','session');durable=true;}catch{}emit({status:'browser',accountId:null});return state;}
  if(typeof current.data!=='string'||current.data.length<1||new TextEncoder().encode(current.data).length>8192||win.location?.origin!==ORIGIN||typeof win.fetch!=='function'){emit({status:'unavailable',accountId:null});return state;}
  const abort=new AbortController();controller=abort;
  const request=(async()=>{let timer;try{
   const deadline=new Promise((_,reject)=>{timer=setTimeout(()=>{abort.abort();reject(new Error('ACCOUNT_UNAVAILABLE'));},timeoutMs);});
   const work=(async()=>{const response=await win.fetch(new URL('/api/telegram/wallet/account',ORIGIN),{method:'POST',credentials:'omit',cache:'no-store',redirect:'error',referrerPolicy:'no-referrer',headers:{Accept:'application/json','Content-Type':'application/json'},body:JSON.stringify({initData:current.data}),signal:abort.signal});return bounded(response);})();
   const account=await Promise.race([work,deadline]);if(disposed||epoch!==revision||changed()||abort.signal.aborted)return state;
   try{local=persistent('yldx:account:v1:'+account.accountId+':','local');session=persistent('yldx:account:v1:'+account.accountId+':','session');durable=true;}catch{local=memory();session=memory();}
   emit({status:'verified',accountId:account.accountId});return state;
  }catch{if(!disposed&&epoch===revision)emit({status:'unavailable',accountId:null});return state;}finally{clearTimeout(timer);if(controller===abort)controller=null;if(epoch===revision)pending=null;}})();pending=request;return request;
 }
 function scopedWindow(){const epoch=revision,localStorage=activeStorage('local'),sessionStorage=activeStorage('session'),prefix=state.status==='verified'?'yldx:account:v1:'+state.accountId+':':state.status==='browser'?'yldx:browser:v2:':null;const binds=new Set(['addEventListener','removeEventListener','dispatchEvent','scrollTo','queueMicrotask','setTimeout','clearTimeout']);return new Proxy(win,{get(target,key){if(key==='localStorage')return localStorage;if(key==='sessionStorage')return sessionStorage;if(key==='matchesScopedStorageEvent')return (eventKey,bareKey)=>!disposed&&epoch===revision&&!changed()&&prefix!==null&&(eventKey===null||eventKey===prefix+bareKey);if(key==='fetch')return (...args)=>disposed||epoch!==revision||changed()?Promise.reject(new Error('ACCOUNT_UNAVAILABLE')):target.fetch(...args);const value=Reflect.get(target,key,target);return binds.has(key)&&typeof value==='function'?value.bind(target):value;}});}
 function dispose(){if(disposed)return;disposed=true;revision++;controller?.abort();controller=null;lastLaunch=null;local=memory();session=memory();state=Object.freeze({status:'disposed',accountId:null});}
 return Object.freeze({snapshot,refresh,scopedWindow,changed,dispose,hasDurableStorage:()=>durable&&!disposed&&!changed()});
}
