// SPDX-License-Identifier: Apache-2.0
// Actual core + actual controller + in-memory IDB engine. PUBLIC fixtures only.
// NEVER FUND these BIP39 fixtures; no generation, customer secrets, RPC or signing.
import test from 'node:test';
import assert from 'node:assert/strict';
import {webcrypto} from 'node:crypto';
import {IDBFactory,IDBKeyRange} from './support/fake-indexeddb.mjs';
import * as crypto from '../web/vault-crypto.mjs';
import {createVaultController} from '../web/vault-controller.mjs';
import {createVaultStore} from '../web/vault-store.mjs';
import {VAULT_DB_VERSION} from '../web/vault-database.mjs';
Object.defineProperty(globalThis,'isSecureContext',{value:true,configurable:true});
Object.defineProperty(globalThis,'crypto',{value:webcrypto,configurable:true});
Object.defineProperty(globalThis,'IDBKeyRange',{value:IDBKeyRange,configurable:true});
const DB='yldx-local-wallet-v1',A='wa_'+'A'.repeat(32),B='wa_'+'B'.repeat(32);
const phrase='abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon about';
const alternate='test test test test test test test test test test test junk';
const address='0x9858EfFD232B4033E47d90003D41EC34EcaEda94',otherAddress='0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266';
const password='public fixture password, NEVER FUND',nextPassword='second public fixture password, NEVER FUND';
const context=profileId=>({profileId,network:'ethereum',chainId:1});
const flags=Object.freeze({addressConfirmed:true,backupConfirmed:true,replacementConfirmed:true});
const req=r=>new Promise((resolve,reject)=>{r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);});
async function allRecords(factory,name='capsules'){const db=await req(factory.open(DB,VAULT_DB_VERSION));try{return await req(db.transaction(name).objectStore(name).getAll());}finally{db.close();}}
function fixture(t,profileId='browser-v1',factory=new IDBFactory()){
 const store=createVaultStore(factory),states=[],controller=createVaultController({crypto,store,profileId,onChange:s=>states.push(s)});
 t.after(async()=>{controller.dispose();await store.close();});return {factory,store,states,controller,profileId};
}
function answers(controller){const words=controller.backupWords();assert.ok(words);return controller.snapshot().challenge.map(index=>words[index]);}
async function importAndSave(f,{mnemonic=phrase,secret=password,recovery=false}={}){
 assert.equal(await f.controller.prepare({password:secret,mnemonic,recovery}),true);
 assert.equal(await f.controller.confirmBackup(answers(f.controller),flags),true);
}
function noSecretState(states){const text=JSON.stringify(states);assert.equal(text.includes(phrase),false);assert.equal(text.includes(alternate),false);assert.equal(text.includes(password),false);assert.equal(text.includes(nextPassword),false);}

test('actual imported phrase persists only after backup, reload is locked, actual frozen-result unlock works',async t=>{
 const f=fixture(t);await f.controller.hydrate();assert.equal(f.controller.snapshot().phase,'empty');
 assert.equal(await f.controller.prepare({password,mnemonic:phrase}),true);assert.equal(f.controller.snapshot().phase,'backup');assert.equal(f.controller.snapshot().imported,true);
 assert.equal(new Set(f.controller.snapshot().challenge).size,3);assert.equal(await f.store.load(f.profileId),null);assert.deepEqual(await allRecords(f.factory),[]);
 const correct=answers(f.controller);
 assert.equal(await f.controller.confirmBackup(['wrong','wrong','wrong'],flags),false);assert.equal(await f.store.load(f.profileId),null);
 assert.equal(await f.controller.confirmBackup(correct,{addressConfirmed:true}),false);assert.equal(await f.store.load(f.profileId),null);
 assert.equal(await f.controller.confirmBackup(correct,flags),true);assert.equal(f.controller.snapshot().phase,'ready');assert.equal(f.controller.snapshot().address,address);assert.equal(f.controller.backupWords(),null);
 const record=await f.store.load(f.profileId);assert.ok(record);assert.equal(record.text.includes(phrase),false);assert.equal(record.text.includes(password),false);assert.equal((await allRecords(f.factory)).length,1);
 const fresh=fixture(t,f.profileId,f.factory);await fresh.controller.hydrate();assert.equal(fresh.controller.snapshot().phase,'locked');assert.equal(fresh.controller.snapshot().address,null);
 const actualOpened=await crypto.openVault(JSON.parse(record.text),password,context(f.profileId));assert.ok(Object.isFrozen(actualOpened));
 assert.equal(await fresh.controller.unlock('wrong public fixture password'),false);assert.equal(fresh.controller.snapshot().address,null);
 assert.equal(await fresh.controller.unlock(password),true);assert.equal(fresh.controller.snapshot().address,address);
 fresh.controller.lock();assert.equal(fresh.controller.snapshot().phase,'locked');assert.equal(fresh.controller.snapshot().address,null);noSecretState([...f.states,...fresh.states]);
});

test('recovery restores the same address with a new password and preserves the old encrypted capsule',async t=>{
 const f=fixture(t,A);await f.controller.hydrate();await importAndSave(f);const old=await f.store.load(A);f.controller.lock();
 assert.equal(await f.controller.prepare({mnemonic:phrase,password:nextPassword,recovery:true}),true);assert.equal((await allRecords(f.factory)).length,1);
 assert.equal(await f.controller.confirmBackup(answers(f.controller),{addressConfirmed:true,backupConfirmed:true}),false);assert.deepEqual(await f.store.load(A),old);
 assert.equal(await f.controller.confirmBackup(answers(f.controller),flags),true);assert.equal(f.controller.snapshot().address,address);
 const current=await f.store.load(A);assert.notEqual(current.revision,old.revision);const history=await allRecords(f.factory);assert.equal(history.length,2);assert.ok(history.some(v=>v.text===old.text));
 assert.equal((await crypto.openVault(JSON.parse(old.text),password,context(A))).address,address);
 assert.equal((await crypto.openVault(JSON.parse(current.text),nextPassword,context(A))).address,address);
 await assert.rejects(crypto.openVault(JSON.parse(current.text),password,context(A)),e=>e.code==='VAULT_UNLOCK_FAILED');
 const fresh=fixture(t,A,f.factory);await fresh.controller.hydrate();assert.equal(await fresh.controller.unlock(nextPassword),true);assert.equal(fresh.controller.snapshot().address,address);noSecretState([...f.states,...fresh.states]);
});

test('two actual controllers creating concurrently have one durable winner and no false-ready loser',async t=>{
 const a=fixture(t,A),b=fixture(t,A,a.factory);await Promise.all([a.controller.hydrate(),b.controller.hydrate()]);
 await Promise.all([a.controller.prepare({mnemonic:phrase,password}),b.controller.prepare({mnemonic:alternate,password:nextPassword})]);
 const result=await Promise.all([a.controller.confirmBackup(answers(a.controller),flags),b.controller.confirmBackup(answers(b.controller),flags)]);
 assert.equal(result.filter(Boolean).length,1);assert.equal((await allRecords(a.factory)).length,1);
 const winner=result[0]?a:b,loser=result[0]?b:a,winnerPassword=result[0]?password:nextPassword;
 assert.equal(winner.controller.snapshot().phase,'ready');assert.notEqual(loser.controller.snapshot().phase,'ready');assert.equal(loser.controller.snapshot().address,null);
 const persisted=await a.store.load(A);const opened=await crypto.openVault(JSON.parse(persisted.text),winnerPassword,context(A));assert.equal(winner.controller.snapshot().address,opened.address);noSecretState([...a.states,...b.states]);
});

test('profile A/B retain distinct capsules and a foreign-context header cannot become a trusted receive address',async t=>{
 const a=fixture(t,A),b=fixture(t,B,a.factory);await Promise.all([a.controller.hydrate(),b.controller.hydrate()]);await importAndSave(a);assert.equal(await b.store.load(B),null);
 await importAndSave(b,{mnemonic:alternate,secret:nextPassword});assert.equal(a.controller.snapshot().address,address);assert.equal(b.controller.snapshot().address,otherAddress);
 const ar=await a.store.load(A),br=await b.store.load(B);assert.notEqual(ar.revision,br.revision);assert.equal((await allRecords(a.factory)).length,2);
 await b.store.replace(B,br.revision,ar.text);await b.controller.hydrate();assert.equal(b.controller.snapshot().phase,'unavailable');assert.equal(b.controller.snapshot().address,null);
 await assert.rejects(b.controller.prepare({password:nextPassword,mnemonic:alternate}),/VAULT_STATE/);
 assert.deepEqual(await a.store.load(A),ar);assert.equal((await allRecords(a.factory)).length,3);noSecretState([...a.states,...b.states]);
});

test('corrupt authenticated payload fails unlock without address disclosure or deleting the prior encrypted revision',async t=>{
 const f=fixture(t);await f.controller.hydrate();await importAndSave(f);const old=await f.store.load(f.profileId),capsule=JSON.parse(old.text);
 capsule.ciphertext=(capsule.ciphertext[0]==='0'?'1':'0')+capsule.ciphertext.slice(1);await f.store.replace(f.profileId,old.revision,JSON.stringify(capsule));
 await f.controller.hydrate();assert.equal(f.controller.snapshot().phase,'locked');assert.equal(f.controller.snapshot().address,null);
 assert.equal(await f.controller.unlock(password),false);assert.equal(f.controller.snapshot().error,'VAULT_UNLOCK_FAILED');assert.equal(f.controller.snapshot().address,null);
 const history=await allRecords(f.factory);assert.equal(history.length,2);assert.ok(history.some(v=>v.text===old.text));noSecretState(f.states);
});

test('lock during actual WebCrypto encryption prevents pending backup from writing or becoming ready',async t=>{
 const f=fixture(t);await f.controller.hydrate();await f.controller.prepare({password,mnemonic:phrase});
 const pending=f.controller.confirmBackup(answers(f.controller),flags);f.controller.lock();assert.equal(await pending,false);
 await new Promise(resolve=>setImmediate(resolve));assert.equal(await f.store.load(f.profileId),null);assert.equal((await allRecords(f.factory)).length,0);assert.notEqual(f.controller.snapshot().phase,'ready');assert.equal(f.controller.snapshot().address,null);assert.equal(f.controller.backupWords(),null);noSecretState(f.states);
});

test('actual store revision RNG failure after encryption never reports a saved wallet or partial head',async t=>{
 const f=fixture(t);await f.controller.hydrate();await f.controller.prepare({password,mnemonic:phrase});let revisionAttempts=0;
 const db=await req(f.factory.open(DB,VAULT_DB_VERSION)),proto=Object.getPrototypeOf(db.transaction('capsules').objectStore('capsules')),original=proto.count;
 // Let the real mnemonic derivation, salt/IV and KDF/encryption complete first.
 // Inject the outage only when the actual database count request succeeds,
 // immediately before revision generation in this real write transaction.
 proto.count=function(...args){const result=original.apply(this,args);if(this.name==='capsules')result.addEventListener('success',()=>{
  Object.defineProperty(globalThis,'crypto',{value:{getRandomValues(){revisionAttempts++;throw Error('synthetic revision outage');}},configurable:true});
 },{once:true});return result;};
 try{assert.equal(await f.controller.confirmBackup(answers(f.controller),flags),false);}
 finally{proto.count=original;Object.defineProperty(globalThis,'crypto',{value:webcrypto,configurable:true});db.close();}
 assert.equal(revisionAttempts,1);assert.equal(await f.store.load(f.profileId),null);assert.deepEqual(await allRecords(f.factory),[]);assert.deepEqual(await allRecords(f.factory,'heads'),[]);assert.equal(f.controller.snapshot().phase,'unavailable');assert.equal(f.controller.snapshot().address,null);assert.equal(f.controller.snapshot().error,'VAULT_STORAGE_UNAVAILABLE');noSecretState(f.states);
});
