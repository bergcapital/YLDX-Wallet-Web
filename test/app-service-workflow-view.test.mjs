// SPDX-License-Identifier: Apache-2.0
import test from 'node:test';
import assert from 'node:assert/strict';
import {mountAppServices} from '../web/app-services-view.mjs';
import {createServiceIntentStore,APP_SERVICE_INTENT_STORAGE_KEY} from '../web/app-service-intents.mjs';

class Element{
  constructor(tag='div'){this.tagName=tag.toUpperCase();this.attributes=new Map();this.children=[];this.listeners=new Map();this._text='';this.value='';this.className='';this.disabled=false;this.hidden=false;}
  set textContent(value){this._text=String(value);this.children=[];}get textContent(){return this._text+this.children.map(x=>x.textContent).join('');}
  set innerHTML(_){assert.fail('Only safe DOM text is allowed');}
  append(...nodes){this.children.push(...nodes);}replaceChildren(...nodes){this._text='';this.children=[];this.append(...nodes);}
  setAttribute(name,value){this.attributes.set(name,String(value));}getAttribute(name){return this.attributes.get(name)??null;}removeAttribute(name){this.attributes.delete(name);}
  addEventListener(type,fn){if(!this.listeners.has(type))this.listeners.set(type,new Set());this.listeners.get(type).add(fn);}removeEventListener(type,fn){this.listeners.get(type)?.delete(fn);}
  fire(type='click'){if(type==='click'&&this.disabled)return;for(const fn of [...(this.listeners.get(type)??[])])fn({target:this,type});}
}
const all=(node,fn)=>[...(fn(node)?[node]:[]),...node.children.flatMap(x=>all(x,fn))];
const action=(node,id)=>all(node,x=>x.getAttribute('data-service-action')===id)[0];
const field=node=>all(node,x=>x.tagName==='INPUT')[0];
const flush=async()=>{await Promise.resolve();await Promise.resolve();await Promise.resolve();};
function fixture({locale='ru',provider,storageUnavailable=false,injectStore=true}={}){
  const data=new Map([['unrelated-ton-journal','KEEP_PENDING_UNKNOWN'],['unrelated-profile','KEEP_PROFILE']]),failures={write:false,remove:false};let storageReads=0;
  const storage={getItem:key=>data.get(key)??null,setItem(key,value){if(failures.write)throw Error('Private quota diagnostics');data.set(key,value);},removeItem(key){if(failures.remove)throw Error('Private remove diagnostics');data.delete(key);},clear(){assert.fail('Global storage clearing is forbidden');}};
  const store=createServiceIntentStore(storage),sheets=[],walletActions=[],window={navigator:{clipboard:{writeText:async()=>{}}}};
  Object.defineProperty(window,'localStorage',{get(){storageReads++;if(storageUnavailable)throw Error('Private storage diagnostics');return storage;}});
  for(const name of ['fetch','open','Telegram','sessionStorage'])Object.defineProperty(window,name,{get(){assert.fail('No ambient authority or provider request: '+name);}});
  const document={activeElement:null,createElement(tag){assert.ok(!['form','iframe','script'].includes(tag));const node=new Element(tag);node.focus=()=>{document.activeElement=node;};return node;}};
  const container=new Element(),showSheet=options=>{const sheet={host:new Element(),options,closed:false};sheet.close=()=>{if(sheet.closed)return;sheet.closed=true;options.onClose?.();};sheets.push(sheet);options.render(sheet.host);return sheet.close;};
  const view=mountAppServices({document,window,container,getLocale:()=>locale,showSheet,onWalletAction:value=>walletActions.push(value),...(injectStore?{intentStore:store}:{}),...(provider?{quoteProvider:provider}:{})});
  return {view,container,store,data,storage,failures,document,walletActions,last:()=>sheets.at(-1),host:()=>sheets.at(-1).host,storageReads:()=>storageReads};
}
function prepareAndSave(f){action(f.host(),'prepare-draft').fire();assert.equal(f.host().getAttribute('data-workflow-stage'),'prepared');action(f.host(),'review-draft').fire();assert.equal(f.host().getAttribute('data-workflow-stage'),'review');action(f.host(),'save-draft').fire();assert.equal(f.host().getAttribute('data-workflow-stage'),'saved');}

test('every commercial selection prepares, reviews and saves only exact nonsensitive local preferences',()=>{
  const cases=[
    ['cards',f=>action(f.host(),'card-lilac').fire(),{finish:'lilac'}],
    ['sbp',()=>{}, {method:'sbp'}],
    ['qr',()=>{}, {method:'qr'}],
    ['bank-topup',f=>action(f.host(),'method-bank-account').fire(),{method:'bank-account'}],
    ['bank-withdraw',f=>action(f.host(),'method-sbp').fire(),{method:'sbp'}],
    ['esim',f=>action(f.host(),'country-TR').fire(),{country:'TR'}],
    ['stars',f=>{action(f.host(),'choice-500').fire();action(f.host(),'choice-gift').fire();},{quantity:500,recipient:'gift'}],
    ['premium',f=>action(f.host(),'choice-12').fire(),{months:12,recipient:'self'}],
    ['steam',f=>action(f.host(),'choice-KZ').fire(),{region:'KZ'}],
    ['promo',f=>{field(f.host()).value='NOT_STORED_2026';action(f.host(),'check-promo').fire();},{validShape:true}],
  ];
  for(const [serviceId,select,preferences]of cases){
    let apiCalls=0;const f=fixture({provider:{requestQuote(){apiCalls++;assert.fail('API requires its own click');}}});f.view.open(serviceId);select(f);assert.deepEqual(f.store.list(),[]);prepareAndSave(f);
    const [saved]=f.store.list();assert.equal(saved.serviceId,serviceId);assert.equal(saved.status,'local_draft');assert.deepEqual(saved.preferences,preferences);assert.equal(apiCalls,0);assert.deepEqual(f.walletActions,[]);assert.match(f.host().textContent,/Не заказ, не платёж/);
    const raw=f.data.get(APP_SERVICE_INTENT_STORAGE_KEY);assert.equal(raw.includes('NOT_STORED_2026'),false);assert.equal(/PAN|CVV|username|phone|seed|password/.test(raw),false);f.view.dispose();
  }
});

test('cancel and Back preserve the precise eSIM country and original search filters without saving',()=>{
  const f=fixture();f.view.open('esim');field(f.host()).value='Turkey';field(f.host()).fire('input');action(f.host(),'region-asia').fire();action(f.host(),'country-TR').fire();action(f.host(),'prepare-draft').fire();action(f.host(),'review-draft').fire();
  assert.equal(f.document.activeElement.textContent,'Проверьте черновик');action(f.host(),'cancel-draft').fire();assert.match(f.host().textContent,/Подготовка отменена/);assert.deepEqual(f.store.list(),[]);
  assert.equal(f.view.handleBack(),true);assert.match(f.host().textContent,/Турция/);assert.equal(f.view.handleBack(),true);assert.equal(field(f.host()).value,'Turkey');assert.equal(action(f.host(),'region-asia').getAttribute('aria-pressed'),'true');assert.ok(action(f.host(),'country-TR'));assert.equal(action(f.host(),'country-DE'),undefined);
  assert.equal(f.view.handleBack(),true);assert.equal(f.last().closed,true);assert.equal(f.view.handleBack(),false);f.view.dispose();
});

test('switched fiat review describes its actual route and selected method rather than original sheet identity',()=>{
  const f=fixture();f.view.open('sbp');action(f.host(),'choice-bank-withdraw').fire();action(f.host(),'method-bank-account').fire();action(f.host(),'prepare-draft').fire();action(f.host(),'review-draft').fire();assert.match(f.host().textContent,/Вывести в банк/);assert.match(f.host().textContent,/Банковский счёт/);
  f.view.handleBack();assert.equal(action(f.host(),'method-bank-account').getAttribute('aria-pressed'),'true');assert.deepEqual(f.store.list(),[]);f.view.dispose();
});

test('saved drafts can be reopened, edited in place and explicitly removed without touching transfer journals',()=>{
  const f=fixture();f.view.open('stars');action(f.host(),'choice-500').fire();prepareAndSave(f);const id=f.store.list()[0].id;f.last().close();action(f.container,'open-drafts').fire();assert.match(f.host().textContent,/Мои черновики/);action(f.host(),'open-draft-'+id).fire();action(f.host(),'edit-draft').fire();assert.equal(action(f.host(),'choice-500').getAttribute('aria-pressed'),'true');action(f.host(),'choice-1000').fire();prepareAndSave(f);
  assert.equal(f.store.list().length,1);assert.equal(f.store.list()[0].id,id);assert.equal(f.store.list()[0].preferences.quantity,1000);action(f.host(),'open-saved-draft').fire();action(f.host(),'remove-draft').fire();assert.equal(f.store.list().length,1);action(f.host(),'confirm-remove-draft').fire();assert.deepEqual(f.store.list(),[]);assert.match(f.host().textContent,/Сохранённых черновиков пока нет/);assert.equal(f.data.get('unrelated-ton-journal'),'KEEP_PENDING_UNKNOWN');assert.equal(f.data.get('unrelated-profile'),'KEEP_PROFILE');f.view.dispose();
});

test('quota failure has a real retry path and never shows saved; corrupt drafts require explicit own-key recovery',()=>{
  const f=fixture();f.view.open('steam');action(f.host(),'prepare-draft').fire();action(f.host(),'review-draft').fire();f.failures.write=true;action(f.host(),'save-draft').fire();assert.match(f.host().textContent,/Не удалось прочитать или сохранить/);assert.equal(f.host().textContent.includes('Private quota'),false);assert.equal(f.host().textContent.includes('Черновик сохранён'),false);
  f.failures.write=false;action(f.host(),'retry-drafts').fire();action(f.host(),'save-draft').fire();assert.equal(f.store.list().length,1);f.last().close();f.data.set(APP_SERVICE_INTENT_STORAGE_KEY,'corrupt <script>');f.view.open('drafts');assert.match(f.host().textContent,/Не удалось прочитать/);assert.equal(f.host().textContent.includes('Сохранённых черновиков пока нет'),false);assert.equal(f.data.get(APP_SERVICE_INTENT_STORAGE_KEY),'corrupt <script>');action(f.host(),'clear-drafts').fire();assert.equal(f.data.get(APP_SERVICE_INTENT_STORAGE_KEY),'corrupt <script>');action(f.host(),'confirm-clear-drafts').fire();assert.equal(f.data.has(APP_SERVICE_INTENT_STORAGE_KEY),false);assert.match(f.host().textContent,/Сохранённых черновиков пока нет/);assert.equal(f.data.get('unrelated-ton-journal'),'KEEP_PENDING_UNKNOWN');f.view.dispose();
});

test('a stale open draft cannot overwrite or remove newer selections from another view',()=>{
  const f=fixture();f.view.open('stars');prepareAndSave(f);const first=f.store.list()[0];action(f.host(),'open-saved-draft').fire();action(f.host(),'edit-draft').fire();action(f.host(),'choice-500').fire();action(f.host(),'prepare-draft').fire();action(f.host(),'review-draft').fire();
  const newer=f.store.save({id:first.id,serviceId:'stars',preferences:{quantity:1000,recipient:'gift'}});action(f.host(),'save-draft').fire();assert.match(f.host().textContent,/Не удалось прочитать или сохранить/);assert.equal(f.store.get(first.id).revision,newer.revision);assert.equal(f.store.get(first.id).preferences.quantity,1000);
  action(f.host(),'show-drafts').fire();action(f.host(),'open-draft-'+first.id).fire();action(f.host(),'remove-draft').fire();const latest=f.store.save({id:first.id,serviceId:'stars',preferences:{quantity:250,recipient:'self'}});action(f.host(),'confirm-remove-draft').fire();assert.match(f.host().textContent,/Не удалось прочитать или сохранить/);assert.equal(f.store.get(first.id).revision,latest.revision);assert.equal(f.store.get(first.id).preferences.quantity,250);assert.equal(f.data.get('unrelated-ton-journal'),'KEEP_PENDING_UNKNOWN');f.view.dispose();
});

test('editing across Stars and Premium creates a separate draft and preserves the original product',()=>{
  const f=fixture();f.view.open('stars');prepareAndSave(f);const original=f.store.list()[0];action(f.host(),'open-saved-draft').fire();action(f.host(),'edit-draft').fire();action(f.host(),'choice-premium').fire();action(f.host(),'choice-12').fire();prepareAndSave(f);
  const records=f.store.list();assert.equal(records.length,2);assert.deepEqual(f.store.get(original.id),original);assert.equal(records[1].serviceId,'premium');assert.deepEqual(records[1].preferences,{months:12,recipient:'self'});assert.notEqual(records[1].id,original.id);f.view.dispose();
});

test('storage is accessed only for explicit persistence/listing and unavailable storage is not an empty book',()=>{
  const f=fixture({injectStore:false,storageUnavailable:true});assert.equal(f.storageReads(),0);f.view.open('cards');action(f.host(),'prepare-draft').fire();action(f.host(),'review-draft').fire();assert.equal(f.storageReads(),0);action(f.host(),'save-draft').fire();assert.equal(f.storageReads(),1);assert.match(f.host().textContent,/Не удалось прочитать или сохранить/);assert.equal(f.host().textContent.includes('Private storage'),false);assert.deepEqual(f.walletActions,[]);f.view.dispose();
});

test('API checks require an explicit click, retry manually, and cannot revive closed or replaced screens',async()=>{
  let calls=0,resolve;const f=fixture({provider:{requestQuote(value){calls++;assert.equal(value.status,'review');return new Promise(done=>{resolve=done;});}}});f.view.open('stars');action(f.host(),'prepare-draft').fire();action(f.host(),'review-draft').fire();assert.equal(calls,0);const check=action(f.host(),'check-draft-api');check.fire();check.fire();assert.equal(calls,1);assert.equal(check.disabled,true);action(f.host(),'back-draft').fire();const text=f.host().textContent;resolve({status:'available',quote:{price:1},orderCreated:true});await flush();assert.equal(f.host().textContent,text);assert.equal(f.host().textContent.includes('price'),false);assert.deepEqual(f.store.list(),[]);assert.deepEqual(f.walletActions,[]);
  action(f.host(),'prepare-draft').fire();action(f.host(),'review-draft').fire();action(f.host(),'check-draft-api').fire();f.last().close();resolve({status:'API_NOT_CONFIGURED'});await flush();assert.equal(f.last().closed,true);assert.equal(f.view.handleBack(),false);f.view.dispose();
});

test('default API returns honest unavailable status and the complete local workflow is bilingual',async()=>{
  const f=fixture({locale:'en'});assert.equal(action(f.container,'open-drafts').textContent,'My drafts');f.view.open('premium');action(f.host(),'prepare-draft').fire();assert.equal(f.document.activeElement.textContent,'Selection prepared');action(f.host(),'review-draft').fire();const check=action(f.host(),'check-draft-api');check.fire();await flush();assert.equal(check.disabled,false);assert.equal(all(f.host(),x=>x.getAttribute('data-api-state')==='API_NOT_CONFIGURED').length,1);assert.match(f.host().textContent,/Not an order, payment/);assert.equal(action(f.host(),'checkout-unavailable'),undefined);action(f.host(),'cancel-draft').fire();assert.match(f.host().textContent,/Preparation cancelled/);assert.deepEqual(f.store.list(),[]);f.view.dispose();
});


test('all four locales keep preparation review readiness persistence editing and errors in the selected language',async()=>{
  const labels={en:['My drafts','Selection prepared','Review your draft','Draft saved','Edit selection','Drafts could not be read or saved'],it:['Le mie bozze','Scelta preparata','Controlla la bozza','Bozza salvata','Modifica la scelta','Impossibile leggere o salvare le bozze'],es:['Mis borradores','Selección preparada','Revisa tu borrador','Borrador guardado','Editar selección','No se pudieron leer ni guardar los borradores'],ru:['Мои черновики','Выбор подготовлен','Проверьте черновик','Черновик сохранён','Изменить выбор','Не удалось прочитать или сохранить']};
  for(const [locale,expected]of Object.entries(labels)){
    const f=fixture({locale});assert.equal(action(f.container,'open-drafts').textContent,expected[0]);f.view.open('premium');action(f.host(),'choice-12').fire();action(f.host(),'prepare-draft').fire();assert.equal(f.document.activeElement.textContent,expected[1]);action(f.host(),'review-draft').fire();assert.equal(f.document.activeElement.textContent,expected[2]);action(f.host(),'check-draft-api').fire();await flush();assert.equal(all(f.host(),x=>x.getAttribute('data-api-state')==='API_NOT_CONFIGURED').length,1);if(locale!=='ru')assert.equal(/[А-Яа-яЁё]/.test(f.host().textContent),false);
    action(f.host(),'save-draft').fire();assert.equal(f.document.activeElement.textContent,expected[3]);assert.deepEqual(f.store.list()[0].preferences,{months:12,recipient:'self'});action(f.host(),'open-saved-draft').fire();assert.equal(action(f.host(),'edit-draft').textContent,expected[4]);action(f.host(),'edit-draft').fire();action(f.host(),'prepare-draft').fire();action(f.host(),'review-draft').fire();f.failures.write=true;action(f.host(),'save-draft').fire();assert.ok(f.host().textContent.includes(expected[5]));assert.equal(f.host().textContent.includes('Private quota'),false);if(locale!=='ru')assert.equal(/[А-Яа-яЁё]/.test(f.host().textContent),false);f.view.dispose();
  }
});
