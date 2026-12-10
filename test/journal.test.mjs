// SPDX-License-Identifier: Apache-2.0
import test from 'node:test';
import assert from 'node:assert/strict';
import {publicJournal} from '../web/journal.mjs';

function deferred(){let resolve;const promise=new Promise(r=>{resolve=r;});return {promise,resolve};}
function memoryStorage(){const entries=new Map();return {getItem:key=>entries.get(key)??null,setItem(key,value){entries.set(key,value);},entries};}
class FakeLocks {
  held=false;calls=[];
  async request(name,options,operation){this.calls.push({name,options});if(this.held)return operation(null);this.held=true;try{return await operation({name});}finally{this.held=false;}}
}

test('journal construction is lazy and stores public JSON with verified readback',()=>{
  const storage=memoryStorage();let accesses=0;const j=publicJournal(()=>{accesses++;return storage;},null);assert.equal(accesses,0);assert.equal(j.load(),null);
  const record={status:'unknown',chain:'0xaa36a7',owner:`0x${'1'.repeat(40)}`,hash:null};j.save(record);assert.deepEqual(j.load(),record);assert.equal(storage.entries.size,1);assert.equal(typeof [...storage.entries.values()][0],'string');
  j.save(null);assert.equal(j.load(),null);
});

test('malformed, oversized or unavailable saved journals fail closed with a fixed public error',()=>{
  for(const raw of ['{broken','x'.repeat(2401)]){const storage={getItem:()=>raw};assert.throws(()=>publicJournal(storage,null).load(),/Saved public transfer journal is unavailable/);}
  assert.throws(()=>publicJournal(()=>{throw new Error('private storage diagnostic');},null).load(),error=>!error.message.includes('private storage diagnostic'));
  assert.throws(()=>publicJournal({setItem(){},getItem:()=>null},null).save({status:'unknown'}),/did not persist/);
});

test('missing or denied browser locking never invokes the submission operation',async()=>{
  for(const manager of [null,{},()=>{throw new Error('permission unavailable');}]){let entered=false;await assert.rejects(publicJournal(memoryStorage(),manager).exclusive(()=>{entered=true;}));assert.equal(entered,false);}
  let entered=false;const denied={request:async(_name,_options,operation)=>operation(null)};await assert.rejects(publicJournal(memoryStorage(),denied).exclusive(()=>{entered=true;}),/Another wallet tab/);assert.equal(entered,false);
});

test('separate journal instances share one named exclusive Web Lock and release it after completion',async()=>{
  const storage=memoryStorage(),locks=new FakeLocks();const a=publicJournal(storage,locks),b=publicJournal(storage,locks),gate=deferred(),entered=deferred();
  const first=a.exclusive(async()=>{a.save({status:'awaiting-wallet'});entered.resolve();await gate.promise;a.save({status:'unknown'});});await entered.promise;
  let secondEntered=false;await assert.rejects(b.exclusive(()=>{secondEntered=true;b.save({status:'submitted'});}),/Another wallet tab/);assert.equal(secondEntered,false);assert.deepEqual(b.load(),{status:'awaiting-wallet'});
  gate.resolve();await first;assert.deepEqual(b.load(),{status:'unknown'});assert.equal(await b.exclusive(()=> 'manual-check-only'),'manual-check-only');
  assert.equal(new Set(locks.calls.map(c=>c.name)).size,1);for(const call of locks.calls)assert.deepEqual(call.options,{mode:'exclusive',ifAvailable:true});
});

test('an operation failure releases the browser lock but preserves the durable unresolved record',async()=>{
  const storage=memoryStorage(),locks=new FakeLocks(),j=publicJournal(storage,locks);await assert.rejects(j.exclusive(()=>{j.save({status:'unknown'});throw new Error('lost reply');}));
  assert.deepEqual(j.load(),{status:'unknown'});assert.equal(await j.exclusive(()=>j.load().status),'unknown');assert.equal(locks.held,false);
});
