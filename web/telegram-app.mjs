// SPDX-License-Identifier: Apache-2.0
// Optional Telegram presentation shell. No account or wallet authority.
const EDGES=Object.freeze(['top','bottom','left','right']);
const PREVIEW_COPY=Object.freeze({en:['Review preview','Browser preview'],it:['Anteprima di verifica','Anteprima browser'],es:['Vista de revisión','Vista del navegador'],ru:['Предпросмотр для проверки','Предпросмотр в браузере']});
const VIEW_BUTTONS=Object.freeze(['watch-view-assets','watch-view-lp','watch-view-activity']);
const DOM_EVENTS=Object.freeze([
  ['watch-view-assets','click'],['watch-view-lp','click'],['watch-view-activity','click'],
  ['watch-search','submit'],['watch-address','input'],['watch-network','change'],
  ['watch-consent','change'],['watch-clear','click'],['app-nav','click'],['app-desktop-nav','click'],['app-profile-shortcut','click'],
]);

/** Mount only interface capabilities; returns an idempotent cleanup function. */
export function mountTelegramShell({api,document:doc,window:win}={}){
  let disposed=false,queued=false;
  const cleanups=[],writtenProperties=new Map();
  const byId=id=>typeof doc?.getElementById==='function'?doc.getElementById(id):null;
  const style=doc?.documentElement?.style;
  const status=byId('telegram-shell-status');

  function call(target,method,...args){
    try{
      const fn=target?.[method];
      if(typeof fn!=='function')return false;
      fn.apply(target,args);
      return true;
    }catch{return false;}
  }
  function atLeast(version){
    try{return typeof api?.isVersionAtLeast==='function'&&api.isVersionAtLeast(version)===true;}
    catch{return false;}
  }
  function field(target,name){try{return target?.[name];}catch{return undefined;}}
  function listen(target,type,handler){
    if(call(target,'addEventListener',type,handler))cleanups.push(()=>call(target,'removeEventListener',type,handler));
  }
  function setMeasurement(name,value,min,max){
    if(typeof style?.setProperty!=='function')return;
    if(typeof value==='number'&&Number.isFinite(value)&&value>=min&&value<=max){
      const pixels=String(Math.round(value*1000)/1000)+'px';
      if(call(style,'setProperty',name,pixels))writtenProperties.set(name,pixels);
    }else if(writtenProperties.has(name)){
      // Discard a superseded measurement; CSS supplies its safe default.
      call(style,'removeProperty',name);
      writtenProperties.delete(name);
    }
  }
  function updateSizing(){
    if(disposed)return;
    setMeasurement('--miniapp-viewport-height',field(api,'viewportHeight'),1,8192);
    setMeasurement('--miniapp-viewport-stable-height',field(api,'viewportStableHeight'),1,8192);
    if(!atLeast('8.0'))return;
    const safe=field(api,'safeAreaInset'),content=field(api,'contentSafeAreaInset');
    for(const edge of EDGES){
      setMeasurement('--miniapp-safe-'+edge,field(safe,edge),0,512);
      setMeasurement('--miniapp-content-safe-'+edge,field(content,edge),0,512);
    }
  }

  const compatible=atLeast('6.1');
  const back=compatible?field(api,'BackButton'):null;
  function previewStatus(){if(status){const copy=PREVIEW_COPY[doc?.documentElement?.lang]??PREVIEW_COPY.en;status.textContent=copy[api?0:1];}}
  function syncBack(){
    if(disposed)return;previewStatus();if(!back)return;
    const nonAssets=VIEW_BUTTONS.slice(1).some(id=>{
      const button=byId(id);
      return typeof button?.getAttribute==='function'&&button.getAttribute('aria-pressed')==='true';
    });
    const selected=doc?.querySelector?.('[data-tab][aria-current="page"]');
    const nonHome=selected&&selected.getAttribute('data-tab')!=='home';
    const sheet=byId('app-sheet')?.open===true,product=byId('app-ecosystem-detail')?.hidden===false;
    call(back,nonAssets||nonHome||sheet||product?'show':'hide');
  }
  function queueSync(){
    if(disposed||queued)return;
    queued=true;
    const run=()=>{queued=false;if(!disposed)syncBack();};
    // Let the portfolio's own handler finish its synchronous state reset first.
    if(typeof win?.queueMicrotask==='function')win.queueMicrotask(run);
    else queueMicrotask(run);
  }
  function nativeBack(){
    if(disposed)return;
    // The local app gets first refusal: inner review, modal, product, then tab.
    // This event carries no Telegram launch data, wallet or payment authority.
    const request=new Event('yldx-app-back',{cancelable:true});
    call(win,'dispatchEvent',request);
    if(request.defaultPrevented){queueSync();return;}
    const home=doc?.querySelector?.('[data-tab="home"]');
    call(home||byId('watch-view-assets'),'click');
    queueSync();
  }
  function dispose(){
    if(disposed)return;
    disposed=true;
    for(const cleanup of cleanups.splice(0).reverse())cleanup();
    call(back,'hide');
    for(const [name,value] of writtenProperties){
      // Leave a newer owner's measurement untouched.
      try{if(style?.getPropertyValue(name)===value)call(style,'removeProperty',name);}catch{}
    }
    writtenProperties.clear();
  }

  previewStatus();
  listen(win,'pagehide',event=>{if(!event?.persisted)dispose();});
  listen(win,'pageshow',event=>{if(event?.persisted&&!disposed){updateSizing();syncBack();}});
  if(!compatible)return dispose;

  call(api,'ready');
  call(api,'expand');
  call(api,'setHeaderColor','#0c0d12');
  call(api,'setBackgroundColor','#0c0d12');
  if(atLeast('7.10'))call(api,'setBottomBarColor','#0c0d12');
  if(call(back,'onClick',nativeBack))cleanups.push(()=>call(back,'offClick',nativeBack));
  listen(win,'yldx-app-navigation',queueSync);
  for(const [id,type] of DOM_EVENTS)listen(byId(id),type,queueSync);
  const events=['viewportChanged',...(atLeast('8.0')?['safeAreaChanged','contentSafeAreaChanged']:[])];
  for(const event of events){
    if(call(api,'onEvent',event,updateSizing))cleanups.push(()=>call(api,'offEvent',event,updateSizing));
  }
  updateSizing();
  syncBack();
  return dispose;
}

// Node imports expose only the adapter; ordinary browsers need no Telegram API.
if(typeof window!=='undefined'&&typeof document!=='undefined'){
  mountTelegramShell({api:window.Telegram?.WebApp,document,window});
}
