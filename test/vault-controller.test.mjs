// SPDX-License-Identifier: Apache-2.0
// Controller lifecycle only: fake crypto/store and deliberately non-BIP39 text.
// No real mnemonic, key, entropy, wallet, IndexedDB or network is generated/read.
import test from 'node:test';
import assert from 'node:assert/strict';
import {createVaultController} from '../web/vault-controller.mjs';

const PROFILE='wa_'+'A'.repeat(32),PASSWORD='synthetic-device-password';
const WORDS=Array.from({length:12},(_,i)=>'synthetic-'+i),PHRASE=WORDS.join(' '),ADDRESS='0x'+'1'.repeat(40);
const capsule=(id='first')=>({schema:'synthetic-encrypted-capsule',id,profileId:PROFILE});
const row=(revision='1'.repeat(32),id='first')=>({revision,text:JSON.stringify(capsule(id))});
const deferred=()=>{let resolve,reject;const promise=new Promise((yes,no)=>{resolve=yes;reject=no;});return {promise,resolve,reject};};
const tick=()=>new Promise(yes=>setImmediate(yes));
function failure(code){return Object.assign(new Error('SYNTHETIC_RAW_ERROR'),{code});}
function fixture({initial=null,load,derive,seal,open,validate,create,replace}={}){
 let head=initial;const changes=[],calls={load:[],create:[],replace:[],derive:[],seal:[],open:[],validate:[]},opened=[];
 const core={
  createMnemonic(){return PHRASE;},normalizeMnemonic(value){if(value==='invalid')throw failure('INVALID_MNEMONIC');return value;},
  async deriveEthereumAddress(value){calls.derive.push(value);return derive?derive(value):ADDRESS;},
  async sealVault(input){calls.seal.push(input);return seal?seal(input):capsule('new');},
  validateCapsule(value,context){calls.validate.push({value,context});if(validate)return validate(value,context);if(value.schema!=='synthetic-encrypted-capsule'||value.profileId!==context.profileId)throw failure('VAULT_CAPSULE_INVALID');},
  async openVault(value,password,context){calls.open.push({value,password,context});const result=open?await open(value,password,context):Object.freeze({address:ADDRESS,mnemonic:PHRASE});opened.push(result);return result;}
 };
 const store={
  async load(profile,options){calls.load.push({profile,options});return load?load(profile,options,calls.load.length):head;},
  async create(profile,text,options){calls.create.push({profile,text,options});if(create)return create(profile,text,options);if(head)throw failure('VAULT_STORAGE_CONFLICT');head={revision:'2'.repeat(32),text};return head;},
  async replace(profile,expected,text,options){calls.replace.push({profile,expected,text,options});if(replace)return replace(profile,expected,text,options);if(head?.revision!==expected)throw failure('VAULT_STORAGE_CONFLICT');head={revision:'3'.repeat(32),text};return head;}
 };
 const controller=createVaultController({crypto:core,store,profileId:PROFILE,onChange:state=>changes.push(state)});
 return {controller,calls,changes,opened,head:()=>head,setHead:value=>head=value};
}
const answers=f=>f.controller.snapshot().challenge.map(index=>WORDS[index]);
const confirmations={addressConfirmed:true,backupConfirmed:true,replacementConfirmed:true};
async function backup(f,options={}){assert.equal(await f.controller.prepare({password:PASSWORD,...options}),true);assert.equal(f.controller.snapshot().phase,'backup');}

test('construction is inert and hydration exposes only locked/empty state, never a secret or receive address',async()=>{
 for(const initial of [null,row()]){const f=fixture({initial});assert.equal(f.controller.snapshot().phase,'checking');assert.equal(f.calls.load.length,0);await f.controller.hydrate();assert.equal(f.controller.snapshot().phase,initial?'locked':'empty');assert.equal(f.controller.snapshot().address,null);assert.equal(f.controller.backupWords(),null);assert.equal(f.calls.open.length,0);assert.equal(f.calls.derive.length,0);assert.equal(f.calls.seal.length,0);if(initial)assert.deepEqual(f.calls.validate[0].context,{profileId:PROFILE,network:'ethereum',chainId:1});f.controller.dispose();}
});
test('backup confirmation requires all three answers, address review and offline backup before the first durable create',async()=>{
 const f=fixture();await f.controller.hydrate();await backup(f);assert.deepEqual(f.controller.backupWords(),WORDS);assert.equal(Object.isFrozen(f.controller.backupWords()),true);assert.equal(f.calls.create.length,0);
 for(const [input,checks]of [[['wrong','wrong','wrong'],confirmations],[answers(f),{...confirmations,addressConfirmed:false}],[answers(f),{...confirmations,backupConfirmed:false}]]){assert.equal(await f.controller.confirmBackup(input,checks),false);assert.equal(f.controller.snapshot().phase,'backup');assert.equal(f.calls.seal.length,0);assert.equal(f.calls.create.length,0);}
 assert.equal(await f.controller.confirmBackup(answers(f),confirmations),true);assert.equal(f.calls.create.length,1);assert.equal(f.calls.replace.length,0);assert.equal(f.controller.snapshot().phase,'ready');assert.equal(f.controller.snapshot().address,ADDRESS);assert.equal(f.controller.backupWords(),null);assert.doesNotMatch(f.head().text,/synthetic-device-password|synthetic-0/);f.controller.dispose();
});
test('an existing capsule cannot be implicitly replaced, and explicit recovery needs its own replacement confirmation',async()=>{
 const initial=row(),f=fixture({initial});await f.controller.hydrate();await assert.rejects(f.controller.prepare({password:PASSWORD}),/VAULT_STATE/);assert.equal(f.calls.derive.length,0);
 await backup(f,{mnemonic:PHRASE,recovery:true});assert.equal(await f.controller.confirmBackup(answers(f),{...confirmations,replacementConfirmed:false}),false);assert.equal(f.head(),initial);assert.equal(f.calls.replace.length,0);
 assert.equal(await f.controller.confirmBackup(answers(f),confirmations),true);assert.equal(f.calls.create.length,0);assert.equal(f.calls.replace.length,1);assert.equal(f.calls.replace[0].expected,initial.revision);f.controller.dispose();
});
test('a late derivation after lock cannot reveal backup words, restore a ready address or perform a write',async()=>{
 const gate=deferred(),f=fixture({derive:()=>gate.promise});await f.controller.hydrate();const pending=f.controller.prepare({password:PASSWORD});assert.equal(f.controller.snapshot().phase,'preparing');f.controller.lock();gate.resolve(ADDRESS);assert.equal(await pending,false);assert.equal(f.controller.snapshot().address,null);assert.equal(f.controller.backupWords(),null);assert.equal(f.calls.create.length+f.calls.replace.length,0);assert.equal(f.changes.some(state=>state.phase==='backup'),false);f.controller.dispose();
});
test('cancelled sealing never reaches storage and rehydrates without disclosing the cancelled wallet',async()=>{
 const gate=deferred(),f=fixture({seal:()=>gate.promise});await f.controller.hydrate();await backup(f);const pending=f.controller.confirmBackup(answers(f),confirmations);assert.equal(f.controller.snapshot().phase,'saving');f.controller.lock();gate.resolve(capsule('cancelled'));assert.equal(await pending,false);await tick();assert.equal(f.calls.create.length+f.calls.replace.length,0);assert.equal(f.controller.snapshot().address,null);assert.equal(f.controller.backupWords(),null);f.controller.dispose();
});
test('a write ignoring cancellation remains settling and fences a second creation until the actual durable result is reloaded',async()=>{
 const gate=deferred(),entered=deferred();let committed=null;const f=fixture({load:()=>committed,create:async(profile,text)=>{entered.resolve();await gate.promise;committed={revision:'4'.repeat(32),text};return committed;}});await f.controller.hydrate();await backup(f);const pending=f.controller.confirmBackup(answers(f),confirmations);await entered.promise;f.controller.lock();assert.equal(f.controller.snapshot().phase,'settling');assert.equal(f.controller.snapshot().busy,true);await assert.rejects(f.controller.prepare({password:PASSWORD}),/VAULT_BUSY/);gate.resolve();assert.equal(await pending,false);await tick();assert.equal(f.calls.create.length,1);assert.equal(f.controller.snapshot().phase,'locked');assert.equal(f.controller.snapshot().address,null);assert.equal(f.controller.backupWords(),null);assert.ok(committed);f.controller.dispose();
});
test('a competing first wallet is never overwritten when create CAS fails',async()=>{
 const gate=deferred(),f=fixture({seal:()=>gate.promise});await f.controller.hydrate();await backup(f);const pending=f.controller.confirmBackup(answers(f),confirmations);const winner=row('5'.repeat(32),'other-tab');f.setHead(winner);gate.resolve(capsule('ours'));assert.equal(await pending,false);assert.equal(f.head(),winner);assert.equal(f.calls.create.length,1);assert.equal(f.calls.replace.length,0);assert.equal(f.controller.snapshot().error,'VAULT_STORAGE_CONFLICT');assert.notEqual(f.controller.snapshot().phase,'ready');assert.equal(f.controller.backupWords(),null);f.controller.dispose();
});
test('recovery uses the original revision and preserves a newer competing encrypted head on conflict',async()=>{
 const initial=row(),gate=deferred(),f=fixture({initial,seal:()=>gate.promise});await f.controller.hydrate();await backup(f,{mnemonic:PHRASE,recovery:true});const pending=f.controller.confirmBackup(answers(f),confirmations),winner=row('6'.repeat(32),'new-head');f.setHead(winner);gate.resolve(capsule('ours'));assert.equal(await pending,false);assert.equal(f.head(),winner);assert.equal(f.calls.replace.length,1);assert.equal(f.calls.replace[0].expected,initial.revision);assert.equal(f.controller.snapshot().address,null);assert.equal(f.controller.snapshot().error,'VAULT_STORAGE_CONFLICT');f.controller.dispose();
});
test('overlapping hydrations fence the earlier result and abort its signal',async()=>{
 const first=deferred(),second=deferred(),f=fixture({load:(profile,options,count)=>count===1?first.promise:second.promise});const old=f.controller.hydrate(),current=f.controller.hydrate();assert.equal(f.calls.load[0].options.signal.aborted,true);second.resolve(row());await current;assert.equal(f.controller.snapshot().phase,'locked');const changes=f.changes.length;first.resolve(null);await old;assert.equal(f.controller.snapshot().phase,'locked');assert.equal(f.changes.length,changes);f.controller.dispose();
});
test('dispose fences pending crypto and hydration; all snapshots are immutable and omit recovery words/passwords',async()=>{
 const gate=deferred(),f=fixture({derive:()=>gate.promise});await f.controller.hydrate();const pending=f.controller.prepare({password:PASSWORD,mnemonic:PHRASE});f.controller.dispose();gate.resolve(ADDRESS);assert.equal(await pending,false);assert.equal(f.controller.snapshot().phase,'disposed');assert.equal(f.controller.snapshot().address,null);assert.equal(f.controller.backupWords(),null);
 for(const state of [...f.changes,f.controller.snapshot()]){assert.equal(Object.isFrozen(state),true);assert.equal(Object.isFrozen(state.challenge),true);const json=JSON.stringify(state);for(const secret of [PASSWORD,...WORDS])assert.equal(json.includes(secret),false);}
 assert.equal(f.calls.create.length+f.calls.replace.length,0);
});
test('unlock rejects an obsolete hydrated revision, reloads the current head and only then permits another explicit unlock',async()=>{
 const f=fixture({initial:row()}),latest=row('7'.repeat(32),'current');await f.controller.hydrate();f.setHead(latest);assert.equal(await f.controller.unlock(PASSWORD),false);assert.equal(f.calls.open.length,0);assert.equal(f.controller.snapshot().phase,'locked');assert.ok(f.calls.load.length>=2);assert.equal(await f.controller.unlock(PASSWORD),true);assert.equal(f.calls.open[0].value.id,'current');assert.equal(f.controller.snapshot().phase,'ready');assert.equal(Object.isFrozen(f.opened[0]),true);assert.equal(f.controller.backupWords(),null);f.controller.dispose();
});
test('a changed durable head during unlock prevents disclosure of an immutable stale core result',async()=>{
 const gate=deferred(),entered=deferred(),opened=Object.freeze({address:ADDRESS,mnemonic:PHRASE});const f=fixture({initial:row(),open:async()=>{entered.resolve();await gate.promise;return opened;}});await f.controller.hydrate();const pending=f.controller.unlock(PASSWORD);await entered.promise;f.setHead(row('8'.repeat(32),'new-tab'));gate.resolve();assert.equal(await pending,false);assert.notEqual(f.controller.snapshot().phase,'ready');assert.equal(f.controller.snapshot().address,null);assert.equal(Object.isFrozen(opened),true);assert.equal(JSON.stringify(f.controller.snapshot()).includes(PHRASE),false);assert.equal(f.controller.backupWords(),null);f.controller.dispose();
});
test('locking a decrypt in flight discards its immutable late core result without a receive address or secret snapshot',async()=>{
 const gate=deferred(),entered=deferred(),opened=Object.freeze({address:ADDRESS,mnemonic:PHRASE}),f=fixture({initial:row(),open:()=>{entered.resolve();return gate.promise;}});await f.controller.hydrate();const pending=f.controller.unlock(PASSWORD);await entered.promise;f.controller.lock();gate.resolve(opened);assert.equal(await pending,false);assert.equal(f.controller.snapshot().address,null);assert.equal(Object.isFrozen(opened),true);assert.equal(JSON.stringify(f.controller.snapshot()).includes(PHRASE),false);assert.equal(f.controller.backupWords(),null);f.controller.dispose();
});
test('an acknowledged write without matching durable readback cannot produce a receiving address',async()=>{
 for(const saved of ['missing','other-head','wrong-text','wrong-revision']){
  let f;f=fixture({create:(profile,text)=>{if(saved==='other-head')f.setHead(row('a'.repeat(32),'other'));return {revision:saved==='wrong-revision'?'invalid':'2'.repeat(32),text:saved==='wrong-text'?'wrong':text};}});
  await f.controller.hydrate();await backup(f);assert.equal(await f.controller.confirmBackup(answers(f),confirmations),false);assert.notEqual(f.controller.snapshot().phase,'ready');assert.equal(f.controller.snapshot().address,null);assert.equal(f.controller.backupWords(),null);assert.equal(f.calls.create.length,1);assert.equal(f.calls.replace.length,0);f.controller.dispose();
 }
});
test('a corrupt known capsule can be explicitly recovered using its revision without deleting the encrypted record',async()=>{
 const initial={revision:'9'.repeat(32),text:'{"schema":"corrupt"}'},f=fixture({initial});await f.controller.hydrate();assert.equal(f.controller.snapshot().phase,'unavailable');assert.equal(f.head(),initial);await backup(f,{mnemonic:PHRASE,recovery:true});assert.equal(await f.controller.confirmBackup(answers(f),confirmations),true);assert.equal(f.calls.create.length,0);assert.equal(f.calls.replace[0].expected,initial.revision);assert.equal(f.controller.snapshot().phase,'ready');f.controller.dispose();
});
test('unreadable storage without a known head cannot be replaced or silently initialized by recovery',async()=>{
 const f=fixture({load:()=>{throw failure('VAULT_STORAGE_UNAVAILABLE');}});await f.controller.hydrate();assert.equal(f.controller.snapshot().phase,'unavailable');for(const recovery of [false,true])await assert.rejects(f.controller.prepare({password:PASSWORD,mnemonic:PHRASE,recovery}),/VAULT_STATE/);assert.equal(f.calls.create.length+f.calls.replace.length,0);f.controller.dispose();
});
test('a committed capsule survives failed readback without an unverified ready address or a duplicate write',async()=>{
 const f=fixture({load:(profile,options,count)=>{if(count===1)return null;throw failure('VAULT_STORAGE_UNAVAILABLE');}});await f.controller.hydrate();await backup(f);assert.equal(await f.controller.confirmBackup(answers(f),confirmations),false);assert.ok(f.head());assert.equal(f.calls.create.length,1);assert.equal(f.controller.snapshot().phase,'unavailable');assert.equal(f.controller.snapshot().address,null);assert.equal(f.controller.backupWords(),null);await assert.rejects(f.controller.prepare({password:PASSWORD}),/VAULT_STATE/);assert.equal(f.calls.create.length,1);f.controller.dispose();
});
test('a full retained history refuses recovery without deleting or replacing the existing head',async()=>{
 const initial=row(),f=fixture({initial,replace:()=>{throw failure('VAULT_STORAGE_HISTORY_FULL');}});await f.controller.hydrate();await backup(f,{mnemonic:PHRASE,recovery:true});assert.equal(await f.controller.confirmBackup(answers(f),confirmations),false);assert.equal(f.head(),initial);assert.equal(f.controller.snapshot().phase,'locked');assert.equal(f.controller.snapshot().error,'VAULT_STORAGE_HISTORY_FULL');assert.equal(f.controller.backupWords(),null);assert.equal(await f.controller.unlock(PASSWORD),true);assert.equal(f.calls.open[0].value.id,'first');f.controller.dispose();
});
test('locking after a failed storage read never relabels an unknown durable head as an empty wallet',async()=>{
 const f=fixture({load:()=>{throw failure('VAULT_STORAGE_UNAVAILABLE');}});await f.controller.hydrate();f.controller.lock();assert.equal(f.controller.snapshot().phase,'unavailable');assert.equal(f.controller.snapshot().address,null);await assert.rejects(f.controller.prepare({password:PASSWORD}),/VAULT_STATE/);assert.equal(f.calls.create.length+f.calls.replace.length,0);f.controller.dispose();
});
test('explicit receive-copy admission rechecks the head, invalidates a changed capsule and never decrypts again',async()=>{
 const f=fixture({initial:row()});await f.controller.hydrate();assert.equal(await f.controller.verifyCurrent(),false);assert.equal(await f.controller.unlock(PASSWORD),true);assert.equal(await f.controller.verifyCurrent(),true);assert.equal(f.calls.open.length,1);
 f.setHead(row('b'.repeat(32),'new-active'));assert.equal(await f.controller.verifyCurrent(),false);assert.equal(f.controller.snapshot().phase,'locked');assert.equal(f.controller.snapshot().address,null);assert.equal(f.calls.open.length,1);f.controller.dispose();
});
test('lock or failed storage during receive-copy admission cannot preserve an unverified ready address',async()=>{
 for(const kind of ['locked','failed']){
  const gate=deferred(),entered=deferred();let guarded=false;const f=fixture({initial:row(),load:(profile,options,count)=>{if(!guarded)return row();entered.resolve();return gate.promise;}});await f.controller.hydrate();assert.equal(await f.controller.unlock(PASSWORD),true);guarded=true;const pending=f.controller.verifyCurrent();await entered.promise;
  if(kind==='locked'){f.controller.lock();gate.resolve(row());}else gate.reject(failure('VAULT_STORAGE_UNAVAILABLE'));
  assert.equal(await pending,false);assert.notEqual(f.controller.snapshot().phase,'ready');assert.equal(f.controller.snapshot().address,null);assert.equal(f.calls.open.length,1);f.controller.dispose();
 }
});
