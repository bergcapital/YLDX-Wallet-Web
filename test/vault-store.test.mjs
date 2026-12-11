// SPDX-License-Identifier: Apache-2.0
// In-memory IndexedDB only. Synthetic encrypted-record strings; NEVER FUND.
import test from 'node:test';
import assert from 'node:assert/strict';
import {webcrypto} from 'node:crypto';
import {IDBFactory,IDBKeyRange} from './support/fake-indexeddb.mjs';
import {createVaultStore} from '../web/vault-store.mjs';
Object.defineProperty(globalThis,'crypto',{value:webcrypto,configurable:true});
Object.defineProperty(globalThis,'IDBKeyRange',{value:IDBKeyRange,configurable:true});
const DB='yldx-local-wallet-v1',A='wa_'+'A'.repeat(32),B='wa_'+'B'.repeat(32);
const text=n=>JSON.stringify({ciphertext:'SYNTHETIC-ENCRYPTED-TEST-RECORD-'+n});
const code=c=>e=>e?.code===c&&e.message===c;
const req=r=>new Promise((resolve,reject)=>{r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);});
async function open(factory,version=1){return req(factory.open(DB,version));}
async function rows(factory,name){const db=await open(factory);try{return await req(db.transaction(name).objectStore(name).getAll());}finally{db.close();}}
async function rawWrite(factory,store,value,key){const db=await open(factory);try{const tx=db.transaction(store,'readwrite');const done=new Promise((resolve,reject)=>{tx.oncomplete=resolve;tx.onabort=()=>reject(tx.error);});tx.objectStore(store).put(value,key);await done;}finally{db.close();}}

test('atomic create across independent store connections has exactly one durable winner',async t=>{
 const factory=new IDBFactory(),a=createVaultStore(factory),b=createVaultStore(factory);t.after(async()=>{await a.close();await b.close();});
 assert.equal(await a.load(A),null);
 const result=await Promise.allSettled([a.create(A,text('a')),b.create(A,text('b'))]);
 assert.equal(result.filter(v=>v.status==='fulfilled').length,1);assert.equal(result.filter(v=>v.status==='rejected'&&v.reason.code==='VAULT_STORAGE_CONFLICT').length,1);
 const winner=result.find(v=>v.status==='fulfilled').value;
 assert.deepEqual(await a.load(A),winner);assert.deepEqual(await b.load(A),winner);assert.equal((await rows(factory,'capsules')).length,1);
});

test('compare-and-swap replacement retains old encrypted revisions and rejects stale writers',async t=>{
 const factory=new IDBFactory(),a=createVaultStore(factory),b=createVaultStore(factory);t.after(async()=>{await a.close();await b.close();});
 const original=await a.create(A,text('original'));
 const replacements=await Promise.allSettled([a.replace(A,original.revision,text('new-a')),b.replace(A,original.revision,text('new-b'))]);
 assert.equal(replacements.filter(v=>v.status==='fulfilled').length,1);assert.equal(replacements.filter(v=>v.status==='rejected'&&v.reason.code==='VAULT_STORAGE_CONFLICT').length,1);
 const winner=replacements.find(v=>v.status==='fulfilled').value;
 assert.deepEqual(await b.load(A),winner);
 assert.deepEqual((await rows(factory,'capsules')).map(v=>v.text).sort(),[original.text,winner.text].sort());
 await assert.rejects(a.replace(A,original.revision,text('stale')),code('VAULT_STORAGE_CONFLICT'));
 assert.equal((await rows(factory,'capsules')).length,2);
});

test('history cap fails closed without deleting the first capsule or moving current head',async t=>{
 const factory=new IDBFactory(),store=createVaultStore(factory);t.after(()=>store.close());
 const first=await store.create(A,text(0));let head=first;
 for(let n=1;n<16;n++)head=await store.replace(A,head.revision,text(n));
 await assert.rejects(store.replace(A,head.revision,text(16)),code('VAULT_STORAGE_HISTORY_FULL'));
 assert.deepEqual(await store.load(A),head);const history=await rows(factory,'capsules');assert.equal(history.length,16);assert.ok(history.some(v=>v.revision===first.revision&&v.text===first.text));
});

test('profile namespaces are independent and an already-aborted write leaves both unchanged',async t=>{
 const factory=new IDBFactory(),store=createVaultStore(factory);t.after(()=>store.close());
 const a=await store.create(A,text('owner-a')),b=await store.create(B,text('owner-b'));
 assert.deepEqual(await store.load(A),a);assert.deepEqual(await store.load(B),b);assert.equal(await store.load('browser-v1'),null);
 const abort=new AbortController();abort.abort();await assert.rejects(store.create('browser-v1',text('cancel'),{signal:abort.signal}),code('VAULT_STORAGE_CANCELLED'));
 assert.equal(await store.load('browser-v1'),null);assert.equal((await rows(factory,'capsules')).length,2);
});

test('abort after the capsule add succeeds rolls back both new capsule and head',async t=>{
 const factory=new IDBFactory(),store=createVaultStore(factory);t.after(()=>store.close());await store.load(A);
 const db=await open(factory),proto=Object.getPrototypeOf(db.transaction('capsules').objectStore('capsules')),original=proto.add;
 const abort=new AbortController();let sawSuccessfulAdd=false;
 proto.add=function(...args){const result=original.apply(this,args);if(this.name==='capsules')result.addEventListener('success',()=>{sawSuccessfulAdd=true;abort.abort();},{once:true});return result;};
 try{await assert.rejects(store.create(A,text('abort-after-add'),{signal:abort.signal}),code('VAULT_STORAGE_CANCELLED'));}
 finally{proto.add=original;db.close();}
 assert.equal(sawSuccessfulAdd,true);assert.equal(await store.load(A),null);assert.deepEqual(await rows(factory,'capsules'),[]);assert.deepEqual(await rows(factory,'heads'),[]);
});

test('revision RNG failure aborts the actual transaction without a success or partial head',async t=>{
 const factory=new IDBFactory(),store=createVaultStore(factory);t.after(()=>store.close());await store.load(A);
 Object.defineProperty(globalThis,'crypto',{value:{getRandomValues(){throw Error('synthetic RNG outage');}},configurable:true});
 try{await assert.rejects(store.create(A,text('rng-fail')),code('VAULT_STORAGE_UNAVAILABLE'));}
 finally{Object.defineProperty(globalThis,'crypto',{value:webcrypto,configurable:true});}
 assert.equal(await store.load(A),null);assert.deepEqual(await rows(factory,'capsules'),[]);assert.deepEqual(await rows(factory,'heads'),[]);
});

test('revision collision cannot overwrite an existing encrypted record',async t=>{
 const factory=new IDBFactory(),store=createVaultStore(factory);t.after(()=>store.close());
 Object.defineProperty(globalThis,'crypto',{value:{getRandomValues(a){a.fill(7);return a;}},configurable:true});
 try{const first=await store.create(A,text('first'));await assert.rejects(store.replace(A,first.revision,text('collision')),code('VAULT_STORAGE_CONFLICT'));assert.deepEqual(await store.load(A),first);assert.equal((await rows(factory,'capsules')).length,1);}
 finally{Object.defineProperty(globalThis,'crypto',{value:webcrypto,configurable:true});}
});

test('unavailable, closed and incompatible-version IndexedDB never become an empty wallet',async()=>{
 const absent=createVaultStore(null);await assert.rejects(absent.load(A),code('VAULT_STORAGE_UNAVAILABLE'));await absent.close();
 const factory=new IDBFactory();const newer=await open(factory,2);newer.close();const incompatible=createVaultStore(factory);
 await assert.rejects(incompatible.load(A),code('VAULT_STORAGE_UNAVAILABLE'));await incompatible.close();
 const closed=createVaultStore(new IDBFactory());await closed.close();await assert.rejects(closed.load(A),code('VAULT_STORAGE_UNAVAILABLE'));
});

test('actual engine upgrade block rejects and late success cannot revive the failed store',async()=>{
 const factory=new IDBFactory();const held=await open(factory,1);held.onversionchange=()=>{};
 // Adaptor requests a real upgrade to exercise the browser's real blocked event;
 // the IDB engine and request/transaction implementation are not mocked.
 const blocked=createVaultStore({open:name=>factory.open(name,2)});
 try{await assert.rejects(blocked.load(A),code('VAULT_STORAGE_UNAVAILABLE'));}
 finally{held.close();}
 await new Promise(resolve=>setImmediate(resolve));await assert.rejects(blocked.load(A),code('VAULT_STORAGE_UNAVAILABLE'));await blocked.close();
});

test('malformed head/missing capsule/oversized input retain unavailable rather than false empty',async t=>{
 const factory=new IDBFactory(),store=createVaultStore(factory);t.after(()=>store.close());await store.load(A);
 await rawWrite(factory,'heads','invalid-revision',A);await assert.rejects(store.load(A),code('VAULT_STORAGE_RECORD'));
 await rawWrite(factory,'heads','a'.repeat(32),A);await assert.rejects(store.load(A),code('VAULT_STORAGE_RECORD'));
 await assert.rejects(store.create(B,'x'.repeat(16385)),code('VAULT_STORAGE_RECORD'));assert.equal(await store.load(B),null);
 await assert.rejects(store.load('merchant-shared'),code('VAULT_STORAGE_CONTEXT'));
});

test('a missing active head with retained encrypted history is unknown and cannot silently create another wallet',async t=>{
 const factory=new IDBFactory(),store=createVaultStore(factory);t.after(()=>store.close());
 const original=await store.create(A,text('original-orphaned-history'));
 const db=await open(factory);try{const tx=db.transaction('heads','readwrite');const done=new Promise((resolve,reject)=>{tx.oncomplete=resolve;tx.onabort=()=>reject(tx.error);});tx.objectStore('heads').delete(A);await done;}finally{db.close();}
 await assert.rejects(store.load(A),code('VAULT_STORAGE_RECORD'));
 await assert.rejects(store.create(A,text('must-not-initialize')),code('VAULT_STORAGE_RECORD'));
 assert.deepEqual(await rows(factory,'capsules'),[original]);assert.deepEqual(await rows(factory,'heads'),[]);
 // Other profiles still have an independently proven empty namespace.
 assert.equal(await store.load(B),null);const other=await store.create(B,text('independent-profile'));assert.deepEqual(await store.load(B),other);
});
