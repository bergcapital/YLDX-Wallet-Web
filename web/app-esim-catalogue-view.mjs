// SPDX-License-Identifier: Apache-2.0
// Explicit country-only retail observations. No identity, order, checkout or storage.
const ESIM_CATALOGUE_SCHEMA='yldx.esim-retail-catalogue.v1',ESIM_CATALOGUE_SOURCE='https://api.esimaccess.com/api/v1/open/package/list';
const LIMIT=65536,TTL=30000,ID=/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,127}$/,COUNTRY=/^[A-Z]{2}$/;
const fail=()=>{throw new Error('Public eSIM catalogue is unavailable.');};
function object(value,keys){if(!value||typeof value!=='object'||Array.isArray(value)||![Object.prototype,null].includes(Object.getPrototypeOf(value)))fail();const actual=Reflect.ownKeys(value);if(actual.length!==keys.length||actual.some(key=>typeof key!=='string'||!keys.includes(key)||!Object.getOwnPropertyDescriptor(value,key)?.enumerable||!('value'in Object.getOwnPropertyDescriptor(value,key))))fail();}
function array(value,max){if(!Array.isArray(value)||value.length>max||Reflect.ownKeys(value).length!==value.length+1)fail();return Array.from({length:value.length},(_,i)=>{const d=Object.getOwnPropertyDescriptor(value,String(i));if(!d?.enumerable||!('value'in d))fail();return d.value;});}
function text(value,max,nullable=false){if(nullable&&value===null)return null;if(typeof value!=='string'||!value.length||value.length>max||/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/u.test(value))fail();return value;}
function clock(value){if(!Number.isSafeInteger(value)||value<0||value>253402300769999)fail();return value;}
function iso(value){if(typeof value!=='string')fail();const at=Date.parse(value);if(!Number.isSafeInteger(at)||new Date(at).toISOString()!==value)fail();return at;}
function country(value){if(typeof value!=='string'||!COUNTRY.test(value))fail(400,'ESIM_CATALOGUE_REQUEST_INVALID');return value;}
/** Already-retail information only. Reject unknown fields rather than relay wholesale/private data. */
export function parseAppEsimCatalogue(value,expectedCountry,now){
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
  if(new TextEncoder().encode(JSON.stringify(result)).byteLength>LIMIT)fail();return result;
}
const COPY={
 en:{title:'eSIM plans',intro:'Explore plans for your trip.',consent:'Loading shares the selected country with our catalogue service. No account or wallet is needed.',load:'Load plans',refresh:'Refresh plans',loading:'Loading plans…',cancel:'Cancel loading',cancelled:'Loading cancelled.',failed:'Plans could not be loaded. No price or availability is assumed.',stale:'Your plans are still here. Refresh to check current prices and availability.',lastPrice:'Last seen price',lastObserved:'Last checked',failedRetained:'We couldn’t refresh just now. Your last checked plans are still here.',selectionChanged:'The plan list has changed. Choose a plan to view its details.',chooseCountry:'Choose a country first.',purchase:'Purchases are not available here yet.',empty:'No packages were returned for this country. This does not confirm that coverage is unavailable.',partial:'This catalogue may not include every available package.',truncated:'Only the first 50 packages are shown. More may be available.',observed:'Updated',source:'Catalogue source',select:'Review plan',review:'Review your selection',back:'Back to plans',coverage:'Coverage',duration:'Validity',oneDay:'day',fewDays:'days',days:'days',anyTerm:'All',prev:'Previous',next:'Next',volume:'Package data',daily:'Reported daily allowance',unlimitedAmount:'Unlimited per day',reportedVolume:'Provider-reported volume',speed:'Speed',fairUse:'Fair use and speed details',fairUseMissing:'Fair-use details were not provided. Check the terms before any future purchase.',topup:'Top-up eligibility has not been verified.',single:'Single-country package',multi:'Multi-country package',notQuote:'A catalogue price, not a personal quote. No payment or order is created.',total:'Data for the whole package',reduced:'Daily data; speed is reduced after the daily allowance.',cutoff:'Daily data; service pauses after the daily allowance.',unlimited:'Daily unlimited plan; fair-use conditions apply.'},
 it:{title:'Piani eSIM',intro:'Esplora i piani per il tuo viaggio.',consent:'Il caricamento condivide il paese selezionato con il nostro catalogo. Non servono account o portafogli.',load:'Carica piani',refresh:'Aggiorna piani',loading:'Caricamento dei piani…',cancel:'Annulla caricamento',cancelled:'Caricamento annullato.',failed:'Impossibile caricare i piani. Prezzi e disponibilità non vengono presunti.',stale:'I tuoi piani sono ancora qui. Aggiorna per verificare prezzi e disponibilità attuali.',lastPrice:'Ultimo prezzo rilevato',lastObserved:'Ultima verifica',failedRetained:'Non è stato possibile aggiornare. I piani dell’ultima verifica sono ancora qui.',selectionChanged:'L’elenco dei piani è cambiato. Scegli un piano per vedere i dettagli.',chooseCountry:'Seleziona prima un paese.',purchase:'Gli acquisti qui non sono ancora disponibili.',empty:'Nessun pacchetto restituito per questo paese. Questo non conferma l’assenza di copertura.',partial:'Il catalogo potrebbe non includere tutti i pacchetti disponibili.',truncated:'Sono mostrati solo i primi 50 pacchetti. Potrebbero essercene altri.',observed:'Aggiornato',source:'Fonte del catalogo',select:'Controlla piano',review:'Controlla la tua scelta',back:'Torna ai piani',coverage:'Copertura',duration:'Validità',oneDay:'giorno',fewDays:'giorni',days:'giorni',anyTerm:'Tutti',prev:'Indietro',next:'Avanti',volume:'Dati del pacchetto',daily:'Soglia giornaliera indicata',unlimitedAmount:'Illimitati al giorno',reportedVolume:'Volume indicato dal fornitore',speed:'Velocità',fairUse:'Dettagli su utilizzo corretto e velocità',fairUseMissing:'Le condizioni di utilizzo corretto non sono state fornite. Verifica le condizioni prima di un futuro acquisto.',topup:'L’idoneità alla ricarica non è stata verificata.',single:'Pacchetto per un paese',multi:'Pacchetto per più paesi',notQuote:'Prezzo di catalogo, non un preventivo personale. Nessun pagamento o ordine viene creato.',total:'Dati per l’intero pacchetto',reduced:'Dati giornalieri; velocità ridotta dopo la soglia del giorno.',cutoff:'Dati giornalieri; servizio sospeso dopo la soglia del giorno.',unlimited:'Piano giornaliero illimitato; si applicano condizioni di utilizzo corretto.'},
 es:{title:'Planes eSIM',intro:'Explora planes para tu viaje.',consent:'La carga comparte el país seleccionado con nuestro catálogo. No necesitas cuenta ni cartera.',load:'Cargar planes',refresh:'Actualizar planes',loading:'Cargando planes…',cancel:'Cancelar carga',cancelled:'Carga cancelada.',failed:'No se han podido cargar los planes. No se presupone ningún precio ni disponibilidad.',stale:'Tus planes siguen aquí. Actualiza para comprobar los precios y la disponibilidad actuales.',lastPrice:'Último precio visto',lastObserved:'Última comprobación',failedRetained:'No pudimos actualizar ahora. Los últimos planes consultados siguen aquí.',selectionChanged:'La lista de planes ha cambiado. Elige un plan para ver sus detalles.',chooseCountry:'Selecciona primero un país.',purchase:'Las compras aquí aún no están disponibles.',empty:'No se han recibido paquetes para este país. Esto no confirma la ausencia de cobertura.',partial:'El catálogo puede no incluir todos los paquetes disponibles.',truncated:'Solo se muestran los primeros 50 paquetes. Puede haber más.',observed:'Actualizado',source:'Fuente del catálogo',select:'Revisar plan',review:'Revisa tu selección',back:'Volver a los planes',coverage:'Cobertura',duration:'Validez',oneDay:'día',fewDays:'días',days:'días',anyTerm:'Todos',prev:'Anterior',next:'Siguiente',volume:'Datos del paquete',daily:'Límite diario indicado',unlimitedAmount:'Ilimitados por día',reportedVolume:'Volumen indicado por el proveedor',speed:'Velocidad',fairUse:'Detalles de uso justo y velocidad',fairUseMissing:'No se han proporcionado condiciones de uso justo. Comprueba los términos antes de cualquier compra futura.',topup:'No se ha verificado la posibilidad de recarga.',single:'Paquete para un país',multi:'Paquete para varios países',notQuote:'Precio de catálogo, no una cotización personal. No se crea ningún pago ni pedido.',total:'Datos para todo el paquete',reduced:'Datos diarios; velocidad reducida tras el límite del día.',cutoff:'Datos diarios; servicio suspendido tras el límite del día.',unlimited:'Plan diario ilimitado; se aplican condiciones de uso justo.'},
 ru:{title:'Тарифы eSIM',intro:'Выберите пакет для поездки.',consent:'При загрузке выбранная страна передаётся нашему каталогу. Аккаунт и кошелёк не нужны.',load:'Загрузить тарифы',refresh:'Обновить тарифы',loading:'Загружаем тарифы…',cancel:'Отменить загрузку',cancelled:'Загрузка отменена.',failed:'Не удалось загрузить тарифы. Цена и доступность не подтверждены.',stale:'Ваши тарифы на месте. Обновите цены и доступность, когда будет удобно.',lastPrice:'Цена при последней проверке',lastObserved:'Последняя проверка',failedRetained:'Пока не удалось обновить. Тарифы с последней проверки остались на экране.',selectionChanged:'Список тарифов изменился. Выберите тариф, чтобы посмотреть детали.',chooseCountry:'Сначала выберите страну.',purchase:'Покупка здесь пока недоступна.',empty:'Для этой страны пакеты не получены. Это не подтверждает отсутствие покрытия.',partial:'Каталог может содержать не все доступные пакеты.',truncated:'Показаны только первые 50 пакетов. Могут быть и другие.',observed:'Обновлено',source:'Источник каталога',select:'Посмотреть тариф',review:'Проверьте выбранный тариф',back:'К списку тарифов',coverage:'Покрытие',duration:'Срок',oneDay:'день',fewDays:'дня',days:'дней',anyTerm:'Все',prev:'Назад',next:'Далее',volume:'Данные на весь пакет',daily:'Указанный суточный объём',unlimitedAmount:'Безлимитно в сутки',reportedVolume:'Объём, указанный поставщиком',speed:'Скорость',fairUse:'Условия использования и скорость',fairUseMissing:'Условия добросовестного использования не указаны. Уточните их перед возможной покупкой.',topup:'Возможность пополнения пакета не проверена.',single:'Пакет для одной страны',multi:'Пакет для нескольких стран',notQuote:'Цена из каталога, не персональное предложение. Платёж и заказ не создаются.',total:'Объём на весь пакет',reduced:'Суточный объём; после его расходования скорость снижается.',cutoff:'Суточный объём; после его расходования связь приостанавливается.',unlimited:'Суточный безлимитный тариф; действуют условия добросовестного использования.'}
};
const LOCALES={en:'en-GB',it:'it-IT',es:'es-ES',ru:'ru-RU'};
export function formatEsimBytes(value){const bytes=BigInt(value);for(const [unit,label]of [[1099511627776n,'TiB'],[1073741824n,'GiB'],[1048576n,'MiB'],[1024n,'KiB']])if(bytes>=unit){const scaled=bytes*1000n/unit,whole=scaled/1000n,fraction=(scaled%1000n).toString().padStart(3,'0').replace(/0+$/,'');return (bytes*1000n%unit?'≈ ':'')+whole+(fraction?'.'+fraction:'')+' '+label;}return bytes.toString()+' B';}
const PAGE_SIZE=6;
const SORT_COPY={
 en:['Sort plans','Default','Lowest price','Longest stay'],
 it:['Ordina offerte','Originale','Prezzo minore','Più giorni'],
 es:['Ordenar planes','Original','Menor precio','Más días'],
 ru:['Сортировка тарифов','По умолчанию','Дешевле','Дольше']
};
function validity(days,c){
  const mod=days%10,teens=days%100>=11&&days%100<=14;
  const unit=c===COPY.ru&&!teens
    ? mod===1?c.oneDay:mod>=2&&mod<=4?c.fewDays:c.days
    : days===1?c.oneDay:c.days;
  return days+' '+unit;
}
const money=value=>value.slice(0,-2).replace(/^$/,'0')+'.'+value.slice(-2).padStart(2,'0')+' USD';
async function body(response,signal){
 if(!response.ok||response.redirected||response.headers.get('content-type')?.split(';')[0].trim().toLowerCase()!=='application/json')fail();const length=response.headers.get('content-length');if(length!==null&&(!/^\d+$/.test(length)||Number(length)>LIMIT))fail();const reader=response.body?.getReader();if(!reader)fail();let bytes=0,text='';const decoder=new TextDecoder('utf-8',{fatal:true});
 try{for(;;){if(signal.aborted)fail();const part=await reader.read();if(signal.aborted)fail();if(part.done)break;if(!(part.value instanceof Uint8Array))fail();bytes+=part.value.byteLength;if(bytes>LIMIT)fail();text+=decoder.decode(part.value,{stream:true});}text+=decoder.decode();return JSON.parse(text);}catch(error){void reader.cancel().catch(()=>{});throw error;}finally{try{reader.releaseLock();}catch{}}
}
export function mountAppEsimCatalogue({document:doc,window:win,container,getLocale=()=> 'en',getCountry=()=>null,now=()=>Date.now()}={}){
 if(!doc||!container)throw new TypeError('An eSIM catalogue surface is required.');
 let term=null,page=0;
 let order='default';
 function resetPicker(){term=null;page=0;order='default';}
 function orderedPlans(plans){
  const list=plans.filter(plan=>term===null||term===plan.duration);
  if(order==='duration')list.sort((a,b)=>b.duration-a.duration);
  if(order==='price')list.sort((a,b)=>{
    const x=BigInt(a.retail.amount),y=BigInt(b.retail.amount);
    return x===y?0:x<y?-1:1;
  });
  return list;
 }
 function showHeading(){
  const title=container.querySelector?.('.app-esim-title');
  title?.focus?.({preventScroll:true});
  title?.scrollIntoView?.({block:'nearest'});
 }
 function returnToList(){selected=null;render();showHeading();}
 let disposed=false,generation=0,flight=null,data=null,selected=null,phase='idle',message='',expiry=null,stale=false,lastClock=null,context=getCountry();const listeners=[];
 const lang=()=>Object.hasOwn(COPY,getLocale())?getLocale():'en',node=(tag,className,text)=>{const el=doc.createElement(tag);if(className)el.className=className;if(text!==undefined)el.textContent=String(text);return el;};
 const later=(fn,ms)=>(win?.setTimeout??globalThis.setTimeout)(fn,ms),cancelTimer=id=>(win?.clearTimeout??globalThis.clearTimeout)(id);
 const timeNow=()=>{try{const value=now();if(!Number.isSafeInteger(value)||value<0||value>253402300769999||lastClock!==null&&value<lastClock)return null;lastClock=value;return value;}catch{return null;}};
 function stop(){generation++;if(expiry!==null){cancelTimer(expiry);expiry=null;}const old=flight;flight=null;old?.controller.abort();old?.cancel();}
 function button(text,id,fn){const el=node('button','app-esim-button',text);el.type='button';el.setAttribute('data-esim-action',id);const epoch=generation,handler=()=>{if(!disposed&&epoch===generation)fn();};el.addEventListener('click',handler);listeners.push(()=>el.removeEventListener('click',handler));return el;}
 function clear(){for(const off of listeners.splice(0))off();}
 function render(){
  if(disposed)return;if(getCountry()!==context){stop();resetPicker();context=getCountry();data=null;selected=null;stale=false;phase='idle';message='';}if(expiry!==null){cancelTimer(expiry);expiry=null;}
  // An admitted observation stays useful as history, never as a current price.
  // Freshness can return only through a newly admitted explicit response.
  const time=timeNow();if(data&&(!Number.isSafeInteger(time)||time<0||time>=Date.parse(data.expiresAt)||time<Date.parse(data.observedAt)-5000))stale=true;
  if(data&&stale&&phase==='ready')phase='stale';clear();const c=COPY[lang()],root=node('section','app-esim-catalogue');root.setAttribute('lang',lang());root.setAttribute('data-esim-state',phase);root.setAttribute('data-esim-freshness',data?stale?'stale':'current':'none');root.setAttribute('data-quote','false');const heading=node('h3','app-esim-title',selected?c.review:c.title);heading.tabIndex=-1;root.append(heading,node('p','app-esim-intro',c.intro));const purchase=node('p','app-esim-boundary',c.purchase);purchase.setAttribute('data-purchase-enabled','false');root.append(purchase);
  if(typeof context!=='string'||!COUNTRY.test(context)){root.append(node('p','app-esim-status',c.chooseCountry));container.replaceChildren(root);return;}
  if(phase==='loading'){root.setAttribute('aria-busy','true');const status=node('p','app-esim-status',c.loading);status.setAttribute('role','status');root.append(status,button(c.cancel,'cancel',()=>{stop();phase=data?'stale':'idle';message='cancelled';render();}));}
  else if(message){const status=node('p','app-esim-status',c[message]);status.setAttribute('role',phase==='error'?'alert':'status');root.append(status);}
   if(data){
    root.setAttribute('data-esim-observed-at',data.observedAt);root.setAttribute('data-esim-expires-at',data.expiresAt);root.setAttribute('data-esim-pricing-policy',data.pricingPolicyId);
    if(stale){const status=node('p','app-esim-status',c.stale);status.setAttribute('role','status');root.append(status);}
    root.append(node('p','app-esim-observed',(stale?c.lastObserved:c.observed)+': '+new Date(data.observedAt).toLocaleString(LOCALES[lang()])),node('p','app-esim-note',data.truncated?c.truncated:c.partial));
    const terms=[...new Set(data.plans.map(plan=>plan.duration))].sort((a,b)=>a-b);
    if(term!==null&&!terms.includes(term))resetPicker();
    if(!selected&&terms.length>1){
      const options=node('div','app-esim-terms');
      options.setAttribute('role','group');options.setAttribute('aria-label',c.duration);
      for(const value of [null,...terms]){
        const chip=button(value===null?c.anyTerm:validity(value,c),'term-'+(value??'all'),()=>{
          if(term===value)return;
          term=value;page=0;render();
          const active=container.querySelector?.('.app-esim-terms [aria-pressed=true]');
          active?.focus?.({preventScroll:true});active?.scrollIntoView?.({block:'nearest',inline:'nearest'});
        });
        chip.setAttribute('aria-pressed',String(term===value));options.append(chip);
      }
      root.append(options);
    }
    const available=orderedPlans(data.plans);
    if(!selected&&available.length>1){
      const sorts=node('div','app-esim-sort'),[title,...labels]=SORT_COPY[lang()];
      sorts.setAttribute('role','group');sorts.setAttribute('aria-label',title);
      for(const [index,key] of ['default','price','duration'].entries()){
        const chip=button(labels[index],'sort-'+key,()=>{
          if(order===key)return;
          order=key;page=0;render();
          container.querySelector?.('.app-esim-sort [aria-pressed=true]')?.focus?.({preventScroll:true});
        });
        chip.setAttribute('aria-pressed',String(order===key));sorts.append(chip);
      }
      root.append(sorts);
    }
    const pages=Math.ceil(available.length/PAGE_SIZE);
    page=Math.max(0,Math.min(page,pages-1));
    const start=page*PAGE_SIZE;
    const plans=selected?data.plans.filter(plan=>plan.packageCode===selected):available.slice(start,start+PAGE_SIZE);
    if(!plans.length)root.append(node('p','app-esim-status',c.empty));
    if(!selected&&pages>1){
      const pagesBar=node('div','app-esim-pages');
      const indicator=node('span','app-esim-count',(start+1)+'–'+(start+plans.length)+' / '+available.length);
      indicator.setAttribute('role','status');
      const turn=step=>{page+=step;render();showHeading();};
      const prev=button(c.prev,'prev',()=>turn(-1)),next=button(c.next,'next',()=>turn(1));
      prev.disabled=page===0;next.disabled=page===pages-1;
      pagesBar.append(prev,indicator,next);root.append(pagesBar);
    }
    const grid=node('div','app-esim-plans');grid.setAttribute('data-plan-view',selected?'detail':'list');
    for(const plan of plans){const card=node('article','app-esim-plan');card.setAttribute('data-esim-plan',plan.packageCode);const price=node(stale?'span':'strong',stale?'app-esim-note':'app-esim-price',(stale?c.lastPrice+': ':'')+money(plan.retail.amount));price.setAttribute('data-esim-price-current',String(!stale));card.append(node('h4','app-esim-name',plan.name),price,node('p','app-esim-kind',c[{'total-data':'total','daily-speed-reduced':'reduced','daily-service-cutoff':'cutoff','daily-unlimited':'unlimited'}[plan.dataKind]]));
     const facts=node('dl','app-esim-facts');for(const [label,value]of [[c.duration,validity(plan.duration,c)],[plan.allowancePeriod==='day'?c.daily:c.volume,plan.dataType==='4'?c.unlimitedAmount:formatEsimBytes(plan.volumeBytes)],[c.coverage,plan.coverage.kind==='single-country'?context:context+' · '+c.multi]])facts.append(node('dt','',label),node('dd','',value));card.append(facts);
     if(plan.speed!==null)card.append(node('p','app-esim-note',c.speed+': '+plan.speed));const detail=node('details','app-esim-conditions');detail.open=Boolean(selected);detail.append(node('summary','',c.fairUse),node('p','app-esim-policy',plan.fupPolicy??c.fairUseMissing),node('p','app-esim-note',c.topup));if(plan.dataType==='4'&&plan.volumeBytes!=='0')detail.append(node('p','app-esim-note',c.reportedVolume+': '+formatEsimBytes(plan.volumeBytes)));card.append(detail);if(selected)card.append(node('p','app-esim-note',c.notQuote));if(!selected)card.append(button(c.select,'select-'+data.plans.indexOf(plan),()=>{selected=plan.packageCode;render();showHeading();}));grid.append(card);}
    if(!selected&&plans.length)root.append(node('p','app-esim-note',c.notQuote));
    root.append(grid);root.append(node('small','app-esim-source',c.source+': '+ESIM_CATALOGUE_SOURCE));
    if(selected)root.append(button(c.back,'back-selection',returnToList));
   }
   if(phase!=='loading')root.append(node('p','app-esim-consent',c.consent),button(data?c.refresh:c.load,'load',()=>void load()));
  container.replaceChildren(root);if(data&&!stale)expiry=later(()=>{expiry=null;render();},Math.max(1,Date.parse(data.expiresAt)-time));
 }
 async function load(){
  if(disposed||phase==='loading')return;render();if(typeof context!=='string'||!COUNTRY.test(context))return;stop();const expected=context,epoch=generation,controller=new AbortController();let timer,cancel;const stopped=new Promise((_,reject)=>{cancel=()=>reject(Error('CANCELLED'));timer=later(()=>{controller.abort();reject(Error('TIMEOUT'));},16000);});flight={controller,cancel};phase='loading';if(data)stale=true;message='';render();
  try{const task=async()=>{if(typeof win?.fetch!=='function')fail();const url=new URL('/api/esim/catalogue',win.location.origin);url.searchParams.set('country',expected);const response=await win.fetch(url,{method:'GET',headers:{Accept:'application/json'},credentials:'omit',cache:'no-store',redirect:'error',referrerPolicy:'no-referrer',signal:controller.signal});return parseAppEsimCatalogue(await body(response,controller.signal),expected,timeNow());};const result=await Promise.race([task(),stopped]);if(disposed||epoch!==generation||controller.signal.aborted)return;if(getCountry()!==expected){contextChanged();return;}if(data&&Date.parse(result.observedAt)<Date.parse(data.observedAt))fail();const selectionMissing=selected!==null&&!result.plans.some(plan=>plan.packageCode===selected);if(selectionMissing){selected=null;resetPicker();}
   if(selected){
    const current=result.plans.find(plan=>plan.packageCode===selected);
    if(term!==null&&current.duration!==term)term=null;
    const list=orderedPlans(result.plans);
    page=Math.floor(list.indexOf(current)/PAGE_SIZE);
   }
   data=result;stale=false;phase='ready';message=selectionMissing?'selectionChanged':'';render();container.querySelector?.('.app-esim-title')?.focus?.({preventScroll:true});}
  catch{if(!disposed&&epoch===generation){if(data)stale=true;phase='error';message=data?'failedRetained':'failed';render();}}finally{cancelTimer(timer);controller.abort();if(epoch===generation)flight=null;}
 }
 function contextChanged(){if(disposed)return;stop();resetPicker();context=getCountry();data=null;selected=null;stale=false;phase='idle';message='';render();}
 function dispose(){if(disposed)return;disposed=true;stop();clear();data=null;selected=null;container.replaceChildren();}
 render();return Object.freeze({refresh:render,contextChanged,handleBack(){if(disposed||!selected)return false;returnToList();return true;},dispose});
}
export {COPY as APP_ESIM_CATALOGUE_COPY};
