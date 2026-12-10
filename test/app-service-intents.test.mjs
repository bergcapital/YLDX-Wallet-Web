// SPDX-License-Identifier: Apache-2.0
// Local preferences and mocked storage only: no accounts, orders or network.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  APP_SERVICE_INTENT_STORAGE_KEY as KEY,APP_SERVICE_INTENT_SCHEMA as SCHEMA,
  APP_SERVICE_INTENT_LIMIT,APP_SERVICE_INTENT_MAX_CHARS,APP_SERVICE_INTENT_IDS,
  prepareServiceIntent,reviewServiceIntent,cancelServiceIntent,unavailableServiceIntent,
  serviceIntentReadiness,APP_SERVICE_INTENT_ERRORS,serviceIntentErrorMessage,createUnavailableServiceProvider,createServiceIntentStore,
} from '../web/app-service-intents.mjs';

const selections={
  cards:{finish:'lilac'},sbp:{method:'sbp'},'bank-topup':{method:'bank-card'},
  qr:{method:'qr'},'bank-withdraw':{method:'bank-account'},esim:{country:'TR'},
  stars:{quantity:250,recipient:'gift'},premium:{months:6,recipient:'self'},
  steam:{region:'KZ'},referrals:{},promo:{validShape:true},
};
const input=(serviceId='cards')=>({serviceId,preferences:{...selections[serviceId]}});
function storage(values=[]){
  const map=new Map(values),calls=[];
  return {map,calls,getItem(key){calls.push(['get',key]);return map.get(key)??null;},setItem(key,value){calls.push(['set',key]);map.set(key,value);},removeItem(key){calls.push(['remove',key]);map.delete(key);}};
}
const code=(action,wanted)=>assert.throws(action,error=>error.code===wanted);

test('all eleven service preparations review immutable exact preferences without creating an order',()=>{
  assert.deepEqual([...APP_SERVICE_INTENT_IDS].sort(),Object.keys(selections).sort());
  for(const serviceId of APP_SERVICE_INTENT_IDS){
    const raw=input(serviceId),prepared=prepareServiceIntent(raw);raw.preferences.extra='later change';
    assert.deepEqual(prepared,{serviceId,preferences:selections[serviceId],status:'prepared',financialOrder:false});
    const reviewed=reviewServiceIntent(prepared);
    assert.equal(reviewed.status,'review');assert.deepEqual(reviewed.preferences,selections[serviceId]);
    assert.ok(Object.isFrozen(reviewed)&&Object.isFrozen(reviewed.preferences));
    assert.throws(()=>reviewed.preferences.extra='mutation');
  }
});

test('unknown keys, secret/identity fields, getters, inherited properties and unsupported services fail before persistence',()=>{
  const s=storage(),store=createServiceIntentStore(s);let reads=0;
  const accessor={get finish(){reads++;return 'gold';}};
  for(const value of [
    {...input(),username:'not-accepted'}, {...input(),phone:'not-accepted'},
    {...input(),seed:'not-accepted'}, {...input(),password:'not-accepted'},
    {...input(),preferences:{finish:'gold',PAN:'not-accepted'}},
    {...input(),preferences:{finish:'gold',CVV:'not-accepted'}},
    {...input(),preferences:accessor},{...input(),preferences:Object.create({finish:'gold'})},
    Object.create(input()),{serviceId:'play',preferences:{}},{serviceId:'onchain',preferences:{}},
    {serviceId:'__proto__',preferences:{}},{serviceId:'cards',preferences:{finish:'gold',[Symbol('extra')]:true}},
  ])assert.throws(()=>store.save(value));
  assert.equal(reads,0);assert.equal(s.map.size,0);
});

test('only bounded service-specific primitive choices are accepted, including no actual promo code',()=>{
  for(const value of [
    {serviceId:'cards',preferences:{finish:'platinum'}},{serviceId:'cards',preferences:{finish:'Gold'}},
    {serviceId:'sbp',preferences:{method:'bank-card'}},{serviceId:'qr',preferences:{method:'camera'}},
    {serviceId:'esim',preferences:{country:'Turkey'}},{serviceId:'esim',preferences:{country:'tr'}},
    {serviceId:'stars',preferences:{quantity:'250',recipient:'gift'}},
    {serviceId:'stars',preferences:{quantity:NaN,recipient:'self'}},
    {serviceId:'stars',preferences:{quantity:100,recipient:'someone'}},
    {serviceId:'premium',preferences:{months:1,recipient:'self'}},
    {serviceId:'steam',preferences:{region:'person-name'}},
    {serviceId:'promo',preferences:{validShape:true,code:'SYNTHETIC-CODE'}},
    {serviceId:'promo',preferences:{validShape:'SYNTHETIC-CODE'}},
    {serviceId:'referrals',preferences:{referralId:'not-accepted'}},
  ])assert.throws(()=>prepareServiceIntent(value));
  for(const serviceId of ['bank-topup','bank-withdraw'])for(const method of ['bank-card','bank-account','sbp'])assert.equal(prepareServiceIntent({serviceId,preferences:{method}}).preferences.method,method);
  assert.equal(prepareServiceIntent({serviceId:'promo',preferences:{validShape:false}}).preferences.validShape,false);
});

test('quote unavailable, explicit retry and cancellation remain local and cannot become payment success',async()=>{
  const provider=createUnavailableServiceProvider(),prepared=prepareServiceIntent(input('esim'));
  await assert.rejects(provider.requestQuote(prepared),error=>error.code==='SERVICE_INTENT_REVIEW_REQUIRED');
  const reviewed=reviewServiceIntent(prepared),first=await provider.requestQuote(reviewed);
  assert.equal(first.status,'API_NOT_CONFIGURED');assert.equal(first.available,false);assert.equal(first.quote,null);assert.equal(first.orderCreated,false);
  const unavailable=unavailableServiceIntent(reviewed);
  assert.equal(unavailable.status,'quote_unavailable');assert.deepEqual(await provider.requestQuote(unavailable),first);
  const retried=reviewServiceIntent(unavailable);assert.deepEqual(await provider.requestQuote(retried),first);
  const cancelled=cancelServiceIntent(unavailable);assert.equal(cancelled.status,'cancelled');
  code(()=>reviewServiceIntent(cancelled),'SERVICE_INTENT_CANCELLED');
  await assert.rejects(provider.requestQuote(cancelled),error=>error.code==='SERVICE_INTENT_CANCELLED');
  assert.deepEqual(Object.keys(provider),['requestQuote']);
  for(const status of ['paid','ordered','delivered','available'])assert.throws(()=>reviewServiceIntent({...reviewed,status}));
  assert.throws(()=>reviewServiceIntent({...reviewed,financialOrder:true}));
});

test('readiness has service-specific bilingual gates and reuses the absent-provider service boundary',()=>{
  for(const id of APP_SERVICE_INTENT_IDS){
    const state=serviceIntentReadiness(id);
    assert.equal(state.status,'API_NOT_CONFIGURED');assert.equal(state.serviceId,id);assert.equal(state.providerId,null);
    assert.ok(state.missingGates.length>=3&&state.requirements.ru.length===state.missingGates.length&&state.requirements.en.length===state.missingGates.length);
    assert.ok(Object.isFrozen(state)&&Object.isFrozen(state.missingGates));
    assert.equal(state.reason,['promo','referrals'].includes(id)?'RULES_NOT_CONFIGURED':'NOT_CONFIGURED');
  }
  assert.notDeepEqual(serviceIntentReadiness('cards').missingGates,serviceIntentReadiness('esim').missingGates);
  assert.ok(serviceIntentReadiness('steam').missingGates.includes('TELEGRAM_STARS_CHECKOUT'));
  code(()=>serviceIntentReadiness('unapproved'),'UNKNOWN_SERVICE_INTENT');
});

test('waiting port never calls fetch, ambient localStorage, auth or order functions',async()=>{
  const priorFetch=Object.getOwnPropertyDescriptor(globalThis,'fetch'),priorStorage=Object.getOwnPropertyDescriptor(globalThis,'localStorage');
  Object.defineProperty(globalThis,'fetch',{configurable:true,value:()=>assert.fail('No network is authorized by local preparation')});
  Object.defineProperty(globalThis,'localStorage',{configurable:true,get:()=>assert.fail('No ambient storage capability')});
  try{
    for(const id of APP_SERVICE_INTENT_IDS)assert.equal((await createUnavailableServiceProvider().requestQuote(reviewServiceIntent(prepareServiceIntent(input(id))))).status,'API_NOT_CONFIGURED');
  }finally{
    if(priorFetch)Object.defineProperty(globalThis,'fetch',priorFetch);else delete globalThis.fetch;
    if(priorStorage)Object.defineProperty(globalThis,'localStorage',priorStorage);else delete globalThis.localStorage;
  }
});

test('new store is read-only until explicit save, bounds revisions and reloads exact local drafts',()=>{
  const s=storage(),store=createServiceIntentStore(s);
  assert.deepEqual(store.read(),{schema:SCHEMA,revision:0,nextId:1,drafts:[]});assert.equal(s.map.size,0);
  const first=store.save(input('cards'),{expectedRevision:0});
  assert.deepEqual(first,{id:'intent-1',...input('cards'),status:'local_draft',revision:1});
  const second=store.save(input('stars'),{expectedRevision:1});assert.equal(second.id,'intent-2');
  assert.deepEqual(createServiceIntentStore(s).list(),[first,second]);assert.deepEqual(store.get(first.id),first);assert.equal(store.get('intent-99'),null);
  const changed=store.save({id:first.id,serviceId:'cards',preferences:{finish:'gold'}},{expectedRevision:2});
  assert.equal(changed.id,first.id);assert.equal(changed.revision,3);assert.equal(store.read().nextId,3);
  assert.equal(store.list().length,2);assert.equal(store.get(first.id).preferences.finish,'gold');
  assert.ok(Object.isFrozen(store.list())&&Object.isFrozen(store.list()[0]));
  code(()=>store.save({id:first.id,...input('esim')}),'SERVICE_DRAFT_TYPE_CHANGED');
  code(()=>store.save({id:'intent-99',...input()}),'UNKNOWN_SERVICE_DRAFT');
});

test('stale explicit revision and a known change between storage read and write are never overwritten',()=>{
  const s=storage(),store=createServiceIntentStore(s);store.save(input());const original=s.map.get(KEY);
  code(()=>store.save(input('esim'),{expectedRevision:0}),'SERVICE_INTENTS_CHANGED_RETRY');assert.equal(s.map.get(KEY),original);
  code(()=>store.remove('intent-1',{expectedRevision:0}),'SERVICE_INTENTS_CHANGED_RETRY');
  const newer=createServiceIntentStore(storage([[KEY,original]]));newer.save(input('esim'));let reads=0,writes=0;
  const raced={getItem(){return ++reads===1?original:JSON.stringify(newer.read());},setItem(){writes++;},removeItem(){writes++;}};
  code(()=>createServiceIntentStore(raced).save(input('stars')),'SERVICE_INTENTS_CHANGED_RETRY');assert.equal(writes,0);
});

test('capacity, deletion and updates cannot create unbounded or silently replaced preferences',()=>{
  const store=createServiceIntentStore(storage());
  for(let i=0;i<APP_SERVICE_INTENT_LIMIT;i++)store.save(input());
  code(()=>store.save(input('esim')),'SERVICE_DRAFT_LIMIT');
  const first=store.list()[0];store.save({id:first.id,serviceId:'cards',preferences:{finish:'gold'}});assert.equal(store.list().length,APP_SERVICE_INTENT_LIMIT);
  assert.equal(store.remove(first.id).length,APP_SERVICE_INTENT_LIMIT-1);code(()=>store.remove(first.id),'UNKNOWN_SERVICE_DRAFT');
  assert.equal(store.save(input('esim')).id,'intent-'+(APP_SERVICE_INTENT_LIMIT+1));
});

test('corrupt, unknown, oversized, duplicate or invented paid data fails closed until explicit own-key recovery',()=>{
  const s=storage(),store=createServiceIntentStore(s);store.save(input());const valid=store.read();
  const bad=[
    '{broken','x'.repeat(APP_SERVICE_INTENT_MAX_CHARS+1),JSON.stringify({...valid,balance:'0'}),
    JSON.stringify({...valid,schema:'future'}),JSON.stringify({...valid,revision:-1}),JSON.stringify({...valid,nextId:1}),
    JSON.stringify({...valid,drafts:[valid.drafts[0],valid.drafts[0]]}),
    JSON.stringify({...valid,drafts:[{...valid.drafts[0],status:'paid'}]}),
    JSON.stringify({...valid,drafts:[{...valid.drafts[0],revision:99}]}),
    JSON.stringify({...valid,drafts:[{...valid.drafts[0],preferences:{finish:'gold',username:'not-accepted'}}]}),
  ];
  for(const raw of bad){
    const damaged=storage([[KEY,raw],['unrelated','PRESERVE']]),candidate=createServiceIntentStore(damaged);
    code(()=>candidate.list(),'INVALID_SERVICE_INTENTS');code(()=>candidate.save(input()),'INVALID_SERVICE_INTENTS');
    assert.equal(damaged.map.get(KEY),raw);assert.equal(damaged.calls.some(x=>x[0]==='set'),false);
    assert.deepEqual(candidate.clear().drafts,[]);assert.equal(damaged.map.has(KEY),false);assert.equal(damaged.map.get('unrelated'),'PRESERVE');
  }
});

test('storage access, quota, dropped writes and failed removal never report a successful save',()=>{
  code(()=>createServiceIntentStore(null),'SERVICE_INTENTS_STORAGE_UNAVAILABLE');
  const denied=storage();denied.getItem=()=>{throw new Error('denied');};code(()=>createServiceIntentStore(denied).read(),'SERVICE_INTENTS_STORAGE_UNAVAILABLE');
  const quota=storage();quota.setItem=()=>{throw new Error('quota');};code(()=>createServiceIntentStore(quota).save(input()),'SERVICE_INTENTS_STORAGE_UNAVAILABLE');
  const dropped=storage();dropped.setItem=()=>{};code(()=>createServiceIntentStore(dropped).save(input()),'SERVICE_INTENTS_NOT_SAVED');
  const stuck=storage([[KEY,'bad']]);stuck.removeItem=()=>{};code(()=>createServiceIntentStore(stuck).clear(),'SERVICE_INTENTS_NOT_SAVED');
});

test('local draft clear/delete cannot enumerate or erase transfer journals, public profile or other storage',()=>{
  const protectedEntries=[['yldx-ton-testnet-transfer-v1','TON_FENCE'],['yldx-transfer-journal','EVM_FENCE'],['yldx-miniapp-public-profile-v1','PROFILE'],['unrelated','PRESERVE']];
  const s=storage(protectedEntries);s.clear=()=>assert.fail('No global clear');const store=createServiceIntentStore(s);
  const item=store.save(input('promo'));store.remove(item.id);store.save(input('stars'));store.clear();
  for(const [key,value] of protectedEntries)assert.equal(s.map.get(key),value);
  assert.deepEqual([...new Set(s.calls.map(item=>item[1]))],[KEY]);
  assert.equal(s.map.has(KEY),false);
});

test('revision exhaustion, malformed ids and unknown options fail without storing a new state',()=>{
  const raw=JSON.stringify({schema:SCHEMA,revision:Number.MAX_SAFE_INTEGER,nextId:1,drafts:[]});
  const s=storage([[KEY,raw]]),store=createServiceIntentStore(s);
  code(()=>store.save(input()),'SERVICE_INTENT_REVISION_EXHAUSTED');assert.equal(s.map.get(KEY),raw);
  for(const id of ['intent-0','intent-01','intent-1/../2','x'.repeat(1000),1])code(()=>store.get(id),'UNKNOWN_SERVICE_DRAFT');
  for(const opts of [{expectedRevision:-1},{expectedRevision:'1'},{providerEnabled:true}])assert.throws(()=>createServiceIntentStore(storage()).save(input(),opts));
  assert.equal(s.calls.filter(item=>item[0]==='set').length,0);
});


test('all service readiness gates and safe human error messages have complete four-locale coverage',()=>{
  const locales=['en','it','es','ru'];
  for(const id of APP_SERVICE_INTENT_IDS){const state=serviceIntentReadiness(id);assert.deepEqual(Object.keys(state.requirements),locales);for(const locale of locales){assert.equal(state.requirements[locale].length,state.missingGates.length);assert.ok(state.requirements[locale].every(value=>typeof value==='string'&&value.length>0));if(locale!=='ru')assert.equal(/[А-Яа-яЁё]/.test(state.requirements[locale].join(' ')),false);}assert.equal(state.status,'API_NOT_CONFIGURED');assert.equal(state.orderCreated,false);}
  for(const locale of locales){assert.deepEqual(Object.keys(APP_SERVICE_INTENT_ERRORS[locale]).sort(),Object.keys(APP_SERVICE_INTENT_ERRORS.en).sort());for(const code of Object.keys(APP_SERVICE_INTENT_ERRORS.en)){const message=serviceIntentErrorMessage(Object.assign(new Error('PRIVATE_NOT_FOR_UI'),{code}),locale);assert.equal(message,APP_SERVICE_INTENT_ERRORS[locale][code]);assert.equal(message.includes('PRIVATE_NOT_FOR_UI'),false);assert.equal(message.includes(code),false);if(locale!=='ru')assert.equal(/[А-Яа-яЁё]/.test(message),false);}}
  assert.equal(serviceIntentErrorMessage('UNKNOWN_CODE','xx'),APP_SERVICE_INTENT_ERRORS.en.SERVICE_INTENTS_UNAVAILABLE);
  assert.equal(serviceIntentErrorMessage('SERVICE_DRAFT_LIMIT'),APP_SERVICE_INTENT_ERRORS.en.SERVICE_DRAFT_LIMIT);
  let accessed=0;assert.equal(serviceIntentErrorMessage({get code(){accessed++;return 'SERVICE_DRAFT_LIMIT';}},'it'),APP_SERVICE_INTENT_ERRORS.it.SERVICE_INTENTS_UNAVAILABLE);assert.equal(accessed,0);
  assert.equal(serviceIntentErrorMessage({code:{toString(){assert.fail('Untrusted diagnostics must not be coerced');}}}),APP_SERVICE_INTENT_ERRORS.en.SERVICE_INTENTS_UNAVAILABLE);
});
