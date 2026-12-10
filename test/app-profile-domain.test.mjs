// SPDX-License-Identifier: Apache-2.0
// Synthetic public addresses only. No signing, secrets or network requests.
import test from 'node:test';
import assert from 'node:assert/strict';
import {APP_PROFILE_STORAGE_KEY as KEY,APP_PROFILE_SCHEMA,APP_PROFILE_ADDRESS_LIMIT,APP_PROFILE_LOCALES,DEFAULT_APP_PREFERENCES,createAppProfileStore} from '../web/app-profile-domain.mjs';
const EVM='0x'+'1'.repeat(40),RAW='0:'+'2'.repeat(64);
const TON='0QDKbjIcfM6ezt8KjKJJLshZJJSqX7XOA4ff-W72r5gqPleK'; // Published TEP-2 vector. Never fund.
function storage(values=[]){const map=new Map(values),calls=[];return {map,calls,getItem(key){calls.push(['get',key]);return map.get(key)??null;},setItem(key,value){calls.push(['set',key]);map.set(key,value);},removeItem(key){calls.push(['remove',key]);map.delete(key);}};}
const code=(action,wanted)=>assert.throws(action,error=>error.code===wanted);

test('new local profile is immutable and does not create identity, wallet or network data',()=>{
  const s=storage(),store=createAppProfileStore(s),state=store.read();
  assert.deepEqual(state,{schema:APP_PROFILE_SCHEMA,preferences:DEFAULT_APP_PREFERENCES,addresses:[]});
  assert.deepEqual(store.readPreferences(),DEFAULT_APP_PREFERENCES);assert.equal(s.map.size,0);
  assert.equal(state.preferences.locale,'en');
  assert.ok(Object.isFrozen(state)&&Object.isFrozen(state.preferences)&&Object.isFrozen(state.addresses));
  assert.throws(()=>state.preferences.theme='light');
});

test('all four exact locales persist while legacy Russian profiles remain unchanged on read',()=>{
  assert.deepEqual(APP_PROFILE_LOCALES,['en','it','es','ru']);assert.ok(Object.isFrozen(APP_PROFILE_LOCALES));
  const s=storage(),store=createAppProfileStore(s);store.addAddress({network:'base',address:EVM,label:'Public only'});
  for(const locale of APP_PROFILE_LOCALES){store.patchPreferences({locale});assert.equal(createAppProfileStore(s).readPreferences().locale,locale);assert.equal(JSON.parse(store.exportData()).preferences.locale,locale);}
  const legacy=s.map.get(KEY),legacyState=JSON.parse(legacy);assert.equal(legacyState.preferences.locale,'ru');s.calls.length=0;
  const restored=createAppProfileStore(s).read();assert.equal(restored.preferences.locale,'ru');assert.equal(restored.addresses[0].address,EVM);assert.equal(s.map.get(KEY),legacy);assert.equal(s.calls.some(([op])=>op==='set'||op==='remove'),false);
  for(const locale of ['de','fr','en-US','IT','','EN',null]){const raw=JSON.stringify({...legacyState,preferences:{...legacyState.preferences,locale}});s.map.set(KEY,raw);code(()=>createAppProfileStore(s).readPreferences(),'INVALID_PREFERENCE');assert.equal(s.map.get(KEY),raw);assert.throws(()=>createAppProfileStore(s).patchPreferences({theme:'light'}));assert.equal(s.map.get(KEY),raw);}
});

test('preferences update only validated exact fields and survive a new store instance',()=>{
  const s=storage(),store=createAppProfileStore(s);
  const updated=store.patchPreferences({locale:'en',theme:'system',displayCurrency:'TON',reducedMotion:'reduce',alias:'Мой YLDX'});
  assert.deepEqual(updated,{locale:'en',theme:'system',displayCurrency:'TON',reducedMotion:'reduce',alias:'Мой YLDX'});
  assert.deepEqual(createAppProfileStore(s).readPreferences(),updated);
  assert.deepEqual(store.patchPreferences({theme:'light'}),{...updated,theme:'light'});
  assert.equal(s.map.size,1);assert.deepEqual([...new Set(s.calls.map(item=>item[1]))],[KEY]);
});

test('preferences reject invented account/security switches, values, controls and getters without touching them',()=>{
  const s=storage(),store=createAppProfileStore(s);let touched=0;
  for(const patch of [{locale:'de'},{theme:'green'},{displayCurrency:'BTC'},{reducedMotion:'off'},{alias:'x'.repeat(33)},{alias:' А'},{alias:'A\u202eB'},{twoFactor:true},{seed:'not-supported'},Object.create({theme:'light'}),{get alias(){touched++;return 'X';}}])assert.throws(()=>store.patchPreferences(patch));
  assert.equal(touched,0);assert.equal(s.map.size,0);
});

test('watch-only public addresses are chain-bound, exact and normalized without an ownership claim',()=>{
  const s=storage(),store=createAppProfileStore(s);
  const ton=store.addAddress({network:'ton-testnet',address:TON,label:'Тестовый адрес'});
  assert.equal(ton.address,'0:ca6e321c7cce9ecedf0a8ca2492ec8592494aa5fb5ce0387dff96ef6af982a3e');assert.equal(ton.displayAddress,TON);
  assert.deepEqual(Object.keys(ton),['id','network','address','displayAddress','label']);
  for(const network of ['ethereum','base','sepolia']){const item=store.addAddress({network,address:EVM});assert.equal(item.id,network+':'+EVM);assert.equal(item.label,'');}
  assert.equal(store.listAddresses().length,4);assert.ok(Object.isFrozen(store.listAddresses()[0]));
  assert.deepEqual(createAppProfileStore(s).listAddresses(),store.listAddresses());
});

test('equivalent TON raw/friendly and same EVM address on one network cannot duplicate',()=>{
  const store=createAppProfileStore(storage()),ton=store.addAddress({network:'ton-testnet',address:TON});
  code(()=>store.addAddress({network:'ton-testnet',address:ton.address}),'DUPLICATE_WATCH_ADDRESS');
  store.addAddress({network:'ethereum',address:EVM});code(()=>store.addAddress({network:'ethereum',address:EVM,label:'different'}),'DUPLICATE_WATCH_ADDRESS');
  assert.equal(store.addAddress({network:'base',address:EVM}).network,'base');
});

test('strict public input rejects wrong network, mainnet TON flag, zero, keys, ENS and mismatched case',()=>{
  const s=storage(),store=createAppProfileStore(s);
  for(const input of [
    {network:'ton-mainnet',address:TON},{network:'-3',address:TON},{network:'ton-testnet',address:'UQDKbjIcfM6ezt8KjKJJLshZJJSqX7XOA4ff-W72r5gqPuwA'},
    {network:'ton-testnet',address:'0:'+'0'.repeat(64)},{network:'ethereum',address:'0x'+'0'.repeat(40)},
    {network:'ethereum',address:'0x'+'A'.repeat(40)},{network:'ethereum',address:'alice.eth'},
    {network:'ethereum',address:'a'.repeat(64)},{network:'ethereum',address:'example recovery words are never accepted as an address'},
    {network:'ethereum',address:EVM,privateKey:'unsupported'},{network:'base',address:EVM,label:'A\nB'},
    {network:'base',address:EVM,label:'x'.repeat(49)},{network:'base',address:EVM,label:' x'},
  ])assert.throws(()=>store.addAddress(input));
  assert.equal(s.map.size,0);
});

test('address limit is fixed and removing one entry enables an explicit replacement',()=>{
  const store=createAppProfileStore(storage());
  for(let i=1;i<=APP_PROFILE_ADDRESS_LIMIT;i++)store.addAddress({network:'base',address:'0x'+i.toString(16).padStart(40,'0')});
  code(()=>store.addAddress({network:'base',address:'0x'+'f'.repeat(40)}),'ADDRESS_BOOK_FULL');
  const first=store.listAddresses()[0];assert.equal(store.removeAddress(first.id).length,31);
  store.addAddress({network:'base',address:'0x'+'f'.repeat(40)});assert.equal(store.listAddresses().length,32);
  code(()=>store.removeAddress(first.id),'UNKNOWN_WATCH_ADDRESS');
});

test('exports contain only own exact public data; clearing does not enumerate or erase transfer journals',()=>{
  const protectedEntries=[['yldx-ton-testnet-transfer-v1','TON_FENCE'],['yldx-transfer-journal','EVM_FENCE'],['unrelated','OTHER']];
  const s=storage(protectedEntries);s.clear=()=>assert.fail('Global storage.clear must never be called.');
  const store=createAppProfileStore(s);store.patchPreferences({alias:'Local only'});store.addAddress({network:'ton-testnet',address:RAW});
  const exported=store.exportData();assert.deepEqual(JSON.parse(exported),store.read());
  assert.equal(exported.includes('FENCE'),false);assert.equal(exported.includes('OTHER'),false);
  assert.deepEqual(store.clear().preferences,DEFAULT_APP_PREFERENCES);
  for(const [key,value] of protectedEntries)assert.equal(s.map.get(key),value);
  assert.deepEqual([...new Set(s.calls.map(item=>item[1]))],[KEY]);
});

test('malformed public profile fails closed and cannot be overwritten by ordinary edits',()=>{
  const valid=createAppProfileStore(storage()).read();
  for(const raw of ['{broken',JSON.stringify({...valid,privateKey:'forbidden'}),JSON.stringify({...valid,preferences:{...valid.preferences,twoFactor:true}}),JSON.stringify({...valid,addresses:[{id:'wrong',network:'ethereum',address:EVM,displayAddress:EVM,label:''}]}),'x'.repeat(16385)]){
    const s=storage([[KEY,raw]]),store=createAppProfileStore(s);
    assert.throws(()=>store.read());assert.throws(()=>store.patchPreferences({theme:'light'}));assert.throws(()=>store.addAddress({network:'base',address:EVM}));
    assert.equal(s.map.get(KEY),raw);assert.equal(s.calls.filter(item=>item[0]==='set').length,0);
    assert.deepEqual(store.clear().addresses,[]);assert.equal(s.map.has(KEY),false);
  }
});

test('storage errors and dropped writes never report a successful save',()=>{
  code(()=>createAppProfileStore(null),'PROFILE_STORAGE_UNAVAILABLE');
  const s=storage(),store=createAppProfileStore(s);
  s.getItem=()=>{throw new Error('blocked');};code(()=>store.read(),'PROFILE_STORAGE_UNAVAILABLE');
  const quota=storage();quota.setItem=()=>{throw new Error('quota');};code(()=>createAppProfileStore(quota).patchPreferences({theme:'light'}),'PROFILE_STORAGE_UNAVAILABLE');
  const dropped=storage();dropped.setItem=()=>{};code(()=>createAppProfileStore(dropped).addAddress({network:'base',address:EVM}),'PROFILE_STORAGE_NOT_SAVED');
  const removal=storage([[KEY,'bad']]);removal.removeItem=()=>{};code(()=>createAppProfileStore(removal).clear(),'PROFILE_STORAGE_NOT_SAVED');
});

test('concurrent settings edit is detected between read and write instead of silently overwriting known change',()=>{
  const base=storage(),state=createAppProfileStore(base).read();let reads=0;
  const storageRace={getItem(){reads++;return reads===1?null:JSON.stringify({...state,preferences:{...state.preferences,alias:'Other tab'}});},setItem(){assert.fail('Known newer state must not be overwritten.');},removeItem(){}};
  code(()=>createAppProfileStore(storageRace).patchPreferences({theme:'light'}),'PROFILE_CHANGED_RETRY');
});

test('stored duplicates or an altered display address cannot be represented as valid public data',()=>{
  const s=storage(),store=createAppProfileStore(s);store.addAddress({network:'ethereum',address:EVM});
  const state=store.read();
  for(const addresses of [[state.addresses[0],state.addresses[0]],[{...state.addresses[0],displayAddress:'0x'+'2'.repeat(40)}]]){
    s.map.set(KEY,JSON.stringify({...state,addresses}));code(()=>store.read(),'INVALID_PUBLIC_PROFILE');
  }
});
