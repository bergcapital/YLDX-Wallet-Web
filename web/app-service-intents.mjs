// SPDX-License-Identifier: Apache-2.0
// Local, nonsensitive service preparation only. A draft is never a quote, order,
// payment, identity or entitlement. No ambient storage, network or authentication.
import {serviceAvailability} from './service-domain.mjs';

export const APP_SERVICE_INTENT_STORAGE_KEY='yldx-miniapp-local-service-intents-v1';
export const APP_SERVICE_INTENT_SCHEMA='yldx.local-service-intents.v1';
export const APP_SERVICE_INTENT_LIMIT=20;
export const APP_SERVICE_INTENT_MAX_CHARS=16384;
const freeze=value=>{
  if(value&&typeof value==='object'){for(const item of Object.values(value))freeze(item);Object.freeze(value);}
  return value;
};
const fail=code=>{throw Object.assign(new Error(code),{code});};
function plain(value,required,optional=[]){
  if(!value||typeof value!=='object'||Array.isArray(value)||![Object.prototype,null].includes(Object.getPrototypeOf(value)))fail('INVALID_SERVICE_INTENT');
  const allowed=new Set([...required,...optional]);
  for(const key of Reflect.ownKeys(value)){
    const descriptor=Object.getOwnPropertyDescriptor(value,key);
    if(typeof key!=='string'||!allowed.has(key)||!descriptor||!('value'in descriptor)||!descriptor.enumerable)fail('INVALID_SERVICE_INTENT');
  }
  for(const key of required)if(!Object.hasOwn(value,key))fail('INVALID_SERVICE_INTENT');
}
const choices=values=>value=>values.includes(value);
const rules=freeze({
  cards:{finish:choices(['obsidian','aurora','ice','gold','lilac'])},
  sbp:{method:choices(['sbp'])},
  'bank-topup':{method:choices(['bank-card','bank-account','sbp'])},
  qr:{method:choices(['qr'])},
  'bank-withdraw':{method:choices(['bank-card','bank-account','sbp'])},
  // This is a destination preference, not evidence of provider coverage.
  esim:{country:value=>typeof value==='string'&&/^[A-Z]{2}$/.test(value)},
  stars:{quantity:choices([50,100,250,500,1000]),recipient:choices(['self','gift'])},
  premium:{months:choices([3,6,12]),recipient:choices(['self','gift'])},
  steam:{region:choices(['RU','KZ','other'])},
  referrals:{},
  // The actual promo text must never enter this module or its storage key.
  promo:{validShape:value=>typeof value==='boolean'},
});
export const APP_SERVICE_INTENT_IDS=freeze(Object.keys(rules));
function serviceId(value){if(typeof value!=='string'||!Object.hasOwn(rules,value))fail('UNKNOWN_SERVICE_INTENT');return value;}
function preferences(id,value){
  const allowed=rules[serviceId(id)],keys=Object.keys(allowed);plain(value,keys);
  const clean={};
  for(const key of keys){if(!allowed[key](value[key]))fail('INVALID_SERVICE_PREFERENCE');clean[key]=value[key];}
  return freeze(clean);
}
function selection(value){
  plain(value,['serviceId','preferences']);const id=serviceId(value.serviceId);
  return {serviceId:id,preferences:preferences(id,value.preferences)};
}
function localIntent(value){
  plain(value,['serviceId','preferences','status','financialOrder']);
  if(value.financialOrder!==false||!['prepared','review','quote_unavailable','cancelled'].includes(value.status))fail('INVALID_SERVICE_INTENT');
  return freeze({...selection({serviceId:value.serviceId,preferences:value.preferences}),status:value.status,financialOrder:false});
}
export function prepareServiceIntent(value){return freeze({...selection(value),status:'prepared',financialOrder:false});}
export function reviewServiceIntent(value){
  const clean=localIntent(value);if(clean.status==='cancelled')fail('SERVICE_INTENT_CANCELLED');
  return freeze({...clean,status:'review'});
}
export function cancelServiceIntent(value){return freeze({...localIntent(value),status:'cancelled'});}
export function unavailableServiceIntent(value){
  const clean=localIntent(value);if(!['review','quote_unavailable'].includes(clean.status))fail('SERVICE_INTENT_REVIEW_REQUIRED');
  return freeze({...clean,status:'quote_unavailable'});
}

const gates=freeze({
  cards:{family:'cards',codes:['ISSUER_AGREEMENT','COUNTRY_AND_CUSTOMER_ELIGIBILITY','LIVE_TERMS_AND_FEES','VERIFIED_ISSUANCE_AND_REFUNDS'],it:["Un accordo con l’emittente.", "Paesi supportati e requisiti del cliente.", "Condizioni e commissioni aggiornate.", "Emissione e rimborsi verificati."],es:["Un acuerdo con el emisor.", "Países admitidos y requisitos del cliente.", "Condiciones y comisiones vigentes.", "Emisión y reembolsos verificados."],ru:['Договор с эмитентом.','Доступные страны и требования к клиенту.','Действующие условия и комиссии.','Проверенный выпуск и возвраты.'],en:['An issuer agreement.','Supported countries and customer eligibility.','Current terms and fees.','Verified issuance and refunds.']},
  fiat:{family:'fiat',codes:['BANKING_PROVIDER','SUPPORTED_PAYMENT_ROUTE','SERVER_QUOTE_AND_AUTHORIZATION','PAYMENT_RECONCILIATION_AND_REFUNDS'],it:["Un partner bancario o di pagamento.", "Un canale di pagamento supportato.", "Un’offerta verificata e l’autorizzazione dell’operazione.", "Riconciliazione degli accrediti e rimborsi."],es:["Un socio bancario o de pagos.", "Una ruta de pago admitida.", "Una oferta verificada y autorización de la operación.", "Conciliación de abonos y reembolsos."],ru:['Банковский или платёжный партнёр.','Доступный платёжный маршрут.','Проверенное предложение и подтверждение операции.','Сверка зачислений и возвратов.'],en:['A banking or payment partner.','A supported payment route.','A verified quote and operation authorization.','Credit reconciliation and refunds.']},
  esim:{family:'esim',codes:['SUPPLIER_AGREEMENT','LIVE_PACKAGES_AND_COVERAGE','SERVER_QUOTE','VERIFIED_INSTALLATION_TOPUPS_AND_REFUNDS'],it:["Condizioni del fornitore.", "Pacchetti e copertura aggiornati.", "Un’offerta confermata.", "Installazione, ricariche e rimborsi verificati."],es:["Condiciones del proveedor.", "Paquetes y cobertura vigentes.", "Una oferta confirmada.", "Instalación, recargas y reembolsos verificados."],ru:['Условия поставщика.','Действующие пакеты и покрытие.','Подтверждённое предложение.','Проверенные установка, пополнения и возвраты.'],en:['Supplier terms.','Current packages and coverage.','A confirmed quote.','Verified installation, top-ups and refunds.']},
  digital:{family:'digital_goods',codes:['AUTHORIZED_SUPPLIER','PRODUCT_AND_REGION_ELIGIBILITY','TELEGRAM_STARS_CHECKOUT','VERIFIED_DELIVERY_AND_REFUNDS'],it:["Un fornitore autorizzato.", "Disponibilità del prodotto e della regione.", "Acquisto di beni digitali secondo le regole di Telegram Stars.", "Consegna e rimborsi verificati."],es:["Un proveedor autorizado.", "Disponibilidad del producto y de la región.", "Pago de productos digitales según las reglas de Telegram Stars.", "Entrega y reembolsos verificados."],ru:['Разрешённый поставщик.','Доступность товара и региона.','Оформление цифровых товаров по правилам Telegram Stars.','Подтверждённые доставка и возвраты.'],en:['An authorized supplier.','Product and regional eligibility.','Digital-goods checkout following Telegram Stars rules.','Verified delivery and refunds.']},
  programme:{family:null,codes:['PROGRAMME_TERMS','ELIGIBILITY_AND_ATTRIBUTION','VERIFIED_BENEFITS'],it:["Condizioni approvate del programma.", "Disponibilità e regole di applicazione.", "Vantaggi verificati senza promesse di accredito."],es:["Condiciones aprobadas del programa.", "Disponibilidad y reglas de aplicación.", "Ventajas verificadas sin prometer abonos."],ru:['Утверждённые условия программы.','Доступность и правила применения.','Подтверждённые преимущества без обещаний начисления.'],en:['Approved programme terms.','Eligibility and application rules.','Verified benefits without promised accruals.']},
});
function readinessGates(id){
  if(id==='cards')return gates.cards;
  if(['sbp','bank-topup','qr','bank-withdraw'].includes(id))return gates.fiat;
  if(id==='esim')return gates.esim;
  if(['stars','premium','steam'].includes(id))return gates.digital;
  return gates.programme;
}
export function serviceIntentReadiness(value){
  const id=serviceId(value),required=readinessGates(id);
  const availability=required.family?serviceAvailability(null,{family:required.family}):{available:false,reason:'RULES_NOT_CONFIGURED',providerId:null};
  return freeze({status:'API_NOT_CONFIGURED',serviceId:id,available:false,reason:availability.reason,providerId:null,missingGates:[...required.codes],requirements:Object.fromEntries(['en','it','es','ru'].map(locale=>[locale,[...required[locale]]])),quote:null,orderCreated:false});
}
/**
 * Explicit waiting port, not a configurable provider registry. Calling it never
 * issues HTTP, reads credentials or creates a financial order. A future server
 * adapter must use createServiceQuote/openServiceOrder/transitionServiceOrder
 * from service-domain.mjs with authenticated observations and durable authority;
 * these local preferences cannot enable that contract or supply its identity.
 */
export function createUnavailableServiceProvider(){
  return freeze({async requestQuote(value){
    const clean=localIntent(value);
    if(clean.status==='cancelled')fail('SERVICE_INTENT_CANCELLED');
    if(!['review','quote_unavailable'].includes(clean.status))fail('SERVICE_INTENT_REVIEW_REQUIRED');
    return serviceIntentReadiness(clean.serviceId);
  }});
}

const validInteger=value=>Number.isSafeInteger(value)&&value>=0;
function draftId(value){
  if(typeof value!=='string'||!/^intent-[1-9][0-9]{0,15}$/.test(value)||!Number.isSafeInteger(Number(value.slice(7))))fail('UNKNOWN_SERVICE_DRAFT');
  return value;
}
function validateBook(value){
  plain(value,['schema','revision','nextId','drafts']);
  if(value.schema!==APP_SERVICE_INTENT_SCHEMA||!validInteger(value.revision)||!validInteger(value.nextId)||value.nextId<1||value.nextId>value.revision+1||!Array.isArray(value.drafts)||value.drafts.length>APP_SERVICE_INTENT_LIMIT)fail('INVALID_SERVICE_INTENTS');
  const ids=new Set(),revisions=new Set(),drafts=[];
  for(const item of value.drafts){
    plain(item,['id','serviceId','preferences','status','revision']);draftId(item.id);
    if(item.status!=='local_draft'||!validInteger(item.revision)||item.revision<1||item.revision>value.revision||Number(item.id.slice(7))>=value.nextId||ids.has(item.id)||revisions.has(item.revision))fail('INVALID_SERVICE_INTENTS');
    ids.add(item.id);revisions.add(item.revision);
    drafts.push(freeze({id:item.id,...selection({serviceId:item.serviceId,preferences:item.preferences}),status:'local_draft',revision:item.revision}));
  }
  return freeze({schema:APP_SERVICE_INTENT_SCHEMA,revision:value.revision,nextId:value.nextId,drafts});
}
const empty=()=>validateBook({schema:APP_SERVICE_INTENT_SCHEMA,revision:0,nextId:1,drafts:[]});
function options(value){
  plain(value,[],['expectedRevision']);
  if(Object.hasOwn(value,'expectedRevision')&&!validInteger(value.expectedRevision))fail('INVALID_SERVICE_REVISION');
  return value;
}
function requireRevision(state,value){if(Object.hasOwn(value,'expectedRevision')&&value.expectedRevision!==state.revision)fail('SERVICE_INTENTS_CHANGED_RETRY');}

/**
 * Caller-supplied storage capability; only this key is read or changed. Every
 * ordinary mutation validates/reloads, compares prior bytes and verifies its
 * write. This detects known concurrent edits, not atomic cross-tab persistence.
 * Explicit clear can recover a corrupt key. Drafts are never a financial ledger.
 */
export function createServiceIntentStore(storage){
  if(!storage||typeof storage.getItem!=='function'||typeof storage.setItem!=='function'||typeof storage.removeItem!=='function')fail('SERVICE_INTENTS_STORAGE_UNAVAILABLE');
  const rawRead=()=>{try{return storage.getItem(APP_SERVICE_INTENT_STORAGE_KEY);}catch{fail('SERVICE_INTENTS_STORAGE_UNAVAILABLE');}};
  const load=()=>{
    const raw=rawRead();if(raw===null)return {raw,state:empty()};
    if(typeof raw!=='string'||raw.length>APP_SERVICE_INTENT_MAX_CHARS)fail('INVALID_SERVICE_INTENTS');
    let value;try{value=JSON.parse(raw);}catch{fail('INVALID_SERVICE_INTENTS');}
    let state;try{state=validateBook(value);}catch{fail('INVALID_SERVICE_INTENTS');}
    return {raw,state};
  };
  const saveBook=(before,value)=>{
    const clean=validateBook(value),raw=JSON.stringify(clean);
    if(raw.length>APP_SERVICE_INTENT_MAX_CHARS)fail('SERVICE_INTENTS_TOO_LARGE');
    if(rawRead()!==before)fail('SERVICE_INTENTS_CHANGED_RETRY');
    try{storage.setItem(APP_SERVICE_INTENT_STORAGE_KEY,raw);}catch{fail('SERVICE_INTENTS_STORAGE_UNAVAILABLE');}
    if(rawRead()!==raw)fail('SERVICE_INTENTS_NOT_SAVED');return clean;
  };
  const nextRevision=state=>{if(state.revision===Number.MAX_SAFE_INTEGER)fail('SERVICE_INTENT_REVISION_EXHAUSTED');return state.revision+1;};
  return freeze({
    read:()=>load().state,
    list:()=>load().state.drafts,
    get(id){draftId(id);return load().state.drafts.find(item=>item.id===id)??null;},
    save(input,requested={}){
      plain(input,['serviceId','preferences'],['id']);const opt=options(requested);
      const clean=selection({serviceId:input.serviceId,preferences:input.preferences}),{raw,state}=load();requireRevision(state,opt);
      const update=Object.hasOwn(input,'id'),id=update?draftId(input.id):'intent-'+state.nextId;
      const previous=update?state.drafts.find(item=>item.id===id):null;
      if(update&&!previous)fail('UNKNOWN_SERVICE_DRAFT');
      if(previous&&previous.serviceId!==clean.serviceId)fail('SERVICE_DRAFT_TYPE_CHANGED');
      if(!update&&state.drafts.length===APP_SERVICE_INTENT_LIMIT)fail('SERVICE_DRAFT_LIMIT');
      if(!update&&state.nextId===Number.MAX_SAFE_INTEGER)fail('SERVICE_INTENT_REVISION_EXHAUSTED');
      const revision=nextRevision(state),draft=freeze({id,...clean,status:'local_draft',revision});
      saveBook(raw,{...state,revision,nextId:state.nextId+(update?0:1),drafts:update?state.drafts.map(item=>item.id===id?draft:item):[...state.drafts,draft]});return draft;
    },
    remove(id,requested={}){
      draftId(id);const opt=options(requested),{raw,state}=load();requireRevision(state,opt);
      if(!state.drafts.some(item=>item.id===id))fail('UNKNOWN_SERVICE_DRAFT');
      return saveBook(raw,{...state,revision:nextRevision(state),drafts:state.drafts.filter(item=>item.id!==id)}).drafts;
    },
    clear(requested={}){
      const opt=options(requested),raw=rawRead();
      if(Object.hasOwn(opt,'expectedRevision'))requireRevision(load().state,opt);
      if(rawRead()!==raw)fail('SERVICE_INTENTS_CHANGED_RETRY');
      try{storage.removeItem(APP_SERVICE_INTENT_STORAGE_KEY);}catch{fail('SERVICE_INTENTS_STORAGE_UNAVAILABLE');}
      if(rawRead()!==null)fail('SERVICE_INTENTS_NOT_SAVED');return empty();
    },
  });
}

// Human diagnostics are separate from stable machine codes; unknown details are never echoed.
export const APP_SERVICE_INTENT_ERRORS=freeze({
  "en": {
    "INVALID_SERVICE_INTENT": "The selection is invalid. Choose it again.",
    "INVALID_SERVICE_PREFERENCE": "This option is unsupported. Choose an available option.",
    "UNKNOWN_SERVICE_INTENT": "This service is unavailable.",
    "INVALID_SERVICE_INTENTS": "Saved drafts are damaged. You can explicitly remove service drafts only.",
    "UNKNOWN_SERVICE_DRAFT": "This draft is no longer available. Reopen the draft list.",
    "SERVICE_DRAFT_TYPE_CHANGED": "Save the other service as a new draft.",
    "SERVICE_DRAFT_LIMIT": "The draft limit is reached. Remove an old draft first.",
    "INVALID_SERVICE_REVISION": "The draft revision is invalid. Reopen it.",
    "SERVICE_INTENT_REVISION_EXHAUSTED": "Drafts cannot be updated further. You can explicitly clear service drafts.",
    "SERVICE_INTENTS_CHANGED_RETRY": "Drafts changed. Reopen them before saving.",
    "SERVICE_INTENTS_STORAGE_UNAVAILABLE": "Device storage is unavailable. The draft is not saved.",
    "SERVICE_INTENTS_NOT_SAVED": "Saving could not be verified. Reopen the draft list.",
    "SERVICE_INTENTS_TOO_LARGE": "Draft data exceeds the local storage limit.",
    "SERVICE_INTENT_REVIEW_REQUIRED": "Review the exact selection before checking availability.",
    "SERVICE_INTENT_CANCELLED": "Preparation was cancelled. Start again to continue.",
    "SERVICE_DRAFT_CHANGED_REOPEN": "The draft changed. Reopen it before editing or removing it.",
    "SERVICE_INTENTS_UNAVAILABLE": "The draft could not be read or saved. Try again."
  },
  "it": {
    "INVALID_SERVICE_INTENT": "La scelta non è valida. Selezionala di nuovo.",
    "INVALID_SERVICE_PREFERENCE": "Questa opzione non è supportata. Scegline una disponibile.",
    "UNKNOWN_SERVICE_INTENT": "Questo servizio non è disponibile.",
    "INVALID_SERVICE_INTENTS": "Le bozze salvate sono danneggiate. Puoi eliminare esplicitamente solo le bozze dei servizi.",
    "UNKNOWN_SERVICE_DRAFT": "Questa bozza non è più disponibile. Riapri l’elenco.",
    "SERVICE_DRAFT_TYPE_CHANGED": "Salva l’altro servizio come nuova bozza.",
    "SERVICE_DRAFT_LIMIT": "Hai raggiunto il limite. Elimina prima una vecchia bozza.",
    "INVALID_SERVICE_REVISION": "La versione della bozza non è valida. Riaprila.",
    "SERVICE_INTENT_REVISION_EXHAUSTED": "Non è possibile aggiornare ancora le bozze. Puoi eliminarle esplicitamente.",
    "SERVICE_INTENTS_CHANGED_RETRY": "Le bozze sono cambiate. Riaprile prima di salvare.",
    "SERVICE_INTENTS_STORAGE_UNAVAILABLE": "La memoria del dispositivo non è disponibile. La bozza non è salvata.",
    "SERVICE_INTENTS_NOT_SAVED": "Impossibile verificare il salvataggio. Riapri l’elenco delle bozze.",
    "SERVICE_INTENTS_TOO_LARGE": "Le bozze superano il limite di memoria locale.",
    "SERVICE_INTENT_REVIEW_REQUIRED": "Controlla la scelta esatta prima di verificare la disponibilità.",
    "SERVICE_INTENT_CANCELLED": "La preparazione è stata annullata. Ricomincia per continuare.",
    "SERVICE_DRAFT_CHANGED_REOPEN": "La bozza è cambiata. Riaprila prima di modificarla o eliminarla.",
    "SERVICE_INTENTS_UNAVAILABLE": "Impossibile leggere o salvare la bozza. Riprova."
  },
  "es": {
    "INVALID_SERVICE_INTENT": "La selección no es válida. Elígela de nuevo.",
    "INVALID_SERVICE_PREFERENCE": "Esta opción no es compatible. Elige una disponible.",
    "UNKNOWN_SERVICE_INTENT": "Este servicio no está disponible.",
    "INVALID_SERVICE_INTENTS": "Los borradores guardados están dañados. Puedes eliminar expresamente solo los borradores de servicios.",
    "UNKNOWN_SERVICE_DRAFT": "Este borrador ya no está disponible. Vuelve a abrir la lista.",
    "SERVICE_DRAFT_TYPE_CHANGED": "Guarda el otro servicio como un borrador nuevo.",
    "SERVICE_DRAFT_LIMIT": "Se ha alcanzado el límite. Elimina primero un borrador antiguo.",
    "INVALID_SERVICE_REVISION": "La revisión del borrador no es válida. Vuelve a abrirlo.",
    "SERVICE_INTENT_REVISION_EXHAUSTED": "Los borradores ya no se pueden actualizar. Puedes eliminarlos expresamente.",
    "SERVICE_INTENTS_CHANGED_RETRY": "Los borradores han cambiado. Vuelve a abrirlos antes de guardar.",
    "SERVICE_INTENTS_STORAGE_UNAVAILABLE": "El almacenamiento del dispositivo no está disponible. El borrador no se ha guardado.",
    "SERVICE_INTENTS_NOT_SAVED": "No se pudo verificar el guardado. Vuelve a abrir la lista de borradores.",
    "SERVICE_INTENTS_TOO_LARGE": "Los borradores superan el límite de almacenamiento local.",
    "SERVICE_INTENT_REVIEW_REQUIRED": "Revisa la selección exacta antes de comprobar la disponibilidad.",
    "SERVICE_INTENT_CANCELLED": "La preparación se ha cancelado. Empieza de nuevo para continuar.",
    "SERVICE_DRAFT_CHANGED_REOPEN": "El borrador ha cambiado. Vuelve a abrirlo antes de editarlo o eliminarlo.",
    "SERVICE_INTENTS_UNAVAILABLE": "No se pudo leer ni guardar el borrador. Reinténtalo."
  },
  "ru": {
    "INVALID_SERVICE_INTENT": "Выбор некорректен. Выберите заново.",
    "INVALID_SERVICE_PREFERENCE": "Этот вариант не поддерживается. Выберите доступный.",
    "UNKNOWN_SERVICE_INTENT": "Этот сервис недоступен.",
    "INVALID_SERVICE_INTENTS": "Сохранённые черновики повреждены. Можно явно удалить только черновики сервисов.",
    "UNKNOWN_SERVICE_DRAFT": "Черновик больше недоступен. Откройте список заново.",
    "SERVICE_DRAFT_TYPE_CHANGED": "Сохраните другой сервис новым черновиком.",
    "SERVICE_DRAFT_LIMIT": "Достигнут лимит черновиков. Сначала удалите старый.",
    "INVALID_SERVICE_REVISION": "Версия черновика некорректна. Откройте его заново.",
    "SERVICE_INTENT_REVISION_EXHAUSTED": "Дальнейшее обновление невозможно. Можно явно очистить черновики сервисов.",
    "SERVICE_INTENTS_CHANGED_RETRY": "Черновики изменились. Откройте их заново перед сохранением.",
    "SERVICE_INTENTS_STORAGE_UNAVAILABLE": "Хранилище устройства недоступно. Черновик не сохранён.",
    "SERVICE_INTENTS_NOT_SAVED": "Сохранение не подтверждено. Откройте список черновиков.",
    "SERVICE_INTENTS_TOO_LARGE": "Черновики превышают локальный лимит хранения.",
    "SERVICE_INTENT_REVIEW_REQUIRED": "Проверьте точный выбор перед проверкой доступности.",
    "SERVICE_INTENT_CANCELLED": "Подготовка отменена. Для продолжения начните заново.",
    "SERVICE_DRAFT_CHANGED_REOPEN": "Черновик изменился. Откройте его заново перед изменением или удалением.",
    "SERVICE_INTENTS_UNAVAILABLE": "Не удалось прочитать или сохранить черновик. Попробуйте снова."
  }
});
export function serviceIntentErrorMessage(error,locale='en'){
  const language=['en','it','es','ru'].includes(locale)?locale:'en';
  const code=typeof error==='string'?error:Object.getOwnPropertyDescriptor(error??{},'code')?.value;
  return APP_SERVICE_INTENT_ERRORS[language][typeof code==='string'&&Object.hasOwn(APP_SERVICE_INTENT_ERRORS[language],code)?code:'SERVICE_INTENTS_UNAVAILABLE'];
}
