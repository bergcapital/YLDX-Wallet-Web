// SPDX-License-Identifier: Apache-2.0
// Atomic local encrypted storage. Older encrypted revisions are retained.
import {VAULT_DB_NAME as DB,VAULT_DB_VERSION,upgradeVaultDatabase,verifyVaultDatabase} from './vault-database.mjs';
const PROFILE=/^(?:browser-v1|wa_[A-Za-z0-9_-]{32})$/;
export class VaultStoreError extends Error{constructor(code){super(code);this.code=code;}}
const fail=code=>{throw new VaultStoreError(code);};
const profile=v=>{if(typeof v!=='string'||!PROFILE.test(v))fail('VAULT_STORAGE_CONTEXT');return v;};
function capsuleText(v){if(typeof v!=='string'||v.length<2||new TextEncoder().encode(v).length>16384)fail('VAULT_STORAGE_RECORD');return v;}
function randomRevision(){const b=new Uint8Array(16);if(!globalThis.crypto?.getRandomValues)fail('VAULT_STORAGE_UNAVAILABLE');globalThis.crypto.getRandomValues(b);return Array.from(b,v=>v.toString(16).padStart(2,'0')).join('');}
export function createVaultStore(indexedDB){
 let opening=null,closed=false,channel=null;const listeners=new Set();
 function openChannel(){if(channel||closed||typeof globalThis.BroadcastChannel!=='function')return;try{channel=new globalThis.BroadcastChannel('yldx-local-wallet-head-v1');channel.unref?.();channel.onmessage=event=>{const v=event.data;if(v&&typeof v==='object'&&Object.keys(v).sort().join('|')==='profileId|revision'&&PROFILE.test(v.profileId)&&/^[a-f0-9]{32}$/.test(v.revision))for(const listener of listeners)try{listener(Object.freeze({profileId:v.profileId,revision:v.revision}));}catch{}};}catch{channel=null;}}
 function db(){if(closed||!indexedDB?.open)fail('VAULT_STORAGE_UNAVAILABLE');if(opening)return opening;
  opening=new Promise((resolve,reject)=>{let request,failed=false;const timer=setTimeout(()=>{failed=true;reject(new VaultStoreError('VAULT_STORAGE_UNAVAILABLE'));},4000);try{request=indexedDB.open(DB,VAULT_DB_VERSION);}catch{clearTimeout(timer);reject(new VaultStoreError('VAULT_STORAGE_UNAVAILABLE'));return;}
   request.onupgradeneeded=()=>{try{if(closed||failed)throw 0;upgradeVaultDatabase(request.result,request.transaction);}catch{request.transaction.abort();}};
   request.onerror=()=>{clearTimeout(timer);failed=true;reject(new VaultStoreError('VAULT_STORAGE_UNAVAILABLE'));};request.onblocked=()=>{clearTimeout(timer);failed=true;reject(new VaultStoreError('VAULT_STORAGE_UNAVAILABLE'));};
   request.onsuccess=()=>{clearTimeout(timer);const d=request.result;try{verifyVaultDatabase(d);}catch{failed=true;}if(closed||failed){d.close();reject(new VaultStoreError('VAULT_STORAGE_UNAVAILABLE'));return;}d.onversionchange=()=>{d.close();closed=true;for(const listener of listeners)try{listener(Object.freeze({profileId:null,revision:null,versionChanged:true}));}catch{}};openChannel();resolve(d);};
  });return opening;
 }
 async function transaction(owner,{write=false,expected=null,text=null,signal}={}){
  profile(owner);if(text!==null)capsuleText(text);if(signal?.aborted)fail('VAULT_STORAGE_CANCELLED');const d=await db();if(signal?.aborted)fail('VAULT_STORAGE_CANCELLED');
  return new Promise((resolve,reject)=>{let tx,result=null,error=null;
   try{tx=d.transaction(['heads','capsules'],write?'readwrite':'readonly',{durability:'strict'});}catch{reject(new VaultStoreError('VAULT_STORAGE_UNAVAILABLE'));return;}
   const abort=()=>{error=new VaultStoreError('VAULT_STORAGE_CANCELLED');try{tx.abort();}catch{}};signal?.addEventListener('abort',abort,{once:true});
   const done=()=>signal?.removeEventListener('abort',abort);
   const rejectWith=code=>{error=new VaultStoreError(code);try{tx.abort();}catch{}};
   tx.onabort=()=>{done();reject(error??new VaultStoreError('VAULT_STORAGE_UNAVAILABLE'));};tx.onerror=()=>{};tx.oncomplete=()=>{done();if(write&&result)try{channel?.postMessage({profileId:owner,revision:result.revision});}catch{}resolve(result);};
   const heads=tx.objectStore('heads'),capsules=tx.objectStore('capsules'),head=heads.get(owner);
   head.onsuccess=()=>{try{
    const revision=head.result??null;if(revision!==null&&(typeof revision!=='string'||!/^[a-f0-9]{32}$/.test(revision))){rejectWith('VAULT_STORAGE_RECORD');return;}
    if(write){
     if(revision!==expected){rejectWith('VAULT_STORAGE_CONFLICT');return;}
     // Bounded history without silently deleting any old encrypted wallet.
     const count=capsules.count(IDBKeyRange.bound([owner,''],[owner,'\uffff']));count.onsuccess=()=>{try{
      // A missing active head with retained encrypted history is inconsistent,
      // never proof of a first wallet. Preserve history for explicit review.
      if(revision===null&&count.result!==0){rejectWith('VAULT_STORAGE_RECORD');return;}
      if(count.result>=16){rejectWith('VAULT_STORAGE_HISTORY_FULL');return;}const next=randomRevision();
      const add=capsules.add({revision:next,text},[owner,next]);add.onerror=event=>{event.preventDefault();rejectWith('VAULT_STORAGE_CONFLICT');};heads.put(next,owner);result={revision:next,text};
     }catch{rejectWith('VAULT_STORAGE_UNAVAILABLE');}};
    }else if(revision===null){const count=capsules.count(IDBKeyRange.bound([owner,''],[owner,'\uffff']));count.onsuccess=()=>{if(count.result!==0){rejectWith('VAULT_STORAGE_RECORD');return;}result=null;};}
    else{const read=capsules.get([owner,revision]);read.onsuccess=()=>{const v=read.result;if(!v||Object.getPrototypeOf(v)!==Object.prototype||Object.keys(v).sort().join('|')!=='revision|text'||v.revision!==revision){rejectWith('VAULT_STORAGE_RECORD');return;}try{capsuleText(v.text);result={revision,text:v.text};}catch{rejectWith('VAULT_STORAGE_RECORD');}};}
   }catch{rejectWith('VAULT_STORAGE_UNAVAILABLE');}};
  });
 }
 return Object.freeze({load:(owner,{signal}={})=>transaction(owner,{signal}),create:(owner,text,options={})=>transaction(owner,{...options,write:true,expected:null,text}),replace:(owner,expected,text,options={})=>{if(typeof expected!=='string'||!/^[a-f0-9]{32}$/.test(expected))fail('VAULT_STORAGE_CONTEXT');return transaction(owner,{...options,write:true,expected,text});},subscribe(listener){if(typeof listener!=='function')fail('VAULT_STORAGE_CONTEXT');listeners.add(listener);return ()=>listeners.delete(listener);},async close(){closed=true;channel?.close();channel=null;listeners.clear();try{(await opening)?.close();}catch{}}});
}
