// SPDX-License-Identifier: Apache-2.0
// Explicit, public TON mainnet observations only; never a signer or valuation.
import {parseTonAddress} from './ton-domain.mjs';

const SOURCE='https://toncenter.com/api/v3/jetton/wallets';
const MAX_BYTES=65536,MAX_BALANCE=(1n<<256n)-1n,MAX_LT=(1n<<64n)-1n;
const COPY={
  en:{title:'TON tokens · jettons',intro:'Read public jetton-wallet rows for the address above through YLDX and Toncenter. The same public-read consent applies.',load:'Load tokens',refresh:'Refresh tokens',loading:'Reading public token balances…',cancel:'Cancel token loading',cancelled:'Token loading cancelled.',consent:'Allow the public lookup above before loading tokens.',invalid:'Enter a valid TON mainnet address above.',failed:'Token balances could not be verified. No zero balance is assumed.',expired:'The token observation expired. Load tokens again.',observed:'Public observation',empty:'No jetton-wallet rows were returned for this address. This does not establish that the wallet has no assets.',partial:'Partial list: up to 50 jetton wallets are shown; more may exist.',complete:'The returned jetton-wallet page is complete. It is not a complete valuation of this wallet.',unknownName:'Unnamed token',unverified:'Unverified token metadata',amount:'Token quantity',atomic:'Atomic units · token decimals unknown',master:'Jetton master address',wallet:'Jetton wallet address',owner:'Owner address',lt:'Last transaction logical time',unknownLt:'Not provided',boundary:'Names and symbols are unverified provider metadata. A symbol does not prove a token’s identity; check the master address. No USD value, LP classification, yield, signing or transfer is provided.'},
  it:{title:'Token TON · jetton',intro:'Consulta le righe pubbliche dei wallet jetton per l’indirizzo sopra tramite YLDX e Toncenter. Vale lo stesso consenso alla lettura pubblica.',load:'Carica token',refresh:'Aggiorna token',loading:'Lettura dei saldi pubblici dei token…',cancel:'Annulla caricamento token',cancelled:'Caricamento dei token annullato.',consent:'Autorizza la consultazione pubblica sopra prima di caricare i token.',invalid:'Inserisci sopra un indirizzo TON mainnet valido.',failed:'Impossibile verificare i saldi dei token. Non si presume un saldo pari a zero.',expired:'L’osservazione dei token è scaduta. Ricarica i token.',observed:'Osservazione pubblica',empty:'Non sono state restituite righe di wallet jetton per questo indirizzo. Ciò non dimostra l’assenza di asset.',partial:'Elenco parziale: sono mostrati al massimo 50 wallet jetton; potrebbero essercene altri.',complete:'La pagina dei wallet jetton restituita è completa. Non è una valutazione completa di questo portafoglio.',unknownName:'Token senza nome',unverified:'Metadati del token non verificati',amount:'Quantità di token',atomic:'Unità atomiche · decimali del token sconosciuti',master:'Indirizzo master jetton',wallet:'Indirizzo wallet jetton',owner:'Indirizzo del proprietario',lt:'Tempo logico dell’ultima transazione',unknownLt:'Non fornito',boundary:'Nomi e simboli sono metadati del fornitore non verificati. Il simbolo non prova l’identità del token: controlla l’indirizzo master. Non sono forniti valore in USD, classificazione LP, rendimento, firma o trasferimento.'},
  es:{title:'Tokens TON · jettons',intro:'Consulta las filas públicas de carteras jetton de la dirección anterior a través de YLDX y Toncenter. Se aplica el mismo consentimiento de consulta pública.',load:'Cargar tokens',refresh:'Actualizar tokens',loading:'Consultando saldos públicos de tokens…',cancel:'Cancelar carga de tokens',cancelled:'Carga de tokens cancelada.',consent:'Autoriza la consulta pública anterior antes de cargar tokens.',invalid:'Introduce arriba una dirección TON mainnet válida.',failed:'No se han podido verificar los saldos de tokens. No se presupone un saldo cero.',expired:'La observación de tokens ha caducado. Vuelve a cargar los tokens.',observed:'Observación pública',empty:'No se devolvieron filas de carteras jetton para esta dirección. Esto no demuestra que la cartera carezca de activos.',partial:'Lista parcial: se muestran hasta 50 carteras jetton; puede haber más.',complete:'La página de carteras jetton devuelta está completa. No es una valoración completa de esta cartera.',unknownName:'Token sin nombre',unverified:'Metadatos del token sin verificar',amount:'Cantidad de tokens',atomic:'Unidades atómicas · decimales del token desconocidos',master:'Dirección maestra del jetton',wallet:'Dirección de la cartera jetton',owner:'Dirección del propietario',lt:'Tiempo lógico de la última transacción',unknownLt:'No proporcionado',boundary:'Los nombres y símbolos son metadatos del proveedor sin verificar. Un símbolo no demuestra la identidad del token: comprueba la dirección maestra. No se ofrecen valor en USD, clasificación LP, rendimiento, firma ni transferencia.'},
  ru:{title:'Токены TON · jettons',intro:'Публичные записи jetton-кошельков этого адреса запрашиваются через YLDX у Toncenter. Используется согласие на публичный запрос выше.',load:'Загрузить токены',refresh:'Обновить токены',loading:'Проверяем публичные балансы токенов…',cancel:'Отменить загрузку токенов',cancelled:'Загрузка токенов отменена.',consent:'Разрешите публичный запрос выше перед загрузкой токенов.',invalid:'Укажите выше корректный адрес TON mainnet.',failed:'Балансы токенов не удалось проверить. Нулевой баланс не предполагается.',expired:'Срок актуальности токенов истёк. Загрузите их заново.',observed:'Публичное наблюдение',empty:'Для этого адреса не получено записей jetton-кошельков. Это не доказывает отсутствие активов.',partial:'Частичный список: показано до 50 jetton-кошельков; их может быть больше.',complete:'Полученная страница jetton-кошельков полна. Это не полная оценка активов кошелька.',unknownName:'Токен без названия',unverified:'Непроверенные метаданные токена',amount:'Количество токенов',atomic:'Атомарные единицы · число знаков токена неизвестно',master:'Master-адрес jetton',wallet:'Адрес jetton-кошелька',owner:'Адрес владельца',lt:'Логическое время последней транзакции',unknownLt:'Не предоставлено',boundary:'Названия и символы — непроверенные метаданные поставщика. Символ не подтверждает подлинность токена; сверяйте master-адрес. Здесь нет оценки в USD, определения LP, доходности, подписи или перевода.'},
};
const bad=()=>{throw new Error('INVALID_PUBLIC_JETTON_OBSERVATION');};
function exact(value,keys){if(!value||typeof value!=='object'||Array.isArray(value)||Object.keys(value).sort().join(',')!==keys.slice().sort().join(','))bad();}
function raw(value){if(typeof value!=='string'||!/^0:[0-9a-f]{64}$/.test(value)||parseTonAddress(value,{allowRaw:true}).raw!==value)bad();return value;}
function uint(value,max){if(typeof value!=='string'||value.length>78||!/^(?:0|[1-9][0-9]*)$/.test(value)||BigInt(value)>max)bad();return value;}
function metadataText(value,max){if(value===null)return null;if(typeof value!=='string'||!value||value!==value.trim()||value.length>max||/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069<>]/.test(value)||/(?:https?|data|javascript|ipfs):|(?:^|\s)www\./i.test(value))bad();return value;}
function parse(value,address,now){
  if(!Number.isSafeInteger(now)||now<0)bad();
  exact(value,['schema','network','address','source','observedAt','expiresAt','jettons','complete','truncated']);
  if(value.schema!=='yldx.ton-mainnet-jettons.v1'||value.network!=='-239'||value.address!==address||value.source!==SOURCE||typeof value.complete!=='boolean'||typeof value.truncated!=='boolean'||value.complete===value.truncated)bad();
  const at=Date.parse(value.observedAt),until=Date.parse(value.expiresAt);
  if(typeof value.observedAt!=='string'||typeof value.expiresAt!=='string'||!Number.isFinite(at)||!Number.isFinite(until)||new Date(at).toISOString()!==value.observedAt||new Date(until).toISOString()!==value.expiresAt||until-at!==30000||now<at-5000||now>=until)bad();
  if(!Array.isArray(value.jettons)||value.jettons.length>50||value.truncated&&value.jettons.length!==50)bad();
  const seen=new Set(),masters=new Set(),jettons=value.jettons.map(item=>{
    exact(item,['walletAddress','masterAddress','ownerAddress','balanceAtomic','lastTransactionLt','metadata']);
    const walletAddress=raw(item.walletAddress),masterAddress=raw(item.masterAddress),ownerAddress=raw(item.ownerAddress);
    if(ownerAddress!==address||seen.has(walletAddress)||masters.has(masterAddress))bad();seen.add(walletAddress);masters.add(masterAddress);
    const balanceAtomic=uint(item.balanceAtomic,MAX_BALANCE),lastTransactionLt=item.lastTransactionLt===null?null:uint(item.lastTransactionLt,MAX_LT);
    exact(item.metadata,['name','symbol','decimals','verified']);const m=item.metadata;
    if(m.verified!==false||m.decimals!==null&&(!Number.isSafeInteger(m.decimals)||m.decimals<0||m.decimals>255))bad();
    return Object.freeze({walletAddress,masterAddress,ownerAddress,balanceAtomic,lastTransactionLt,metadata:Object.freeze({name:metadataText(m.name,80),symbol:metadataText(m.symbol,16),decimals:m.decimals,verified:false})});
  });
  return Object.freeze({...value,jettons:Object.freeze(jettons)});
}
function amount(atomic,decimals){
  if(decimals===null)return atomic;
  if(decimals===0)return atomic;
  const digits=atomic.padStart(decimals+1,'0'),fraction=digits.slice(-decimals).replace(/0+$/,'');
  return digits.slice(0,-decimals)+(fraction?'.'+fraction:'');
}
async function json(response,signal){
  const length=response.headers.get('content-length');
  if(!response.ok||response.headers.get('content-type')?.split(';')[0].trim().toLowerCase()!=='application/json'||length!==null&&(!/^\d+$/.test(length)||Number(length)>MAX_BYTES)){void response.body?.cancel().catch(()=>{});bad();}
  const reader=response.body?.getReader();if(!reader)bad();const decoder=new TextDecoder('utf-8',{fatal:true});let text='',bytes=0;
  try{for(;;){signal.throwIfAborted();const part=await reader.read();signal.throwIfAborted();if(part.done)break;bytes+=part.value.byteLength;if(bytes>MAX_BYTES)bad();text+=decoder.decode(part.value,{stream:true});}text+=decoder.decode();return JSON.parse(text);}
  catch(error){void reader.cancel().catch(()=>{});throw error;}finally{try{reader.releaseLock();}catch{}}
}

/** Shares the host's public address and consent; no SDK, identity or automatic read. */
export function mountAppTonJettons({document:doc,window:win,container,getLocale=()=> 'en',getAddress=()=> '',isConsented=()=>false,now=()=>Date.now()}={}){
  if(!doc?.createElement||!container?.replaceChildren)throw new Error('JETTON_VIEW_REQUIRES_DOM');
  let disposed=false,phase='idle',data=null,message='',generation=0,flight=null,expiryTimer=null;const listeners=[];
  const language=()=>{const value=getLocale();return typeof value==='string'&&Object.hasOwn(COPY,value)?value:'en';};
  const node=(tag,className,text)=>{const el=doc.createElement(tag);if(className)el.className=className;if(text!==undefined)el.textContent=String(text);return el;};
  const later=(fn,ms)=>typeof win?.setTimeout==='function'?win.setTimeout(fn,ms):globalThis.setTimeout(fn,ms),cancelTimer=token=>typeof win?.clearTimeout==='function'?win.clearTimeout(token):globalThis.clearTimeout(token);
  const allowed=()=>{try{return isConsented()===true;}catch{return false;}};
  function address(){const parsed=parseTonAddress(getAddress().trim(),{allowRaw:true});if(parsed.testOnly===true)bad();return parsed.raw;}
  function clear(){for(const off of listeners.splice(0))off();}
  function clearExpiry(){if(expiryTimer!==null){cancelTimer(expiryTimer);expiryTimer=null;}}
  function stop(){generation++;clearExpiry();const previous=flight;flight=null;if(previous){cancelTimer(previous.timer);previous.controller.abort();previous.cancel();}}
  function button(label,id,fn,disabled=false){const el=node('button','app-cards-public-button',label);el.type='button';el.disabled=disabled;el.setAttribute('data-ton-jettons-action',id);const epoch=generation,handler=()=>{if(!disposed&&epoch===generation&&!el.disabled)void fn();};el.addEventListener('click',handler);listeners.push(()=>el.removeEventListener('click',handler));return el;}
  function contextMatches(expected){try{return allowed()&&address()===expected;}catch{return false;}}
  function render(){
    if(disposed)return;clearExpiry();const time=now();
    if(data&&!contextMatches(data.address)){data=null;phase='idle';message='';}
    if(data&&(!Number.isSafeInteger(time)||time<0||time>=Date.parse(data.expiresAt)||time<Date.parse(data.observedAt)-5000)){data=null;phase='error';message='expired';}
    clear();const c=COPY[language()],root=node('section','app-cards-public app-wallet-jettons');root.setAttribute('lang',language());root.setAttribute('data-ton-jettons-state',phase);
    root.append(node('h3','app-cards-public-title',c.title),node('p','app-cards-public-note',c.intro));
    if(phase==='loading'){root.setAttribute('aria-busy','true');root.append(node('p','app-cards-public-status',c.loading),button(c.cancel,'cancel',()=>{stop();data=null;phase='idle';message='cancelled';render();}));}
    else{
      if(message){const status=node('p','app-cards-public-status',c[message]);status.setAttribute('role',phase==='error'?'alert':'status');root.append(status);}
      if(data){root.append(node('p','app-cards-public-time',c.observed+' · '+data.observedAt),node('p','app-cards-public-note',data.truncated?c.partial:c.complete));
        if(!data.jettons.length)root.append(node('p','app-cards-public-note',c.empty));
        for(const row of data.jettons){const card=node('article','app-cards-public-product'),m=row.metadata;card.append(node('h4','',m.name??c.unknownName));if(m.symbol!==null)card.append(node('p','app-cards-public-note',m.symbol));card.append(node('p','app-cards-public-note',c.unverified),node('p','app-wallet-balance',c.amount+': '+amount(row.balanceAtomic,m.decimals)));if(m.decimals===null)card.append(node('p','app-cards-public-note',c.atomic));
          for(const [label,value]of [[c.master,row.masterAddress],[c.wallet,row.walletAddress],[c.owner,row.ownerAddress],[c.lt,row.lastTransactionLt??c.unknownLt]])card.append(node('p','app-wallet-address',label+': '+value));root.append(card);}
        root.append(node('small','app-cards-public-note',SOURCE));
      }
      root.append(button(data?c.refresh:c.load,'load',load,!allowed()));if(!allowed())root.append(node('p','app-cards-public-note',c.consent));
    }
    root.append(node('p','app-cards-public-boundary',c.boundary));container.replaceChildren(root);
    if(data)expiryTimer=later(()=>{expiryTimer=null;render();},Math.max(1,Date.parse(data.expiresAt)-time));
  }
  async function load(){
    if(disposed||phase==='loading'||!allowed())return;stop();data=null;message='';let target;
    try{target=address();}catch{phase='error';message='invalid';render();return;}
    const epoch=generation,controller=new AbortController();let cancel;
    const stopped=new Promise((_,reject)=>{cancel=()=>reject(Error('CANCELLED'));});
    const timer=later(()=>{controller.abort();cancel();},8500);flight={controller,cancel,timer};phase='loading';render();
    try{
      const task=async()=>{if(typeof win?.fetch!=='function')bad();const url=new URL('/api/ton/mainnet/jettons',win.location.origin);url.searchParams.set('address',target);
        const response=await win.fetch(url,{method:'GET',headers:{Accept:'application/json'},credentials:'omit',cache:'no-store',redirect:'error',referrerPolicy:'no-referrer',signal:controller.signal});return parse(await json(response,controller.signal),target,now());};
      const result=await Promise.race([task(),stopped]);if(disposed||epoch!==generation||controller.signal.aborted)return;
      if(!contextMatches(target)){contextChanged();return;}data=result;phase='ready';render();
    }catch{if(!disposed&&epoch===generation){data=null;phase='error';message='failed';render();}}
    finally{cancelTimer(timer);controller.abort();if(epoch===generation)flight=null;}
  }
  function contextChanged(){if(disposed)return;stop();data=null;phase='idle';message='';render();}
  function dispose(){if(disposed)return;disposed=true;stop();clear();data=null;container.replaceChildren();}
  render();return Object.freeze({refresh:render,contextChanged,dispose});
}
