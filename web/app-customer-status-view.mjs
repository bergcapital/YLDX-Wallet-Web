// SPDX-License-Identifier: Apache-2.0
// An explicit, profile-authenticated availability read. No commerce or wallet port.
const ORIGIN='https://wallet.yldx.ai',LIMIT=8192,DEADLINE=8000;
const PATHS=Object.freeze({cards:'/api/cards/customer/status',esim:'/api/esim/customer/capabilities'});
const PAID=['CANONICAL_SETTLED_PAYMENT_REQUIRED','PROVIDER_COMMERCE_APPROVAL_REQUIRED','ORIGINAL_PROFILE_RECONCILIATION_REQUIRED','MANAGED_DELIVERY_KEYS_REQUIRED','PAID_CUSTOMER_ACCEPTANCE_REQUIRED'];
const GATES=new Set(['SIGNED_PROFILE_AUTH_REQUIRED','AUTHORITATIVE_SCOPE_REQUIRED','QUOTE_POLICY_REQUIRED','PROVIDER_CONFIGURATION_REQUIRED','QUOTE_STORAGE_REQUIRED','QUOTE_POLICY_NOT_CURRENT','SERVER_CLOCK_UNAVAILABLE','COMMERCIAL_AUTHORIZATION_REQUIRED','AUTHORITATIVE_SCOPE_NOT_ADMITTED','SERVER_CLOSED']);
const COPY={
 en:{cards:'Your card access',esim:'Your eSIM access',check:'Check availability',checking:'Checking availability…',cancel:'Cancel',cancelled:'Check cancelled.',telegram:'Open the wallet from Telegram to check your access.',failed:'Availability could not be verified. Try again.',cardsResult:'Card issuance and top-ups are not connected yet.',esimResult:'You can browse plans. Personal quotes and purchases are not connected yet.'},
 it:{cards:'Accesso alle tue carte',esim:'Accesso alle tue eSIM',check:'Verifica disponibilità',checking:'Verifica in corso…',cancel:'Annulla',cancelled:'Verifica annullata.',telegram:'Apri il portafoglio da Telegram per verificare il tuo accesso.',failed:'Impossibile verificare la disponibilità. Riprova.',cardsResult:'Emissione e ricarica delle carte non sono ancora collegate.',esimResult:'Puoi consultare i piani. Preventivi personali e acquisti non sono ancora collegati.'},
 es:{cards:'Acceso a tus tarjetas',esim:'Acceso a tus eSIM',check:'Comprobar disponibilidad',checking:'Comprobando disponibilidad…',cancel:'Cancelar',cancelled:'Comprobación cancelada.',telegram:'Abre la cartera desde Telegram para comprobar tu acceso.',failed:'No se pudo verificar la disponibilidad. Inténtalo de nuevo.',cardsResult:'La emisión y recarga de tarjetas aún no están conectadas.',esimResult:'Puedes consultar planes. Las cotizaciones personales y compras aún no están conectadas.'},
 ru:{cards:'Доступ к картам',esim:'Доступ к eSIM',check:'Проверить доступность',checking:'Проверяем доступность…',cancel:'Отмена',cancelled:'Проверка отменена.',telegram:'Откройте кошелёк из Telegram, чтобы проверить свой доступ.',failed:'Не удалось проверить доступность. Попробуйте ещё раз.',cardsResult:'Выпуск и пополнение карт пока не подключены.',esimResult:'Тарифы можно посмотреть. Персональные предложения и покупка пока не подключены.'}
};
const bad=()=>{throw new Error('CUSTOMER_STATUS_UNAVAILABLE');};
function exact(value,keys){if(!value||typeof value!=='object'||Array.isArray(value)||Object.getPrototypeOf(value)!==Object.prototype||Object.keys(value).sort().join('|')!==keys.slice().sort().join('|'))bad();}
// Validate JSON structure before parsing so even escaped duplicate member names fail.
function json(text){
 if(typeof text!=='string'||new TextEncoder().encode(text).length>LIMIT)bad();let i=0;
 const ws=()=>{while(/[\x20\t\r\n]/.test(text[i]??'!'))i++;};
 function string(){const start=i++;for(;i<text.length;i++){if(text[i]==='\\'){i++;continue;}if(text[i]==='"'){i++;return JSON.parse(text.slice(start,i));}}bad();}
 function value(depth){if(depth>12)bad();ws();const ch=text[i];if(ch==='"'){string();return;}if(ch==='{'||ch==='['){i++;ws();const end=ch==='{'?'}':']',seen=new Set();if(text[i]===end){i++;return;}for(;;){if(ch==='{'){if(text[i]!=='"')bad();const key=string();if(seen.has(key))bad();seen.add(key);ws();if(text[i++]!==':')bad();}value(depth+1);ws();if(text[i]===end){i++;return;}if(text[i++]!==',')bad();ws();}}else{const start=i;while(i<text.length&&!/[\x20\t\r\n,}\]]/.test(text[i]))i++;if(i===start)bad();JSON.parse(text.slice(start,i));}}
 value(0);ws();if(i!==text.length)bad();return JSON.parse(text);
}
/** Only this version's negative capability state is accepted, never provider data. */
export function parseAppCustomerStatus(text,service){
 const v=json(text);
 if(service==='cards'){
  exact(v,['schema','provider','state','reason','connection','capabilities','preordersAreIssuedCards']);exact(v.connection,['credentialConfigured','transportReadObserved','transportReadObservedAt']);exact(v.capabilities,['ownedCardsAvailable','issuanceEnabled','fundingEnabled']);
  const c=v.connection,at=c.transportReadObservedAt;
  if(v.schema!=='yldx.cards.customer-status.v1'||v.provider!=='kripicard'||v.state!=='NOT_CONNECTED'||v.reason!=='CUSTOMER_CARD_SERVICE_NOT_BOUND'||v.preordersAreIssuedCards!==false||typeof c.credentialConfigured!=='boolean'||typeof c.transportReadObserved!=='boolean'||c.transportReadObserved!==(at!==null)||(at!==null&&(!Number.isSafeInteger(at)||at<0||at>253402300799999))||Object.values(v.capabilities).some(x=>x!==false))bad();
 }else if(service==='esim'){
  exact(v,['schema','catalogue','quotes','supplierVerified','purchaseEnabled','deliveryEnabled','missingGates','purchaseMissingGates']);exact(v.catalogue,['path','mode','separateService','quote','purchaseEnabled']);exact(v.quotes,['create','read','freshSupplierReadRequired']);const c=v.catalogue,q=v.quotes;
  if(v.schema!=='yldx.esim-customer-capabilities.v1'||c.path!=='/api/esim/catalogue'||c.mode!=='read-only'||c.separateService!==true||c.quote!==false||c.purchaseEnabled!==false||q.create!==false||q.read!==false||q.freshSupplierReadRequired!==true||typeof v.supplierVerified!=='boolean'||v.purchaseEnabled!==false||v.deliveryEnabled!==false||!Array.isArray(v.missingGates)||v.missingGates.length>GATES.size||v.missingGates.some(x=>!GATES.has(x))||new Set(v.missingGates).size!==v.missingGates.length||JSON.stringify(v.purchaseMissingGates)!==JSON.stringify(PAID))bad();
 }else bad();
 return 'not_connected';
}
async function read(response,signal,current){
 const reject=()=>{try{void response.body?.cancel().catch(()=>{});}catch{}bad();};
 if(!response.ok||response.redirected||response.headers.get('content-type')?.split(';')[0].trim().toLowerCase()!=='application/json'||!/(?:^|,)\s*no-store\s*(?:,|$)/i.test(response.headers.get('cache-control')??'')||response.headers.get('access-control-allow-origin')!==null)reject();
 const length=response.headers.get('content-length');if(length!==null&&(!/^\d+$/.test(length)||Number(length)>LIMIT))reject();const reader=response.body?.getReader();if(!reader)bad();const decoder=new TextDecoder('utf-8',{fatal:true});let text='',bytes=0;
 try{for(;;){if(signal.aborted||!current())bad();const part=await reader.read();if(signal.aborted||!current())bad();if(part.done)break;if(!(part.value instanceof Uint8Array))bad();bytes+=part.value.byteLength;if(bytes>LIMIT)bad();text+=decoder.decode(part.value,{stream:true});}text+=decoder.decode();return text;}catch(error){void reader.cancel().catch(()=>{});throw error;}finally{try{reader.releaseLock();}catch{}}
}
export function mountAppCustomerStatus({document:doc,window:win,container,service,getLocale=()=> 'en'}={}){
 if(!doc?.createElement||!container?.replaceChildren||!Object.hasOwn(PATHS,service))bad();
 let disposed=false,epoch=0,flight=null,phase='idle',message='';const listeners=[],events=[];
 const lang=()=>Object.hasOwn(COPY,getLocale())?getLocale():'en';
 const later=(fn,ms)=>typeof win?.setTimeout==='function'?win.setTimeout(fn,ms):globalThis.setTimeout(fn,ms),cancelTimer=id=>typeof win?.clearTimeout==='function'?win.clearTimeout(id):globalThis.clearTimeout(id);
 const launch=()=>{try{const raw=win.Telegram?.WebApp?.initData;if(typeof raw!=='string'||raw.length<1||raw.length>8192)return null;const bytes=new TextEncoder().encode(raw);return bytes.length<=8192&&new TextDecoder('utf-8',{fatal:true}).decode(bytes)===raw?raw:null;}catch{return null;}};
 const node=(tag,className,value)=>{const el=doc.createElement(tag);el.className=className;if(value!==undefined)el.textContent=String(value);return el;};
 function stop(reason){epoch++;const old=flight;if(old){cancelTimer(old.timer);cancelTimer(old.watch);old.controller.abort();old.cancel();}phase='idle';message=reason;}
 function button(label,id,fn,disabled=false){const el=node('button','app-cards-public-button',label);el.type='button';el.disabled=disabled;el.setAttribute('data-customer-status-action',id);const generation=epoch,handler=()=>{if(!disposed&&generation===epoch&&!el.disabled)fn();};el.addEventListener('click',handler);listeners.push(()=>el.removeEventListener('click',handler));return el;}
 function render(){if(disposed)return;for(const off of listeners.splice(0))off();const c=COPY[lang()],root=node('section','app-cards-public');root.setAttribute('lang',lang());root.setAttribute('data-customer-status-service',service);root.setAttribute('data-customer-status-state',phase);root.append(node('h3','app-cards-public-title',c[service]));if(message){const status=node('p','app-cards-public-status',c[message]);status.setAttribute('role',phase==='error'?'alert':'status');root.append(status);}if(phase==='loading'){root.setAttribute('aria-busy','true');root.append(button(c.cancel,'cancel',()=>{stop('cancelled');render();}));}else root.append(button(c.check,'check',()=>void check(),flight!==null));container.replaceChildren(root);}
 async function check(){
  if(disposed||flight)return;const expected=launch();if(expected===null){phase='idle';message='telegram';render();return;}if(win.location?.origin!==ORIGIN){phase='error';message='failed';render();return;}
  const generation=++epoch,controller=new AbortController();let cancel;const cancelled=new Promise((_,reject)=>{cancel=()=>reject(Error('CANCELLED'));});const task={controller,cancel,timer:null,watch:null};flight=task;phase='loading';message='checking';render();
  const current=()=>!disposed&&generation===epoch&&!controller.signal.aborted&&launch()===expected;
  task.timer=later(()=>{controller.abort();cancel();},DEADLINE);
  const watch=()=>{if(flight!==task||disposed)return;if(launch()!==expected){stop('telegram');render();return;}task.watch=later(watch,100);};task.watch=later(watch,100);
  const work=(async()=>{try{if(typeof win.fetch!=='function'||!current())bad();const response=await win.fetch(new URL(PATHS[service],ORIGIN),{method:'POST',headers:{Accept:'application/json','Content-Type':'application/json'},credentials:'omit',cache:'no-store',redirect:'error',referrerPolicy:'no-referrer',signal:controller.signal,body:JSON.stringify({initData:expected})});if(!current()){try{void response.body?.cancel().catch(()=>{});}catch{}bad();}return parseAppCustomerStatus(await read(response,controller.signal,current),service);}finally{if(flight===task){flight=null;cancelTimer(task.timer);cancelTimer(task.watch);if((generation!==epoch||phase!=='loading')&&!disposed)render();}}})();
  try{await Promise.race([work,cancelled]);if(current()){phase='ready';message=service+'Result';render();}}
  catch{if(!disposed&&generation===epoch){phase='error';message=launch()===expected?'failed':'telegram';render();}}
  finally{cancelTimer(task.timer);cancelTimer(task.watch);controller.abort();}
 }
 function suspend(){if(disposed||!flight)return;stop('cancelled');render();}
 function onVisibility(){if(doc.visibilityState==='hidden')suspend();}
 for(const [target,event,handler]of [[win,'pagehide',suspend],[doc,'visibilitychange',onVisibility]])if(typeof target?.addEventListener==='function'){target.addEventListener(event,handler);events.push(()=>target.removeEventListener(event,handler));}
 function dispose(){if(disposed)return;disposed=true;stop('');for(const off of listeners.splice(0))off();for(const off of events.splice(0))off();container.replaceChildren();}
 render();return Object.freeze({refresh:render,dispose});
}
export {COPY as APP_CUSTOMER_STATUS_COPY};
