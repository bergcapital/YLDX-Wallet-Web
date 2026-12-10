// SPDX-License-Identifier: Apache-2.0
// Synthetic Telegram presentation capabilities, without tokens or launch data.
import test from 'node:test';
import assert from 'node:assert/strict';
import {mountTelegramShell} from '../web/telegram-app.mjs';

function fixture(version='8.0'){
  const calls=[],events=new Map(),elements=new Map(),properties=new Map(),microtasks=[];
  const element=()=>({attributes:new Map(),listeners:new Map(),textContent:'',getAttribute(k){return this.attributes.get(k);},addEventListener(k,f){const a=this.listeners.get(k)||[];a.push(f);this.listeners.set(k,a);},removeEventListener(k,f){this.listeners.set(k,(this.listeners.get(k)||[]).filter(x=>x!==f));},fire(k,event){for(const f of [...(this.listeners.get(k)||[])])f(event);},click(){this.fire('click');}});
  const byId=id=>{if(!elements.has(id))elements.set(id,element());return elements.get(id);};
  const select=view=>{for(const v of ['assets','lp','activity'])byId('watch-view-'+v).attributes.set('aria-pressed',String(v===view));};
  for(const v of ['assets','lp','activity'])byId('watch-view-'+v).addEventListener('click',()=>select(v));
  select('assets');
  let backHandler,forbiddenReads=0;
  const BackButton={show(){calls.push('back.show');},hide(){calls.push('back.hide');},onClick(f){backHandler=f;calls.push('back.on');},offClick(f){assert.equal(f,backHandler);backHandler=null;calls.push('back.off');}};
  const api={isVersionAtLeast(v){const a=version.split('.').map(Number),b=String(v).split('.').map(Number);return a[0]>b[0]||(a[0]===b[0]&&(a[1]||0)>=(b[1]||0));},ready(){calls.push('ready');},expand(){calls.push('expand');},setHeaderColor(c){calls.push('header:'+c);},setBackgroundColor(c){calls.push('background:'+c);},setBottomBarColor(c){calls.push('bottom:'+c);},BackButton,viewportHeight:720,viewportStableHeight:700,safeAreaInset:{top:10,bottom:12,left:0,right:0},contentSafeAreaInset:{top:20,bottom:4,left:0,right:0},onEvent(k,f){events.set(k,f);},offEvent(k,f){assert.equal(events.get(k),f);events.delete(k);}};
  for(const name of ['initData','initDataUnsafe','user','CloudStorage','DeviceStorage','SecureStorage','BiometricManager','LocationManager','sendData','openInvoice','requestContact','requestWriteAccess'])Object.defineProperty(api,name,{get(){forbiddenReads++;throw Error('Forbidden identity, authority or payment capability');}});
  const win=element();win.queueMicrotask=f=>microtasks.push(f);
  win.dispatchEvent=event=>{win.fire(event.type,event);return !event.defaultPrevented;};
  const doc={getElementById:byId,documentElement:{style:{setProperty:(k,v)=>properties.set(k,v),getPropertyValue:k=>properties.get(k),removeProperty:k=>properties.delete(k)}}};
  const flush=()=>{while(microtasks.length)microtasks.shift()();};
  return {api,doc,win,byId,calls,events,properties,select,flush,nativeBack:()=>backHandler?.(),forbiddenReads:()=>forbiddenReads};
}

test('ordinary browsers and old clients keep the portfolio usable without Telegram capabilities',()=>{
  for(const api of [undefined,{},fixture('6.0').api]){
    const f=fixture();const stop=mountTelegramShell({api,document:f.doc,window:f.win});
    assert.equal(typeof stop,'function');assert.deepEqual(f.calls,[]);stop();stop();
  }
});

test('the shell reads only presentation fields and never touches identity, storage, payments or authority',()=>{
  const f=fixture();const stop=mountTelegramShell({api:f.api,document:f.doc,window:f.win});
  assert.deepEqual(f.calls.slice(0,4),['ready','expand','header:#0c0d12','background:#0c0d12']);
  assert.equal(f.forbiddenReads(),0);assert.equal(f.byId('telegram-shell-status').textContent,'Review preview');
  assert.equal(f.properties.get('--miniapp-safe-top'),'10px');
  assert.equal(f.properties.get('--miniapp-content-safe-bottom'),'4px');
  stop();assert.equal(f.forbiddenReads(),0);
});

test('native Back follows real portfolio view state and returns to Assets through its existing button',()=>{
  const f=fixture();const stop=mountTelegramShell({api:f.api,document:f.doc,window:f.win});
  assert.equal(f.calls.at(-1),'back.hide');
  f.byId('watch-view-lp').click();f.flush();assert.equal(f.calls.at(-1),'back.show');
  f.nativeBack();f.flush();assert.equal(f.byId('watch-view-assets').getAttribute('aria-pressed'),'true');assert.equal(f.calls.at(-1),'back.hide');
  f.byId('watch-view-activity').click();f.flush();assert.equal(f.calls.at(-1),'back.show');
  f.byId('watch-clear').addEventListener('click',()=>f.select('assets'));
  f.byId('watch-clear').click();f.flush();assert.equal(f.calls.at(-1),'back.hide');
  stop();
});

test('sizing accepts only finite bounded numbers and removes superseded invalid values',()=>{
  const f=fixture();const stop=mountTelegramShell({api:f.api,document:f.doc,window:f.win});
  const update=f.events.get('safeAreaChanged');
  for(const invalid of [-1,513,Infinity,NaN,'100px; color:red',{},undefined]){
    f.api.safeAreaInset.top=invalid;update();assert.equal(f.properties.has('--miniapp-safe-top'),false);
    f.api.safeAreaInset.top=12.34567;update();assert.equal(f.properties.get('--miniapp-safe-top'),'12.346px');
  }
  f.api.viewportStableHeight=9000;f.events.get('viewportChanged')();assert.equal(f.properties.has('--miniapp-viewport-stable-height'),false);
  assert.equal(f.forbiddenReads(),0);stop();
});

test('6.1 clients receive supported controls without accessing newer safe-area properties',()=>{
  const f=fixture('6.1');Object.defineProperty(f.api,'safeAreaInset',{get(){assert.fail('8.0 field accessed');}});
  const stop=mountTelegramShell({api:f.api,document:f.doc,window:f.win});
  assert.deepEqual([...f.events.keys()],['viewportChanged']);assert.equal(f.properties.get('--miniapp-viewport-stable-height'),'700px');stop();
});

test('pagehide cleans up handlers, queued callbacks and only its own unchanged CSS values',()=>{
  const f=fixture();const stop=mountTelegramShell({api:f.api,document:f.doc,window:f.win});
  f.byId('watch-view-lp').click();
  f.properties.set('--miniapp-safe-top','40px'); // A later owner must be preserved.
  f.win.fire('pagehide');const count=f.calls.length;f.flush();
  assert.equal(f.calls.length,count);assert.equal(f.events.size,0);assert.equal(f.properties.get('--miniapp-safe-top'),'40px');
  assert.equal(f.properties.has('--miniapp-safe-bottom'),false);
  f.byId('watch-view-activity').click();f.flush();assert.equal(f.calls.length,count);
  stop();assert.equal(f.calls.length,count);assert.equal(f.forbiddenReads(),0);
});


test('bfcache navigation keeps the Telegram shell alive and refreshes safe-area measurements on return',()=>{
  const f=fixture();const stop=mountTelegramShell({api:f.api,document:f.doc,window:f.win});
  f.win.fire('pagehide',{persisted:true});assert.ok(f.events.size>0);
  f.api.safeAreaInset.top=18;f.win.fire('pageshow',{persisted:true});assert.equal(f.properties.get('--miniapp-safe-top'),'18px');
  f.byId('watch-view-lp').click();f.flush();assert.equal(f.calls.at(-1),'back.show');
  f.win.fire('pagehide',{persisted:false});assert.equal(f.events.size,0);stop();assert.equal(f.forbiddenReads(),0);
});

test('native Telegram Back follows integrated app selection and returns through its actual home control',()=>{
  const f=fixture();let selected='home',homeClicks=0;
  const home={click(){homeClicks++;selected='home';}};
  f.doc.querySelector=selector=>selector==='[data-tab="home"]'?home:selector==='[data-tab][aria-current="page"]'?{getAttribute:key=>key==='data-tab'?selected:null}:null;
  const stop=mountTelegramShell({api:f.api,document:f.doc,window:f.win});
  assert.equal(f.calls.at(-1),'back.hide');selected='profile';f.byId('app-nav').fire('click');f.flush();assert.equal(f.calls.at(-1),'back.show');
  f.nativeBack();f.flush();assert.equal(homeClicks,1);assert.equal(selected,'home');assert.equal(f.calls.at(-1),'back.hide');selected='services';f.byId('app-desktop-nav').fire('click');f.flush();assert.equal(f.calls.at(-1),'back.show');f.nativeBack();f.flush();assert.equal(homeClicks,2);assert.equal(selected,'home');assert.equal(f.forbiddenReads(),0);stop();
});

// Native bottom-bar branding must never access an unsupported client capability.
test('bottom-bar styling is guarded at Telegram 7.10 without authority access',()=>{
  for(const version of ['6.1','7.9']){const f=fixture(version);Object.defineProperty(f.api,'setBottomBarColor',{get(){assert.fail('unsupported bottom-bar capability accessed');}});const stop=mountTelegramShell({api:f.api,document:f.doc,window:f.win});assert.equal(f.forbiddenReads(),0);stop();}
  const f=fixture('7.10');const stop=mountTelegramShell({api:f.api,document:f.doc,window:f.win});assert.ok(f.calls.includes('bottom:#0c0d12'));assert.equal(f.forbiddenReads(),0);stop();
});

test('Home modal and native product Back visibility follow presentation events before fallback Home navigation',()=>{
  const f=fixture(),sheet=f.byId('app-sheet'),product=f.byId('app-ecosystem-detail');let home=0;
  f.doc.querySelector=selector=>selector==='[data-tab="home"]'?{click(){home++;}}:selector==='[data-tab][aria-current="page"]'?{getAttribute:()=> 'home'}:null;
  sheet.open=true;product.hidden=true;
  const localBack=event=>{if(sheet.open){sheet.open=false;event.preventDefault();}else if(!product.hidden){product.hidden=true;event.preventDefault();}};
  f.win.addEventListener('yldx-app-back',localBack);
  const stop=mountTelegramShell({api:f.api,document:f.doc,window:f.win});assert.equal(f.calls.at(-1),'back.show');
  f.nativeBack();f.flush();assert.equal(sheet.open,false);assert.equal(home,0);assert.equal(f.calls.at(-1),'back.hide');
  product.hidden=false;f.win.fire('yldx-app-navigation');f.flush();assert.equal(f.calls.at(-1),'back.show');f.nativeBack();f.flush();assert.equal(product.hidden,true);assert.equal(home,0);assert.equal(f.calls.at(-1),'back.hide');
  assert.equal(f.forbiddenReads(),0);stop();const count=f.calls.length;f.win.fire('yldx-app-navigation');f.flush();assert.equal(f.calls.length,count);assert.equal(f.win.listeners.get('yldx-app-navigation').length,0);
});

test('presentation labels support English, Italian, Spanish and Russian with English fallback without reading profile storage',()=>{
  for(const [locale,label]of Object.entries({en:'Review preview',it:'Anteprima di verifica',es:'Vista de revisión',ru:'Предпросмотр для проверки',unsupported:'Review preview'})){
    const f=fixture();f.doc.documentElement.lang=locale;Object.defineProperty(f.win,'localStorage',{get(){assert.fail('Telegram presentation must not inspect local account data.');}});const stop=mountTelegramShell({api:f.api,document:f.doc,window:f.win});assert.equal(f.byId('telegram-shell-status').textContent,label);assert.equal(f.forbiddenReads(),0);f.doc.documentElement.lang='it';f.win.fire('yldx-app-navigation');f.flush();assert.equal(f.byId('telegram-shell-status').textContent,'Anteprima di verifica');stop();
  }
});
