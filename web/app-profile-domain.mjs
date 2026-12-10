// SPDX-License-Identifier: Apache-2.0
// Local preferences and PUBLIC watch-only addresses. No keys, identity, network,
// signing, transfer-journal access or promise of cross-tab atomicity.
import {address as evmAddress} from './domain.mjs';
import {parseTonAccount} from './ton-domain.mjs';

export const APP_PROFILE_STORAGE_KEY='yldx-miniapp-public-profile-v1';
export const APP_PROFILE_SCHEMA='yldx.local-public-profile.v1';
export const APP_PROFILE_ADDRESS_LIMIT=32;
export const APP_PROFILE_NETWORKS=Object.freeze(['ton-testnet','ethereum','base','sepolia']);
export const APP_PROFILE_LOCALES=Object.freeze(['en','it','es','ru']);
export const DEFAULT_APP_PREFERENCES=Object.freeze({locale:'en',theme:'dark',displayCurrency:'USD',reducedMotion:'system',alias:''});
const MAX_STORED_CHARS=16384;
const PREFERENCES=Object.keys(DEFAULT_APP_PREFERENCES);
const choices={locale:APP_PROFILE_LOCALES,theme:['dark','light','system'],displayCurrency:['USD','EUR','RUB','TON'],reducedMotion:['system','reduce']};
const fail=code=>{throw Object.assign(new Error(code),{code});};
function plain(value,required,optional=[]){
  if(!value||typeof value!=='object'||Array.isArray(value)||![Object.prototype,null].includes(Object.getPrototypeOf(value)))fail('INVALID_PUBLIC_PROFILE');
  const allowed=new Set([...required,...optional]);
  for(const key of Reflect.ownKeys(value)){
    const item=Object.getOwnPropertyDescriptor(value,key);
    if(typeof key!=='string'||!allowed.has(key)||!item||!('value'in item)||!item.enumerable)fail('INVALID_PUBLIC_PROFILE');
  }
  for(const key of required)if(!Object.hasOwn(value,key))fail('INVALID_PUBLIC_PROFILE');
}
function text(value,limit,code){
  if(typeof value!=='string'||value.length>limit||/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u202a-\u202e\u2060-\u206f\ufeff]/u.test(value)||value!==value.trim())fail(code);
  return value;
}
function preferences(value){
  plain(value,PREFERENCES);
  for(const key of Object.keys(choices))if(!choices[key].includes(value[key]))fail('INVALID_PREFERENCE');
  text(value.alias,32,'INVALID_ALIAS');
  return Object.freeze({...value});
}
function canonicalAddress(value){
  plain(value,['network','address'],['label']);
  if(!APP_PROFILE_NETWORKS.includes(value.network))fail('UNSUPPORTED_ADDRESS_NETWORK');
  const label=text(value.label??'',48,'INVALID_ADDRESS_LABEL');
  if(typeof value.address!=='string'||value.address.length>66)fail('INVALID_WATCH_ADDRESS');
  let canonical,displayAddress;
  try{
    if(value.network==='ton-testnet'){
      const account=parseTonAccount({chain:'-3',address:value.address});
      canonical=account.address;displayAddress=account.friendly;
    }else{
      canonical=evmAddress(value.address);displayAddress=canonical;
    }
  }catch{fail('INVALID_WATCH_ADDRESS');}
  return Object.freeze({id:value.network+':'+canonical,network:value.network,address:canonical,displayAddress,label});
}
function validated(value){
  plain(value,['schema','preferences','addresses']);
  if(value.schema!==APP_PROFILE_SCHEMA||!Array.isArray(value.addresses)||value.addresses.length>APP_PROFILE_ADDRESS_LIMIT)fail('INVALID_PUBLIC_PROFILE');
  const seen=new Set(),addresses=[];
  for(const item of value.addresses){
    plain(item,['id','network','address','displayAddress','label']);
    const clean=canonicalAddress({network:item.network,address:item.address,label:item.label});
    if(item.id!==clean.id||item.displayAddress!==clean.displayAddress||seen.has(clean.id))fail('INVALID_PUBLIC_PROFILE');
    seen.add(clean.id);addresses.push(clean);
  }
  return Object.freeze({schema:APP_PROFILE_SCHEMA,preferences:preferences(value.preferences),addresses:Object.freeze(addresses)});
}
const empty=()=>validated({schema:APP_PROFILE_SCHEMA,preferences:{...DEFAULT_APP_PREFERENCES},addresses:[]});

/**
 * The caller supplies only this browser's storage capability. Every mutation
 * rereads and verifies a single owned key; transfer journals are never enumerated
 * or changed. Concurrent tabs may overwrite local settings; this is not a ledger.
 * Corrupt/unavailable storage fails closed and is never silently replaced.
 */
export function createAppProfileStore(storage){
  if(!storage||typeof storage.getItem!=='function'||typeof storage.setItem!=='function'||typeof storage.removeItem!=='function')fail('PROFILE_STORAGE_UNAVAILABLE');
  const load=()=>{
    let raw;try{raw=storage.getItem(APP_PROFILE_STORAGE_KEY);}catch{fail('PROFILE_STORAGE_UNAVAILABLE');}
    if(raw===null)return {raw,state:empty()};
    if(typeof raw!=='string'||raw.length>MAX_STORED_CHARS)fail('INVALID_PUBLIC_PROFILE');
    let parsed;try{parsed=JSON.parse(raw);}catch{fail('INVALID_PUBLIC_PROFILE');}
    return {raw,state:validated(parsed)};
  };
  const save=(previous,state)=>{
    const clean=validated(state),serialized=JSON.stringify(clean);
    if(serialized.length>MAX_STORED_CHARS)fail('PUBLIC_PROFILE_TOO_LARGE');
    let actual;try{actual=storage.getItem(APP_PROFILE_STORAGE_KEY);}catch{fail('PROFILE_STORAGE_UNAVAILABLE');}
    if(actual!==previous)fail('PROFILE_CHANGED_RETRY');
    try{storage.setItem(APP_PROFILE_STORAGE_KEY,serialized);}catch{fail('PROFILE_STORAGE_UNAVAILABLE');}
    try{if(storage.getItem(APP_PROFILE_STORAGE_KEY)!==serialized)fail('PROFILE_STORAGE_NOT_SAVED');}catch(error){if(error.code==='PROFILE_STORAGE_NOT_SAVED')throw error;fail('PROFILE_STORAGE_UNAVAILABLE');}
    return clean;
  };
  return Object.freeze({
    read:()=>load().state,
    readPreferences:()=>load().state.preferences,
    patchPreferences(patch){
      plain(patch,[],PREFERENCES);
      const {raw,state}=load();
      return save(raw,{...state,preferences:preferences({...state.preferences,...patch})}).preferences;
    },
    listAddresses:()=>load().state.addresses,
    addAddress(input){
      const item=canonicalAddress(input),{raw,state}=load();
      if(state.addresses.some(saved=>saved.id===item.id))fail('DUPLICATE_WATCH_ADDRESS');
      if(state.addresses.length>=APP_PROFILE_ADDRESS_LIMIT)fail('ADDRESS_BOOK_FULL');
      save(raw,{...state,addresses:[...state.addresses,item]});return item;
    },
    removeAddress(id){
      if(typeof id!=='string'||id.length>90)fail('UNKNOWN_WATCH_ADDRESS');
      const {raw,state}=load();
      if(!state.addresses.some(item=>item.id===id))fail('UNKNOWN_WATCH_ADDRESS');
      return save(raw,{...state,addresses:state.addresses.filter(item=>item.id!==id)}).addresses;
    },
    exportData:()=>JSON.stringify(load().state,null,2),
    clear(){
      // Explicit reset may recover our malformed key, but never a transfer journal.
      try{storage.removeItem(APP_PROFILE_STORAGE_KEY);if(storage.getItem(APP_PROFILE_STORAGE_KEY)!==null)fail('PROFILE_STORAGE_NOT_SAVED');}catch(error){if(error.code==='PROFILE_STORAGE_NOT_SAVED')throw error;fail('PROFILE_STORAGE_UNAVAILABLE');}
      return empty();
    },
  });
}
