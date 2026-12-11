// SPDX-License-Identifier: Apache-2.0
// Explicit, indexed public TON mainnet history; never local testnet history or settlement.
import {parseTonAddress} from './ton-domain.mjs';

const SOURCE='https://toncenter.com/api/v3/transactions';
const MAX_BYTES=16384,MAX_COINS=(1n<<120n)-1n,MAX_LT=(1n<<64n)-1n;
const COPY={
 en:{title:'TON mainnet · public history',intro:'Indexed account transactions for the address above. This is separate from local testnet transfer history.',load:'Load mainnet history',refresh:'Refresh mainnet history',loading:'Reading public account transactions…',cancel:'Cancel history loading',cancelled:'History loading cancelled.',consent:'Allow the public lookup above before loading history.',invalid:'Enter a valid TON mainnet address above.',failed:'Public history could not be verified. No transaction outcome is assumed.',expired:'The history observation expired. Load it again.',observed:'Public observation',empty:'The indexer returned no transactions on this page. This is not proof of no account activity.',partial:'Partial page: the latest 20 indexed transactions are shown; more exist.',complete:'No additional row was returned on this indexed page. Indexing may lag.',transaction:'Indexed account transaction',hash:'Transaction hash',lt:'Logical time',time:'Transaction time (UTC)',fees:'Account transaction fee',aborted:'Execution marked aborted',notAborted:'Execution not marked aborted',unknown:'Execution flag not provided',boundary:'An indexed account transaction is not proof of recipient delivery, finality, settlement, a token transfer or profit. Message contents and remote artwork are not fetched or displayed. No signing or payment is available here.'},
 it:{title:'TON mainnet · cronologia pubblica',intro:'Transazioni indicizzate dell’indirizzo sopra. Questa vista è separata dalla cronologia locale dei trasferimenti testnet.',load:'Carica cronologia mainnet',refresh:'Aggiorna cronologia mainnet',loading:'Lettura delle transazioni pubbliche…',cancel:'Annulla caricamento cronologia',cancelled:'Caricamento della cronologia annullato.',consent:'Autorizza la consultazione pubblica sopra prima di caricare la cronologia.',invalid:'Inserisci sopra un indirizzo TON mainnet valido.',failed:'Impossibile verificare la cronologia pubblica. Non si presume alcun esito della transazione.',expired:'L’osservazione della cronologia è scaduta. Ricaricala.',observed:'Osservazione pubblica',empty:'L’indicizzatore non ha restituito transazioni in questa pagina. Non prova l’assenza di attività.',partial:'Pagina parziale: sono mostrate le ultime 20 transazioni indicizzate; ne esistono altre.',complete:'Non è stata restituita un’altra riga in questa pagina indicizzata. L’indicizzazione può essere in ritardo.',transaction:'Transazione indicizzata del conto',hash:'Hash della transazione',lt:'Tempo logico',time:'Ora della transazione (UTC)',fees:'Commissione della transazione del conto',aborted:'Esecuzione segnalata come interrotta',notAborted:'Esecuzione non segnalata come interrotta',unknown:'Indicatore di esecuzione non fornito',boundary:'Una transazione indicizzata non prova la consegna al destinatario, la finalità, il regolamento, un trasferimento di token o un profitto. I contenuti dei messaggi e le immagini remote non vengono recuperati né mostrati. Qui non sono disponibili firma o pagamento.'},
 es:{title:'TON mainnet · historial público',intro:'Transacciones indexadas de la dirección anterior. Esta vista es independiente del historial local de transferencias testnet.',load:'Cargar historial mainnet',refresh:'Actualizar historial mainnet',loading:'Consultando transacciones públicas…',cancel:'Cancelar carga del historial',cancelled:'Carga del historial cancelada.',consent:'Autoriza la consulta pública anterior antes de cargar el historial.',invalid:'Introduce arriba una dirección TON mainnet válida.',failed:'No se pudo verificar el historial público. No se presupone ningún resultado de la transacción.',expired:'La observación del historial ha caducado. Vuelve a cargarla.',observed:'Observación pública',empty:'El indexador no devolvió transacciones en esta página. Esto no demuestra la ausencia de actividad.',partial:'Página parcial: se muestran las últimas 20 transacciones indexadas; existen más.',complete:'No se devolvió otra fila en esta página indexada. La indexación puede retrasarse.',transaction:'Transacción indexada de la cuenta',hash:'Hash de la transacción',lt:'Tiempo lógico',time:'Hora de la transacción (UTC)',fees:'Comisión de la transacción de la cuenta',aborted:'Ejecución marcada como abortada',notAborted:'Ejecución no marcada como abortada',unknown:'Indicador de ejecución no proporcionado',boundary:'Una transacción indexada no demuestra entrega al destinatario, finalidad, liquidación, transferencia de tokens ni beneficio. No se consultan ni muestran contenidos de mensajes o imágenes remotas. Aquí no se firma ni se paga.'},
 ru:{title:'TON mainnet · публичная история',intro:'Индексированные транзакции адреса выше. Это отдельный просмотр, не локальная история testnet-переводов.',load:'Загрузить историю mainnet',refresh:'Обновить историю mainnet',loading:'Проверяем публичные транзакции адреса…',cancel:'Отменить загрузку истории',cancelled:'Загрузка истории отменена.',consent:'Разрешите публичный запрос выше перед загрузкой истории.',invalid:'Укажите выше корректный адрес TON mainnet.',failed:'Публичную историю не удалось проверить. Исход транзакции не предполагается.',expired:'Срок актуальности истории истёк. Загрузите её заново.',observed:'Публичное наблюдение',empty:'Индексатор не вернул транзакций на этой странице. Это не доказывает отсутствие активности.',partial:'Частичная страница: показаны последние 20 индексированных транзакций; есть и другие.',complete:'Дополнительная запись на этой индексированной странице не получена. Индексация может отставать.',transaction:'Индексированная транзакция адреса',hash:'Хэш транзакции',lt:'Логическое время',time:'Время транзакции (UTC)',fees:'Комиссия транзакции адреса',aborted:'Исполнение отмечено как прерванное',notAborted:'Исполнение не отмечено как прерванное',unknown:'Флаг исполнения не предоставлен',boundary:'Индексированная транзакция не доказывает доставку получателю, финальность, расчёт, перевод токенов или прибыль. Содержимое сообщений и внешние изображения не запрашиваются и не показываются. Подпись и оплата здесь недоступны.'},
};
const bad=()=>{throw new Error('INVALID_PUBLIC_TRANSACTION_OBSERVATION');};
function exact(value,keys){if(!value||typeof value!=='object'||Array.isArray(value)||Object.keys(value).sort().join(',')!==keys.slice().sort().join(','))bad();}
function raw(value){if(typeof value!=='string'||!/^0:[0-9a-f]{64}$/.test(value)||parseTonAddress(value,{allowRaw:true}).raw!==value)bad();return value;}
function uint(value,max){if(typeof value!=='string'||value.length>78||!/^(?:0|[1-9][0-9]*)$/.test(value)||BigInt(value)>max)bad();return value;}
function parse(value,address,now){
 if(!Number.isSafeInteger(now)||now<0)bad();exact(value,['schema','network','address','source','observedAt','expiresAt','transactions','complete','truncated']);
 if(value.schema!=='yldx.ton-mainnet-transactions.v1'||value.network!=='-239'||value.address!==address||value.source!==SOURCE||typeof value.complete!=='boolean'||typeof value.truncated!=='boolean'||value.complete===value.truncated)bad();
 const at=Date.parse(value.observedAt),until=Date.parse(value.expiresAt);if(typeof value.observedAt!=='string'||typeof value.expiresAt!=='string'||!Number.isFinite(at)||!Number.isFinite(until)||new Date(at).toISOString()!==value.observedAt||new Date(until).toISOString()!==value.expiresAt||until-at!==30000||now<at-5000||now>=until)bad();
 if(!Array.isArray(value.transactions)||value.transactions.length>20||value.truncated&&value.transactions.length!==20)bad();const seen=new Set();let previous=null;
 const transactions=value.transactions.map(row=>{exact(row,['hash','logicalTime','timestamp','totalFeesNano','aborted']);if(typeof row.hash!=='string'||!/^[0-9a-f]{64}$/.test(row.hash)||seen.has(row.hash)||!Number.isSafeInteger(row.timestamp)||row.timestamp<0||row.timestamp>4294967295||row.timestamp>Math.floor(at/1000)+300||row.aborted!==null&&typeof row.aborted!=='boolean')bad();seen.add(row.hash);const logicalTime=uint(row.logicalTime,MAX_LT),totalFeesNano=uint(row.totalFeesNano,MAX_COINS);if(previous!==null&&BigInt(logicalTime)>=previous)bad();previous=BigInt(logicalTime);return Object.freeze({...row,logicalTime,totalFeesNano});});return Object.freeze({...value,transactions:Object.freeze(transactions)});
}
function fees(atomic){const digits=atomic.padStart(10,'0'),fraction=digits.slice(-9).replace(/0+$/,'');return digits.slice(0,-9)+(fraction?'.'+fraction:'');}
async function json(response,signal){
  const length=response.headers.get('content-length');
  if(!response.ok||response.redirected||response.headers.get('content-type')?.split(';')[0].trim().toLowerCase()!=='application/json'||length!==null&&(!/^\d+$/.test(length)||Number(length)>MAX_BYTES)){void response.body?.cancel().catch(()=>{});bad();}
  const reader=response.body?.getReader();if(!reader)bad();const decoder=new TextDecoder('utf-8',{fatal:true});let text='',bytes=0;
  try{for(;;){signal.throwIfAborted();const part=await reader.read();signal.throwIfAborted();if(part.done)break;if(!(part.value instanceof Uint8Array))bad();bytes+=part.value.byteLength;if(bytes>MAX_BYTES)bad();text+=decoder.decode(part.value,{stream:true});}text+=decoder.decode();return JSON.parse(text);}
  catch(error){void reader.cancel().catch(()=>{});throw error;}finally{try{reader.releaseLock();}catch{}}
}

/** Shares the host's public address and consent; no SDK, identity or automatic read. */
export function mountAppTonTransactions({document:doc,window:win,container,getLocale=()=> 'en',getAddress=()=> '',isConsented=()=>false,now=()=>Date.now()}={}){
  if(!doc?.createElement||!container?.replaceChildren)throw new Error('TRANSACTIONS_VIEW_REQUIRES_DOM');
  let disposed=false,phase='idle',data=null,message='',generation=0,flight=null,expiryTimer=null;const listeners=[];
  const language=()=>{const value=getLocale();return typeof value==='string'&&Object.hasOwn(COPY,value)?value:'en';};
  const node=(tag,className,text)=>{const el=doc.createElement(tag);if(className)el.className=className;if(text!==undefined)el.textContent=String(text);return el;};
  const later=(fn,ms)=>typeof win?.setTimeout==='function'?win.setTimeout(fn,ms):globalThis.setTimeout(fn,ms),cancelTimer=token=>typeof win?.clearTimeout==='function'?win.clearTimeout(token):globalThis.clearTimeout(token);
  const allowed=()=>{try{return isConsented()===true;}catch{return false;}};
  function address(){const parsed=parseTonAddress(getAddress().trim(),{allowRaw:true});if(parsed.testOnly===true)bad();return parsed.raw;}
  function clear(){for(const off of listeners.splice(0))off();}
  function clearExpiry(){if(expiryTimer!==null){cancelTimer(expiryTimer);expiryTimer=null;}}
  function stop(){generation++;clearExpiry();const previous=flight;flight=null;if(previous){cancelTimer(previous.timer);previous.controller.abort();previous.cancel();}}
  function button(label,id,fn,disabled=false){const el=node('button','app-cards-public-button',label);el.type='button';el.disabled=disabled;el.setAttribute('data-ton-transactions-action',id);const epoch=generation,handler=()=>{if(!disposed&&epoch===generation&&!el.disabled)void fn();};el.addEventListener('click',handler);listeners.push(()=>el.removeEventListener('click',handler));return el;}
  function contextMatches(expected){try{return allowed()&&address()===expected;}catch{return false;}}
  function render(){
    if(disposed)return;clearExpiry();const time=now();
    if(data&&!contextMatches(data.address)){data=null;phase='idle';message='';}
    if(data&&(!Number.isSafeInteger(time)||time<0||time>=Date.parse(data.expiresAt)||time<Date.parse(data.observedAt)-5000)){data=null;phase='error';message='expired';}
    clear();const c=COPY[language()],root=node('section','app-cards-public app-wallet-transactions');root.setAttribute('lang',language());root.setAttribute('data-ton-transactions-state',phase);
    root.append(node('h3','app-cards-public-title',c.title),node('p','app-cards-public-note',c.intro));
    if(phase==='loading'){root.setAttribute('aria-busy','true');root.append(node('p','app-cards-public-status',c.loading),button(c.cancel,'cancel',()=>{stop();data=null;phase='idle';message='cancelled';render();}));}
    else{
      if(message){const status=node('p','app-cards-public-status',c[message]);status.setAttribute('role',phase==='error'?'alert':'status');root.append(status);}
      if(data){root.append(node('p','app-cards-public-time',c.observed+' · '+data.observedAt),node('p','app-cards-public-note',data.truncated?c.partial:c.complete));
        if(!data.transactions.length)root.append(node('p','app-cards-public-note',c.empty));
        for(const row of data.transactions){const card=node('article','app-cards-public-product');card.append(node('h4','',c.transaction),node('p','app-wallet-address',c.hash+': '+row.hash),node('p','app-cards-public-note',c.time+': '+new Date(row.timestamp*1000).toISOString()),node('p','app-wallet-address',c.lt+': '+row.logicalTime),node('p','app-cards-public-note',c.fees+': '+fees(row.totalFeesNano)+' TON'),node('p','app-cards-public-note',row.aborted===null?c.unknown:row.aborted?c.aborted:c.notAborted));root.append(card);}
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
      const task=async()=>{if(typeof win?.fetch!=='function')bad();const url=new URL('/api/ton/mainnet/transactions',win.location.origin);url.searchParams.set('address',target);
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
