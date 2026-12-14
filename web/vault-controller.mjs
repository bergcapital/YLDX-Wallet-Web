// SPDX-License-Identifier: Apache-2.0
// Secret state is closure-only and never included in snapshots or errors.
const PROFILE=/^(?:browser-v1|wa_[A-Za-z0-9_-]{32})$/;
export function createVaultController({crypto,store,profileId,onChange=()=>{}}={}){
 if(!PROFILE.test(profileId)||!crypto||!store)throw new Error('VAULT_CONFIGURATION');
 const context=Object.freeze({profileId,network:'ethereum',chainId:1});
 let epoch=0,disposed=false,record=null,pending=null,operation=null,writing=false,storageVerified=false;
 let state=Object.freeze({phase:'checking',address:null,challenge:[],error:null,busy:true,recovery:false});
 const emit=next=>{state=Object.freeze({...next,challenge:Object.freeze([...(next.challenge??[])])});try{onChange(state);}catch{}};
 const snapshot=()=>state;
 const safeError=error=>({INVALID_PASSWORD:'VAULT_PASSWORD_INVALID',INVALID_MNEMONIC:'VAULT_MNEMONIC_INVALID',VAULT_UNAVAILABLE:'VAULT_CRYPTO_UNAVAILABLE'})[error?.code]??(['VAULT_STORAGE_CONFLICT','VAULT_STORAGE_HISTORY_FULL','VAULT_STORAGE_UNAVAILABLE','VAULT_STORAGE_RECORD','VAULT_STORAGE_CANCELLED'].includes(error?.code)?error.code:'VAULT_OPERATION_FAILED');
 function clearPending(){if(pending){pending.words?.fill('');pending.mnemonic='';pending.password='';pending=null;}}
 function active(n){return !disposed&&epoch===n;}
 async function hydrate(){
  if(disposed||writing)return;const n=++epoch;operation?.abort();operation=new AbortController();clearPending();record=null;storageVerified=false;emit({phase:'checking',address:null,error:null,busy:true});
  try{const r=await store.load(profileId,{signal:operation.signal});if(!active(n))return;record=r;if(r)crypto.validateCapsule(JSON.parse(r.text),context);storageVerified=true;emit({phase:r?'locked':'empty',address:null,error:null,busy:false});}
  catch(e){if(active(n))emit({phase:'unavailable',address:null,error:safeError(e),busy:false,recoveryAvailable:record!==null});}
 }
 function requireIdle(){if(disposed||state.busy||writing)throw new Error('VAULT_BUSY');}
 function challenge(length){const values=new Uint32Array(16);globalThis.crypto.getRandomValues(values);const set=new Set();for(const n of values){set.add(n%length);if(set.size===3)break;}for(let n=0;set.size<3;n++)set.add(n);return [...set].sort((a,b)=>a-b);}
 async function prepare({password,mnemonic=null,recovery=false}={}){
  requireIdle();if(!['empty','locked','ready','unavailable'].includes(state.phase)||state.phase==='unavailable'&&(!record||!recovery)||record&&!recovery||!record&&recovery)throw new Error('VAULT_STATE');
  if(typeof password!=='string'||Array.from(password).length<12||Array.from(password).length>256||new TextEncoder().encode(password).length>1024){emit({...state,error:'VAULT_PASSWORD_INVALID'});return false;}
  const n=++epoch;operation?.abort();operation=new AbortController();clearPending();emit({phase:'preparing',address:null,error:null,busy:true});
  try{
   const phrase=mnemonic===null?crypto.createMnemonic():crypto.normalizeMnemonic(mnemonic);const address=await crypto.deriveEthereumAddress(phrase);if(!active(n))return false;
   const words=phrase.split(' ');pending={mnemonic:phrase,words,password,address,recovery,expected:record?.revision??null};
   emit({phase:'backup',address,challenge:challenge(words.length),error:null,busy:false,recovery,imported:mnemonic!==null});return true;
  }catch(e){if(active(n)){clearPending();emit({phase:record?'locked':'empty',address:null,error:safeError(e),busy:false});}return false;}
 }
 function backupWords(){if(disposed||state.phase!=='backup'||!pending)return null;return Object.freeze([...pending.words]);}
 async function confirmBackup(answers,{addressConfirmed=false,backupConfirmed=false,replacementConfirmed=false}={}){
  requireIdle();if(state.phase!=='backup'||!pending)throw new Error('VAULT_STATE');
  if(!Array.isArray(answers)||answers.length!==3||!state.challenge.every((index,at)=>typeof answers[at]==='string'&&answers[at].trim().toLowerCase()===pending.words[index])||!addressConfirmed||!backupConfirmed||pending.recovery&&!replacementConfirmed){emit({...state,error:'VAULT_BACKUP_CONFIRMATION'});return false;}
  const n=++epoch,secret=pending;operation?.abort();operation=new AbortController();emit({...state,phase:'saving',error:null,busy:true});
  try{
   const capsule=await crypto.sealVault({mnemonic:secret.mnemonic,password:secret.password,context});if(!active(n))return false;crypto.validateCapsule(capsule,context);
   writing=true;storageVerified=false;const text=JSON.stringify(capsule),saved=await (secret.expected===null?store.create(profileId,text,{signal:operation.signal}):store.replace(profileId,secret.expected,text,{signal:operation.signal}));
   if(!active(n))return false;if(!saved||saved.text!==text||typeof saved.revision!=='string'||!/^[a-f0-9]{32}$/.test(saved.revision))throw new Error('VAULT_SAVE_UNVERIFIED');
   const current=await store.load(profileId,{signal:operation.signal});if(!active(n))return false;if(!current||current.revision!==saved.revision||current.text!==text)throw new Error('VAULT_SAVE_UNVERIFIED');
   record=saved;storageVerified=true;clearPending();emit({phase:'ready',address:secret.address,error:null,busy:false});return true;
  }catch(e){if(active(n)){clearPending();emit({phase:record?'locked':'unavailable',address:null,error:safeError(e),busy:false});}return false;}
  finally{secret.mnemonic='';secret.password='';secret.words.fill('');writing=false;if(!disposed&&!active(n))void hydrate();}
 }
 async function unlock(password){
  requireIdle();if(!record||state.phase!=='locked')throw new Error('VAULT_STATE');const n=++epoch;emit({...state,phase:'unlocking',busy:true,error:null});
  try{
   const original=record,fresh=await store.load(profileId);if(!active(n))return false;if(!fresh||fresh.revision!==original.revision||fresh.text!==original.text)throw new Error('VAULT_CHANGED');
   let value=await crypto.openVault(JSON.parse(original.text),password,context);const address=value.address;value=null;if(!active(n))return false;
   const current=await store.load(profileId);if(!active(n))return false;if(!current||current.revision!==original.revision||current.text!==original.text)throw new Error('VAULT_CHANGED');
   emit({phase:'ready',address,error:null,busy:false});return true;
  }
  catch(e){if(active(n)){if(e?.message==='VAULT_CHANGED')await hydrate();else emit({phase:'locked',address:null,error:'VAULT_UNLOCK_FAILED',busy:false});}return false;}
 }
 async function verifyCurrent(){if(disposed||state.phase!=='ready'||state.busy||!record)return false;const n=epoch,original=record;try{const current=await store.load(profileId);if(!active(n)||state.phase!=='ready')return false;if(!current||current.revision!==original.revision||current.text!==original.text){await hydrate();return false;}return true;}catch{if(active(n)){storageVerified=false;lock();}return false;}}
 function lock(){if(disposed)return;epoch++;operation?.abort();clearPending();emit({phase:writing?'settling':!storageVerified?'unavailable':record?'locked':'empty',address:null,error:null,busy:writing,recoveryAvailable:record!==null&&!storageVerified});}
 function dispose(){if(disposed)return;lock();disposed=true;epoch++;operation?.abort();clearPending();record=null;state=Object.freeze({phase:'disposed',address:null,challenge:Object.freeze([]),error:null,busy:false});}
 async function receiver(){if(!await verifyCurrent()||!record||state.phase!=='ready'||state.busy)return null;return Object.freeze({version:1,profileId,revision:record.revision,chainId:1,address:state.address});}
 return Object.freeze({snapshot,hydrate,prepare,backupWords,confirmBackup,unlock,verifyCurrent,receiver,lock,dispose});
}
