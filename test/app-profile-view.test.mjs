// SPDX-License-Identifier: Apache-2.0
import test from 'node:test';
import assert from 'node:assert/strict';
import {mountAppProfile} from '../web/app-profile-view.mjs';
import {createAppProfileStore,APP_PROFILE_STORAGE_KEY} from '../web/app-profile-domain.mjs';
const ADDRESS='0x'+'1'.repeat(40);
class Target{
  constructor(){this.listeners=new Map();}
  addEventListener(type,fn){if(!this.listeners.has(type))this.listeners.set(type,new Set());this.listeners.get(type).add(fn);}
  removeEventListener(type,fn){this.listeners.get(type)?.delete(fn);}
  fire(type,extra={}){const event={type,preventDefault(){this.defaultPrevented=true;},...extra};for(const fn of [...this.listeners.get(type)??[]])fn(event);return event;}
}
class Element extends Target{
  constructor(tag){super();this.tagName=tag.toUpperCase();this.attributes=new Map();this.children=[];this.value='';this._text='';this.disabled=false;}
  set textContent(value){this._text=String(value);this.children=[];}get textContent(){return this._text+this.children.map(item=>item.textContent).join('');}
  setAttribute(name,value){this.attributes.set(name,String(value));}getAttribute(name){return this.attributes.get(name)??null;}
  appendChild(el){el.parent=this;this.children.push(el);return el;}
  replaceChildren(...children){this.children=[];this._text='';for(const el of children)this.appendChild(el);}
  remove(){if(this.parent)this.parent.children=this.parent.children.filter(item=>item!==this);}
  click(){if(!this.disabled)this.fire('click');}
}
function all(root){return [root,...root.children.flatMap(all)];}
const named=(root,name)=>all(root).find(item=>item.name===name);
const action=(root,id)=>all(root).find(item=>item.getAttribute('data-profile-action')===id);
const form=(root,id)=>all(root).find(item=>item.getAttribute('data-profile-form')===id);
function fixture(options={}){
  const map=new Map([['yldx-ton-testnet-transfer-v1','FENCE']]),storage={getItem:key=>map.get(key)??null,setItem:(key,value)=>map.set(key,value),removeItem:key=>map.delete(key)},store=createAppProfileStore(storage);
  const doc={createElement:tag=>new Element(tag)},win=new Target(),container=new Element('main'),preferences=[],watched=[],blobs=[],revoked=[];
  win.localStorage=storage;win.Blob=class{constructor(parts,options){blobs.push({parts,options});}};win.URL={createObjectURL:()=> 'blob:public-profile',revokeObjectURL:url=>revoked.push(url)};win.setTimeout=fn=>fn();
  win.fetch=()=>assert.fail('Profile must not fetch.');win.open=()=>assert.fail('Profile must not open another app.');
  const dispose=mountAppProfile({document:doc,window:win,container,store,getAccountState:options.getAccountState,onPreferences:value=>preferences.push(value),onWatchAddress:value=>watched.push(value)});
  return {map,storage,store,doc,win,container,preferences,watched,blobs,revoked,dispose};
}

test('local profile shows accurate unavailable accounts, devices, notifications and security without fake toggles',()=>{
  const f=fixture(),text=f.container.textContent;
  assert.match(text,/Local profile/);assert.match(text,/Telegram, Apple and Google sign-in are not connected/);
  assert.match(text,/App biometrics and 2FA are not implemented/);assert.match(text,/there are no account server sessions/);
  assert.equal(all(f.container).some(item=>item.type==='password'||item.type==='checkbox'),false);
  const hrefs=all(f.container).filter(item=>item.tagName==='A').map(item=>item.getAttribute('href'));
  assert.ok(hrefs.includes('./privacy.html'));assert.ok(hrefs.includes('https://github.com/bergcapital/YLDX-Wallet-Web/blob/main/docs/THREAT-MODEL.md'));
  assert.equal(f.map.has(APP_PROFILE_STORAGE_KEY),false);f.dispose();
});
test('verified Telegram profile describes local account separation without claiming a financial ledger or wallet ownership',()=>{const f=fixture({getAccountState:()=>({status:'verified',accountId:'wa_'+'A'.repeat(32)})});assert.match(f.container.textContent,/Telegram verified/);assert.match(f.container.textContent,/not a private vault, financial ledger or proof of wallet ownership/);assert.equal(f.container.textContent.includes('Telegram, Apple and Google sign-in are not connected'),false);assert.equal(f.container.textContent.includes('wa_'),false);f.dispose();});
test('scoped storage matcher refreshes current-account preferences and ignores foreign-account events',()=>{const f=fixture(),own='yldx:account:v1:own:',foreign='yldx:account:v1:foreign:';f.win.matchesScopedStorageEvent=(key,bare)=>key===null||key===own+bare;f.store.patchPreferences({alias:'Updated'});f.win.fire('storage',{key:foreign+APP_PROFILE_STORAGE_KEY});assert.equal(f.preferences.length,0);assert.equal(f.container.textContent.includes('Updated'),false);f.win.fire('storage',{key:own+APP_PROFILE_STORAGE_KEY});assert.equal(f.preferences.length,1);assert.match(f.container.textContent,/Updated/);f.dispose();});

test('preference save persists real choices and rerenders the entire profile in selected language',()=>{
  const f=fixture();
  named(f.container,'alias').value='My YLDX';named(f.container,'locale').value='en';named(f.container,'theme').value='light';named(f.container,'displayCurrency').value='EUR';named(f.container,'reducedMotion').value='reduce';
  const event=form(f.container,'preferences').fire('submit');assert.equal(event.defaultPrevented,true);
  assert.deepEqual(f.preferences[0],{alias:'My YLDX',locale:'en',theme:'light',displayCurrency:'EUR',reducedMotion:'reduce'});
  assert.match(f.container.textContent,/Preferences saved in this browser/);assert.match(f.container.textContent,/amounts are not converted/);assert.match(f.container.textContent,/My YLDX/);
  assert.equal(named(f.container,'theme').value,'light');assert.equal(named(f.container,'displayCurrency').value,'EUR');f.dispose();
});

test('English is the unwritten base and all four language options rerender labels, errors and local-only limits',()=>{
  const f=fixture();assert.equal(f.store.readPreferences().locale,'en');assert.equal(f.map.has(APP_PROFILE_STORAGE_KEY),false);assert.equal(f.container.children[0].getAttribute('lang'),'en');
  const expected={
    en:{title:'Profile',saved:'Preferences saved in this browser.',address:'Public address',error:'Check the complete public address',security:'App biometrics and 2FA are not implemented',legal:'Self-custody alone does not establish an exemption'},
    it:{title:'Profilo',saved:'Preferenze salvate in questo browser.',address:'Indirizzo pubblico',error:'Controlla l’indirizzo pubblico completo',security:'Biometria e 2FA dell’app non sono implementate',legal:'La sola autocustodia non dimostra un’esenzione'},
    es:{title:'Perfil',saved:'Preferencias guardadas en este navegador.',address:'Dirección pública',error:'Comprueba la dirección pública completa',security:'La biometría y el 2FA de la aplicación no están implementados',legal:'La autocustodia por sí sola no acredita una exención'},
    ru:{title:'Профиль',saved:'Настройки сохранены в этом браузере.',address:'Публичный адрес',error:'Проверьте полный публичный адрес',security:'Биометрия и 2FA приложения не реализованы',legal:'Некостодиальный подход сам по себе не подтверждает освобождение'},
  };
  for(const [locale,copy]of Object.entries(expected)){
    const language=named(f.container,'locale');assert.deepEqual(language.children.map(item=>[item.value,item.textContent]),[['en','English'],['it','Italiano'],['es','Español'],['ru','Русский']]);language.value=locale;form(f.container,'preferences').fire('submit');
    const root=f.container.children[0];assert.equal(root.getAttribute('lang'),locale);assert.equal(root.getAttribute('aria-label'),copy.title);assert.ok(root.textContent.includes(copy.saved));assert.ok(root.textContent.includes(copy.address));assert.ok(root.textContent.includes(copy.security));assert.ok(root.textContent.includes(copy.legal));assert.equal(root.textContent.includes('undefined'),false);
    named(f.container,'network').value='ethereum';named(f.container,'address').value='invalid';form(f.container,'address').fire('submit');assert.ok(f.container.textContent.includes(copy.error));assert.deepEqual(f.store.listAddresses(),[]);assert.equal(f.map.get('yldx-ton-testnet-transfer-v1'),'FENCE');
  }f.dispose();
});

test('stored Russian remains honored; unsupported stored locales fail closed without replacement',()=>{
  const f=fixture();f.store.patchPreferences({locale:'ru',alias:'Сохранено'});const raw=f.map.get(APP_PROFILE_STORAGE_KEY);f.dispose.refresh();assert.equal(f.container.children[0].getAttribute('lang'),'ru');assert.match(f.container.textContent,/Локальный профиль/);assert.equal(f.map.get(APP_PROFILE_STORAGE_KEY),raw);
  f.map.set(APP_PROFILE_STORAGE_KEY,JSON.stringify({...JSON.parse(raw),preferences:{...JSON.parse(raw).preferences,locale:'xx'}}));const unsupported=f.map.get(APP_PROFILE_STORAGE_KEY);f.win.fire('languagechange');assert.equal(form(f.container,'preferences'),undefined);assert.equal(f.map.get(APP_PROFILE_STORAGE_KEY),unsupported);assert.equal(f.map.get('yldx-ton-testnet-transfer-v1'),'FENCE');f.dispose();
});

test('address form saves a public chain-bound address, watches only via callback, and removes it',()=>{
  const f=fixture();named(f.container,'network').value='base';named(f.container,'address').value=ADDRESS;named(f.container,'label').value='<img src=x>';
  form(f.container,'address').fire('submit');assert.equal(f.store.listAddresses().length,1);
  assert.match(f.container.textContent,/<img src=x>/);
  const images=all(f.container).filter(item=>item.tagName==='IMG');assert.equal(images.length,1);assert.equal(images[0].src,'./defiguru-brain.webp');assert.equal(images[0].alt,'');assert.equal(images[0].getAttribute('aria-hidden'),'true');
  action(f.container,'watch-address').click();assert.equal(f.watched[0].network,'base');assert.equal(f.watched[0].address,ADDRESS);
  action(f.container,'remove-address').click();assert.deepEqual(f.store.listAddresses(),[]);assert.equal(f.map.get('yldx-ton-testnet-transfer-v1'),'FENCE');f.dispose();
});

test('invalid address is rejected without a wallet, identity or network request',()=>{
  const f=fixture();named(f.container,'network').value='ethereum';named(f.container,'address').value='not an address';form(f.container,'address').fire('submit');
  assert.deepEqual(f.store.listAddresses(),[]);assert.match(f.container.textContent,/Check the complete public address/);assert.equal(f.map.has(APP_PROFILE_STORAGE_KEY),false);f.dispose();
});

test('export emits only public profile JSON and revokes its object URL',()=>{
  const f=fixture();f.store.addAddress({network:'sepolia',address:ADDRESS});f.dispose.refresh();action(f.container,'export-profile').click();
  assert.equal(f.blobs.length,1);assert.equal(f.blobs[0].options.type,'application/json');const serialized=f.blobs[0].parts[0];assert.equal(JSON.parse(serialized).addresses[0].network,'sepolia');assert.equal(serialized.includes('FENCE'),false);assert.deepEqual(f.revoked,['blob:public-profile']);f.dispose();
});

test('clear is explicitly scoped and requires its own second UI action, preserving transfer fences',()=>{
  const f=fixture();f.store.patchPreferences({alias:'Local'});f.store.addAddress({network:'base',address:ADDRESS});f.dispose.refresh();
  action(f.container,'clear-profile').click();assert.equal(f.store.listAddresses().length,1);assert.match(f.container.textContent,/TON and EVM transfer journals will remain/);
  action(f.container,'cancel-clear').click();assert.equal(f.store.listAddresses().length,1);
  action(f.container,'clear-profile').click();action(f.container,'confirm-clear').click();
  assert.equal(f.store.readPreferences().alias,'');assert.equal(f.store.listAddresses().length,0);assert.equal(f.map.get('yldx-ton-testnet-transfer-v1'),'FENCE');assert.equal(f.map.has(APP_PROFILE_STORAGE_KEY),false);f.dispose();
});

test('corrupted profile renders an explicit own-key recovery without overwriting stored data',()=>{
  const f=fixture();f.map.set(APP_PROFILE_STORAGE_KEY,'BROKEN');f.dispose.refresh();assert.match(f.container.textContent,/It has not been overwritten/);assert.equal(form(f.container,'preferences'),undefined);assert.equal(f.map.get(APP_PROFILE_STORAGE_KEY),'BROKEN');
  action(f.container,'clear-profile').click();action(f.container,'confirm-clear').click();assert.ok(form(f.container,'preferences'));assert.equal(f.map.get('yldx-ton-testnet-transfer-v1'),'FENCE');f.dispose();
});

test('storage/language refresh remains local, responds to current stored locale, and disposal removes listeners',()=>{
  const f=fixture();f.store.patchPreferences({locale:'it',theme:'system'});f.win.fire('storage',{key:'unrelated'});assert.match(f.container.textContent,/Local profile/);
  f.win.fire('storage',{key:APP_PROFILE_STORAGE_KEY});assert.match(f.container.textContent,/Profilo locale/);assert.equal(f.preferences[0].theme,'system');
  f.store.patchPreferences({locale:'ru'});f.win.fire('languagechange');assert.match(f.container.textContent,/Локальный профиль/);
  f.dispose();f.dispose();assert.equal(f.container.children.length,0);assert.equal(f.win.listeners.get('storage').size,0);assert.equal(f.win.listeners.get('languagechange').size,0);f.win.fire('storage',{key:APP_PROFILE_STORAGE_KEY});assert.equal(f.container.children.length,0);
});
