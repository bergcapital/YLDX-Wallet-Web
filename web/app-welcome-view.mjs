// SPDX-License-Identifier: Apache-2.0
// Local presentation only. Readiness follows the mounted shell and image events.
const freeze=value=>{if(value&&typeof value==='object'){for(const item of Object.values(value))freeze(item);Object.freeze(value);}return value;};
export const APP_WELCOME_COPY=freeze({
  en:{eyebrow:'DEFIGURU × YLDX WALLET',title:'A little wonder.\nYour whole space.',description:'Explore your wallet, discover the ecosystem and learn something new.',enter:'Open Wallet',play:'Light up your constellation',hint:'Tap the mage. Make a little magic.',preparing:'Preparing your space…',artLoading:'Your space is ready. Finishing the artwork…',ready:'Ready when you are.',artUnavailable:'Your space is ready. Some artwork could not load.',failed:'Could not open the space. Try again.',boundary:'Keys stay in your external wallet. Transfers use TON testnet. Service availability is shown inside.'},
  it:{eyebrow:'DEFIGURU × YLDX WALLET',title:'Un po’ di meraviglia.\nTutto il tuo spazio.',description:'Esplora il wallet, scopri l’ecosistema e impara qualcosa di nuovo.',enter:'Apri Wallet',play:'Illumina la tua costellazione',hint:'Tocca il mago. Crea un po’ di magia.',preparing:'Prepariamo il tuo spazio…',artLoading:'Il tuo spazio è pronto. Completiamo le immagini…',ready:'Pronto quando vuoi.',artUnavailable:'Il tuo spazio è pronto. Alcune immagini non sono disponibili.',failed:'Impossibile aprire lo spazio. Riprova.',boundary:'Le chiavi restano nel wallet esterno. I trasferimenti usano TON testnet. La disponibilità dei servizi è indicata all’interno.'},
  es:{eyebrow:'DEFIGURU × YLDX WALLET',title:'Un poco de magia.\nTodo tu espacio.',description:'Explora tu cartera, descubre el ecosistema y aprende algo nuevo.',enter:'Abrir Wallet',play:'Ilumina tu constelación',hint:'Toca al mago. Crea un poco de magia.',preparing:'Preparando tu espacio…',artLoading:'Tu espacio está listo. Terminando las imágenes…',ready:'Listo cuando tú quieras.',artUnavailable:'Tu espacio está listo. Algunas imágenes no se han podido cargar.',failed:'No se pudo abrir el espacio. Reinténtalo.',boundary:'Las claves permanecen en la cartera externa. Los envíos usan TON testnet. La disponibilidad de cada servicio se indica dentro.'},
  ru:{eyebrow:'DEFIGURU × YLDX WALLET',title:'Немного магии.\nВсё ваше пространство.',description:'Исследуйте кошелёк, открывайте экосистему и узнавайте новое.',enter:'Открыть Wallet',play:'Зажгите своё созвездие',hint:'Коснитесь мага. Добавьте немного магии.',preparing:'Готовим ваше пространство…',artLoading:'Ваше пространство готово. Завершаем загрузку изображений…',ready:'Можно начинать.',artUnavailable:'Ваше пространство готово. Часть изображений не загрузилась.',failed:'Не удалось открыть пространство. Попробуйте ещё раз.',boundary:'Ключи остаются во внешнем кошельке. Переводы работают в TON testnet. Доступность сервисов указана внутри.'},
});
const ASSETS=Object.freeze({mage:'./defiguru-strategist.webp',brain:'./defiguru-brain.webp'});
const STARS=Object.freeze([[12,34],[28,14],[51,9],[78,22],[91,47],[76,78],[51,91],[23,79],[8,60]]);
const SVG='http://www.w3.org/2000/svg';
const clamp=(number,min,max)=>typeof number==='number'&&Number.isFinite(number)?Math.max(min,Math.min(max,number)):(min+max)/2;

/** No SDK, connection, identity, storage, balance or permission is requested. */
export function mountAppWelcome({document:doc,window:win,container,getLocale=()=> 'en',getReducedMotion=()=> 'system',shellReady=false,onEnter=()=>{}}={}){
  const inert=Object.freeze({refresh(){},setShellReady(){},enter:()=>false,snapshot:()=>null,dispose(){}});
  if(!doc?.createElement||!container?.replaceChildren)return inert;
  let disposed=false,entered=false,failed=false,media=null,mediaOff=null,engaged=false;
  const state={shell:shellReady===true?'ready':'loading',mage:'loading',brain:'loading'},cleanup=[],bursts=[];
  const node=(tag,className,text)=>{const item=doc.createElement(tag);if(className)item.className=className;if(text!==undefined)item.textContent=String(text);return item;};
  const listen=(target,type,fn)=>{target.addEventListener(type,fn);cleanup.push(()=>target.removeEventListener(type,fn));};
  const locale=()=>{try{const value=getLocale();return Object.hasOwn(APP_WELCOME_COPY,value)?value:'en';}catch{return 'en';}};
  const copy=()=>APP_WELCOME_COPY[locale()];
  function reduced(){try{return getReducedMotion()==='reduce'||media?.matches===true;}catch{return true;}}
  const root=node('section','app-intro'),halo=node('div','app-intro-halo'),scene=node('button','app-intro-scene'),effects=node('span','app-intro-effects');
  root.setAttribute('data-welcome-view','');halo.setAttribute('aria-hidden','true');scene.type='button';scene.setAttribute('data-welcome-action','constellation');effects.setAttribute('aria-hidden','true');
  if(typeof doc.createElementNS==='function'){
    const stars=doc.createElementNS(SVG,'svg');stars.setAttribute('viewBox','0 0 100 100');stars.setAttribute('class','app-intro-constellation');stars.setAttribute('aria-hidden','true');
    const line=doc.createElementNS(SVG,'polyline');line.setAttribute('points',STARS.map(point=>point.join(',')).join(' '));stars.append(line);
    for(const [x,y]of STARS){const circle=doc.createElementNS(SVG,'circle');circle.setAttribute('cx',String(x));circle.setAttribute('cy',String(y));circle.setAttribute('r','0.65');stars.append(circle);}scene.append(stars);
  }
  const images={};
  for(const name of ['brain','mage']){
    const image=node('img','app-intro-'+name);images[name]=image;image.alt='';image.width=name==='mage'?900:1000;image.height=image.width;image.decoding='async';image.setAttribute('aria-hidden','true');
    listen(image,'load',()=>{if(disposed||entered)return;state[name]=image.naturalWidth>0?'ready':'unavailable';paint();});
    listen(image,'error',()=>{if(disposed||entered)return;state[name]='unavailable';paint();});
    image.src=ASSETS[name];scene.append(image);
  }
  scene.append(effects);
  const text=node('div','app-intro-copy'),eyebrow=node('p','app-intro-eyebrow'),title=node('h1','app-intro-title'),description=node('p','app-intro-description'),hint=node('p','app-intro-hint'),status=node('p','app-intro-status'),indicators=node('span','app-intro-indicators'),message=node('span','app-intro-message'),enter=node('button','app-intro-enter'),boundary=node('p','app-intro-boundary');
  title.id='app-intro-title';title.tabIndex=-1;enter.type='button';enter.setAttribute('data-welcome-action','enter');status.setAttribute('role','status');status.setAttribute('aria-live','polite');status.setAttribute('aria-atomic','true');indicators.setAttribute('aria-hidden','true');
  const lights={};for(const name of ['shell','mage','brain']){const light=node('i','app-intro-light');light.setAttribute('data-readiness',name);lights[name]=light;indicators.append(light);}status.append(indicators,message);text.append(eyebrow,title,description,status,enter,boundary);root.append(halo,scene,hint,text);
  const oldLabel=container.getAttribute?.('aria-labelledby');container.setAttribute('aria-labelledby',title.id);container.replaceChildren(root);
  function removeBurst(value){const index=bursts.indexOf(value);if(index===-1)return;bursts.splice(index,1);if(value.timer!==null)win?.clearTimeout?.(value.timer);value.node.remove?.();}
  function clearBursts(){for(const value of [...bursts])removeBurst(value);}
  function paint(){
    if(disposed||entered)return;const c=copy();root.setAttribute('lang',locale());const reduce=reduced();root.setAttribute('data-reduced-motion',String(reduce));if(reduce)clearBursts();
    eyebrow.textContent=c.eyebrow;title.textContent=c.title;description.textContent=c.description;hint.textContent=c.hint;enter.textContent=c.enter;boundary.textContent=c.boundary;scene.setAttribute('aria-label',c.play);
    for(const name of ['shell','mage','brain'])lights[name].setAttribute('data-state',state[name]);
    const loading=Object.values(state).includes('loading'),unavailable=state.mage==='unavailable'||state.brain==='unavailable';status.setAttribute('data-state',failed?'error':state.shell!=='ready'?'loading':loading?'details':unavailable?'partial':'ready');status.setAttribute('aria-busy',String(loading));message.textContent=failed?c.failed:state.shell!=='ready'?c.preparing:loading?c.artLoading:unavailable?c.artUnavailable:c.ready;
  }
  function sparkle(event){
    if(disposed||entered)return;engaged=!engaged;scene.setAttribute('data-engaged',String(engaged));
    if(reduced())return;
    let bounds={left:0,top:0,width:1,height:1};try{bounds=scene.getBoundingClientRect?.()??bounds;}catch{}
    const width=typeof bounds.width==='number'&&Number.isFinite(bounds.width)&&bounds.width>0?bounds.width:1,height=typeof bounds.height==='number'&&Number.isFinite(bounds.height)&&bounds.height>0?bounds.height:1;
    const keyboard=!event||event.detail===0,x=keyboard?50:clamp((event.clientX-bounds.left)/width*100,4,96),y=keyboard?50:clamp((event.clientY-bounds.top)/height*100,4,96);
    const burst=node('span','app-intro-burst');burst.style.setProperty('--spark-x',x+'%');burst.style.setProperty('--spark-y',y+'%');
    for(let i=0;i<6;i++){const spark=node('i','app-intro-spark'),angle=i*Math.PI/3;spark.style.setProperty('--spark-dx',(Math.cos(angle)*42).toFixed(2)+'px');spark.style.setProperty('--spark-dy',(Math.sin(angle)*42).toFixed(2)+'px');burst.append(spark);}
    const record={node:burst,timer:null};while(bursts.length>=3)removeBurst(bursts[0]);bursts.push(record);effects.append(burst);
    if(typeof win?.setTimeout==='function')record.timer=win.setTimeout(()=>removeBurst(record),850);
    else removeBurst(record);
  }
  function snapshot(){return freeze({locale:locale(),shell:state.shell,mage:state.mage,brain:state.brain,reducedMotion:reduced(),entered,disposed,activeBursts:bursts.length});}
  function dispose(){if(disposed)return;disposed=true;clearBursts();for(const off of cleanup.splice(0))off();mediaOff?.();mediaOff=null;if(container.getAttribute?.('aria-labelledby')===title.id){if(oldLabel===null||oldLabel===undefined)container.removeAttribute?.('aria-labelledby');else container.setAttribute('aria-labelledby',oldLabel);}root.remove?.();}
  function enterSpace(){if(disposed||entered)return false;entered=true;failed=false;try{onEnter();}catch{entered=false;failed=true;paint();return false;}dispose();return true;}
  listen(scene,'click',sparkle);listen(enter,'click',enterSpace);
  try{media=win?.matchMedia?.('(prefers-reduced-motion: reduce)')??null;if(typeof media?.addEventListener==='function'){media.addEventListener('change',paint);mediaOff=()=>media.removeEventListener('change',paint);}}catch{media=null;}
  for(const name of ['mage','brain'])if(images[name].complete)state[name]=images[name].naturalWidth>0?'ready':'unavailable';
  paint();
  return Object.freeze({refresh:paint,setShellReady(value){if(disposed||entered||typeof value!=='boolean')return;state.shell=value?'ready':'loading';paint();},enter:enterSpace,snapshot,dispose});
}
