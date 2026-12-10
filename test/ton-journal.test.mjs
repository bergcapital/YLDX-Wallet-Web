// SPDX-License-Identifier: Apache-2.0
// Offline public identifiers only. NEVER FUND; no keys, signing or broadcasts.
import test from 'node:test';
import assert from 'node:assert/strict';
import {prepareTonTransfer,parseTonAccount} from '../web/ton-domain.mjs';
import {TON_JOURNAL_KEY,TON_HISTORY_LIMIT,TON_TERMINAL,emptyTonHistory,loadTonHistory,tonPublicJournal} from '../web/ton-journal.mjs';
const OWNER='0:'+'1'.repeat(64),OTHER='0:'+'2'.repeat(64),NOW=1800000000;
const recipient=parseTonAccount({chain:'-3',address:OTHER}).friendly;
function record(status='awaiting-wallet',id='fixture-intent-1'){
  const review=prepareTonTransfer({account:{chain:'-3',address:OWNER},recipient,amount:'1',nowSeconds:NOW});
  return {id,createdAt:NOW,updatedAt:NOW,status,network:'-3',owner:OWNER,recipient,amount:'1000000000',validUntil:NOW+60,intent:review.intent,responseBytes:status==='submitted-unverified'?7:null,messageHash:status==='submitted-unverified'?'a'.repeat(64):null,receipt:null};
}
function history(records=[]){return {...emptyTonHistory(),records};}
function receipt(value){return {status:'OBSERVED_TESTNET_RECEIPT',recordId:value.id,intent:value.intent,network:value.network,owner:value.owner,recipient:value.recipient,amount:value.amount,messageHash:value.messageHash,transactionHash:'b'.repeat(64),recipientTransactionHash:'c'.repeat(64),messageCellHash:'d'.repeat(64),fetchedAt:new Date(NOW*1000).toISOString(),provider:'tonapi-testnet',verification:'RAW_TRANSACTION_LINKED_NATIVE_RECEIPT_V1'};}
function storage(initial=null){let raw=initial;return {getItem:key=>{assert.equal(key,TON_JOURNAL_KEY);return raw;},setItem(key,value){assert.equal(key,TON_JOURNAL_KEY);raw=value;},get raw(){return raw;}};}
function deferred(){let resolve;const promise=new Promise(r=>{resolve=r;});return {promise,resolve};}

test('TON journal is lazy, uses its own key and exact public JSON readback',()=>{
  let touched=0;const target=storage(),store=tonPublicJournal(()=>{touched++;return target;});
  assert.equal(touched,0);assert.equal(store.load(),null);
  const value=history([record()]);store.save(value);assert.deepEqual(store.load(),value);
  assert.equal(TON_JOURNAL_KEY,'yldx-ton-testnet-transfer-v1');assert.equal(target.raw.includes('boc'),false);
  assert.notEqual(TON_JOURNAL_KEY,'yldx-wallet-review-transfer-v1');
});

test('awaiting wallet restores unknown; submitted BOC remains unverified and is never terminal',()=>{
  assert.deepEqual(loadTonHistory(null),emptyTonHistory());
  for(const status of ['awaiting-wallet','unknown','submitted-unverified','rejected']){
    const restored=loadTonHistory(history([record(status)]));
    assert.equal(restored.records[0].status,status==='awaiting-wallet'?'unknown':status);
    assert.equal(TON_TERMINAL.has(restored.records[0].status),status==='rejected');
  }
  assert.equal(Object.isFrozen(TON_TERMINAL),true);assert.throws(()=>{TON_TERMINAL.has=()=>true;},TypeError);
});

test('corrupt identity, intent, network, recipient, time, size and unsupported states fail closed',()=>{
  for(const change of [
    r=>{r.status='success';},r=>{r.status='mined';},r=>{r.network='-239';},r=>{r.owner=OTHER;},r=>{r.recipient=OWNER;},
    r=>{r.amount='0';},r=>{r.amount='01';},r=>{r.amount='18446744073709551616';},r=>{r.intent+='x';},
    r=>{r.createdAt--;},r=>{r.updatedAt=NOW-1;},r=>{r.validUntil=NOW+61;},r=>{r.responseBytes=7;},
    r=>{r.id='bad/id';},r=>{r.boc='Never persist signed payload';},r=>{r.privateKey='Forbidden field';},
  ]){const value=record();change(value);assert.throws(()=>loadTonHistory(history([value])));}
  const submitted=record('submitted-unverified');submitted.responseBytes=null;assert.throws(()=>loadTonHistory(history([submitted])));
  for(const responseBytes of [0,3,65537,'7',NaN]){const value=record('submitted-unverified');value.responseBytes=responseBytes;assert.throws(()=>loadTonHistory(history([value])));}
  const zero={...record(),amount:'1',recipient:parseTonAccount({chain:'-3',address:OTHER}).friendly};zero.intent='different';assert.throws(()=>loadTonHistory(history([zero])));
});

test('bounded history never silently drops a reservation and refuses duplicate/global conflicting records',()=>{
  const full=history(Array.from({length:TON_HISTORY_LIMIT},(_,i)=>record('rejected','rejected-'+i)));
  assert.equal(loadTonHistory(full).records.length,TON_HISTORY_LIMIT);
  assert.throws(()=>loadTonHistory(history([...full.records,record('rejected','extra')])));
  assert.throws(()=>loadTonHistory(history([record(),record('unknown','second')])));
  assert.throws(()=>loadTonHistory(history([record('rejected'),record('rejected')])));
  assert.throws(()=>loadTonHistory({schema:'yldx.wallet.history.v2',records:[]}));
  assert.throws(()=>loadTonHistory({...emptyTonHistory(),unknown:'field'}));
  const sparse=history(Array(1));assert.throws(()=>loadTonHistory(sparse));
  const extras=history([]);extras.records.extra='x';assert.throws(()=>loadTonHistory(extras));
});

test('malformed/oversized/unavailable storage fails with bounded fixed error; ignored writes fail readback',()=>{
  for(const raw of ['not json','x'.repeat(96001),JSON.stringify({seed:'Forbidden format'})]){
    const store=tonPublicJournal(storage(raw));assert.throws(()=>store.load(),/^Error: Saved public TON history is unavailable or needs manual review\.$/);
  }
  const denied=tonPublicJournal(()=>{throw new Error('do not expose private provider details');});
  assert.throws(()=>denied.load(),/public TON history is unavailable/);
  assert.throws(()=>denied.save(emptyTonHistory()),/did not persist/);
  const ignored=tonPublicJournal({getItem:()=>null,setItem(){}});assert.throws(()=>ignored.save(emptyTonHistory()),/did not persist/);
  const invalid=tonPublicJournal(storage());assert.throws(()=>invalid.save({schema:'wrong',records:[]}));
});

test('TON lock fails closed when absent/denied; concurrent instances share one exclusive named lock',async()=>{
  let calls=0;
  for(const getLocks of [null,()=>undefined,()=>({}),()=>{throw new Error('denied');},()=>({request:async(_name,_options,fn)=>fn(null)})]){
    const store=tonPublicJournal(storage(),getLocks);await assert.rejects(store.exclusive(()=>{calls++;}));
  }
  assert.equal(calls,0);
  let held=false;const entered=deferred(),release=deferred(),names=[];
  const locks={async request(name,options,fn){names.push(name);assert.deepEqual(options,{mode:'exclusive',ifAvailable:true});if(held)return fn(null);held=true;try{return await fn({name});}finally{held=false;}}};
  const target=storage(),first=tonPublicJournal(target,locks),second=tonPublicJournal(target,locks);
  const active=first.exclusive(async()=>{calls++;entered.resolve();await release.promise;throw new Error('operation failed');});
  await entered.promise;await assert.rejects(second.exclusive(()=>{calls++;}),/Another tab/);assert.equal(calls,1);
  release.resolve();await assert.rejects(active,/operation failed/);
  await second.exclusive(()=>{calls++;});assert.equal(calls,2);assert.equal(names.every(name=>name===TON_JOURNAL_KEY),true);
});

test('only exact bound stored receipt evidence supports the observed status; it is not fresh chain verification',()=>{
  const observed=record('submitted-unverified');observed.status='observed-testnet-receipt';observed.receipt=receipt(observed);
  assert.equal(loadTonHistory(history([observed])).records[0].status,'observed-testnet-receipt');assert.equal(TON_TERMINAL.has(observed.status),true);
  for(const [key,value] of [
    ['status','SUCCESS'],['recordId','other'],['intent','other'],['network','-239'],['owner',OTHER],['recipient',OWNER],['amount','2'],
    ['messageHash','e'.repeat(64)],['transactionHash','0x'+'b'.repeat(64)],['recipientTransactionHash','C'.repeat(64)],['messageCellHash','bad'],
    ['fetchedAt','2026-12-10'],['fetchedAt','2027-02-31T12:00:00.000Z'],['provider','mainnet'],['verification','TRUST_STATUS_STRING'],['rawBoc','Forbidden'],
  ]){const changed=structuredClone(observed);changed.receipt[key]=value;assert.throws(()=>loadTonHistory(history([changed])),key);}
  const absent=structuredClone(observed);absent.receipt=null;assert.throws(()=>loadTonHistory(history([absent])));
});

test('external-message identity is unique across every record including previously observed ones',()=>{
  const observed=record('submitted-unverified');observed.status='observed-testnet-receipt';observed.receipt=receipt(observed);
  assert.throws(()=>loadTonHistory(history([observed,record('submitted-unverified','new-id')])));
  const newer=record('submitted-unverified','new-id');newer.messageHash='f'.repeat(64);
  assert.equal(loadTonHistory(history([observed,newer])).records.length,2);
  // A fresh unknown observation must retain the older evidence as dated metadata
  // and may coexist with a newer pending transfer without erasing either fence.
  observed.status='unknown';const restored=loadTonHistory(history([observed,newer]));assert.equal(restored.records.filter(r=>!TON_TERMINAL.has(r.status)).length,2);
});
