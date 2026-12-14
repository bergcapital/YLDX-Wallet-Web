// SPDX-License-Identifier: Apache-2.0
// Actual in-memory IndexedDB engine; every phrase/transaction is NEVER-FUND.
import test from 'node:test';
import assert from 'node:assert/strict';
import {webcrypto} from 'node:crypto';
import {IDBFactory, IDBKeyRange} from './support/fake-indexeddb.mjs';
import {createVaultStore} from '../web/vault-store.mjs';
import {createEthereumTransferStore} from '../web/ethereum-transfer-store.mjs';
import {createEthereumTransferPlan} from '../web/ethereum-transfer-domain.mjs';
import {reviewFingerprint} from '../web/ethereum-transfer-values.mjs';
import {VAULT_DB_NAME, VAULT_DB_VERSION} from '../web/vault-database.mjs';
Object.defineProperty(globalThis, 'crypto', {value: webcrypto, configurable: true});
Object.defineProperty(globalThis, 'IDBKeyRange', {value: IDBKeyRange, configurable: true});
const A = 'browser-v1', B = 'wa_' + 'b'.repeat(32), FROM = '0x9858EfFD232B4033E47d90003D41EC34EcaEda94', TO = '0x1111111111111111111111111111111111111111';
const WALL = 1797062400000, MONO = 1000000, TXHASH = '0x' + 'a'.repeat(64), ENVELOPE = {version: 1, iv: 'a'.repeat(24), ciphertext: 'b'.repeat(200)};
const stamp = (n = 0) => ({wall: WALL + n, mono: MONO + n});
const plan = (owner = A, nonce = '0') => createEthereumTransferPlan({profileId: owner, from: FROM, to: TO, amountEth: '0.01', observation: {
  chainId: 1, balanceWei: '1000000000000000000', nonce, estimatedGas: '21000', baseFeePerGas: '1000000000', maxPriorityFeePerGas: '2000000000', blockNumber: '100', blockHash: '0x' + '1'.repeat(64), observedAtMs: WALL}}, WALL);
async function setup(t, factory = new IDBFactory(), owner = A) {
  const vault = createVaultStore(factory), store = createEthereumTransferStore(factory); t.after(async () => {await vault.close(); await store.close();});
  const head = await vault.create(owner, JSON.stringify({syntheticEncrypted: owner}));
  await store.publishReceiver({version: 1, profileId: owner, revision: head.revision, chainId: 1, address: FROM});
  const reserve = (p = plan(owner), n = 0) => store.reserve({plan: p, vaultRevision: head.revision, anchor: stamp(), stamp: stamp(n)});
  const scope = (n = 0) => ({profileId: owner, vaultRevision: head.revision, from: FROM, stamp: stamp(n)});
  return {factory, vault, store, head, reserve, scope};
}
const request = r => new Promise((resolve, reject) => {r.onsuccess = () => resolve(r.result); r.onerror = () => reject(r.error);});

test('v1 upgrade preserves exact old encrypted head/capsule, adds stores, and older clients fail closed', async t => {
  const factory = new IDBFactory(), old = factory.open(VAULT_DB_NAME, 1);
  old.onupgradeneeded = () => {old.result.createObjectStore('heads'); old.result.createObjectStore('capsules');};
  const d = await request(old), revision = 'a'.repeat(32), text = 'EXACT_SYNTHETIC_OLD_CIPHERTEXT';
  await new Promise((resolve, reject) => {const tx = d.transaction(['heads', 'capsules'], 'readwrite'); tx.objectStore('heads').put(revision, A); tx.objectStore('capsules').put({revision, text}, [A, revision]); tx.oncomplete = resolve; tx.onabort = reject;}); d.close();
  const vault = createVaultStore(factory), store = createEthereumTransferStore(factory); t.after(async () => {await vault.close(); await store.close();});
  assert.deepEqual(await vault.load(A), {revision, text}); assert.equal(await store.receiver(A), null);
  await assert.rejects(request(factory.open(VAULT_DB_NAME, 1)));
  const db = await request(factory.open(VAULT_DB_NAME, VAULT_DB_VERSION));
  assert.equal((await request(db.transaction('capsules').objectStore('capsules').getAll())).length, 1); db.close();
});
test('same sender and nonce cannot be reserved twice across profiles, revisions or connections', async t => {
  const a = await setup(t), b = await setup(t, a.factory, B);
  const settled = await Promise.allSettled([a.reserve(), b.reserve()]);
  assert.equal(settled.filter(v => v.status === 'fulfilled').length, 1);
  assert.equal(settled.filter(v => v.status === 'rejected' && v.reason.code === 'TRANSFER_NONCE_RESERVED').length, 1);
});
test('failed unsigned review can be cancelled and nonce reused; signed/unknown attempt cannot', async t => {
  const f = await setup(t), first = await f.reserve(); await f.store.cancel(first.id, f.scope(1));
  const row = await f.reserve(plan(), 2); await f.store.claimSigning(row.id, f.scope(3), {expectedReviewHash: reviewFingerprint(row)});
  await assert.rejects(f.store.cancel(row.id, f.scope(4)), e => e.code === 'TRANSFER_STATE');
  await f.store.unknown(row.id, f.scope(5)); await assert.rejects(f.reserve(plan(), 6), e => e.code === 'TRANSFER_NONCE_RESERVED');
});
test('one signing claim and one broadcast claim win actual cross-connection CAS races', async t => {
  const f = await setup(t), other = createEthereumTransferStore(f.factory); t.after(() => other.close()); const row = await f.reserve();
  let r = await Promise.allSettled([f.store.claimSigning(row.id, f.scope(1), {expectedReviewHash: reviewFingerprint(row)}), other.claimSigning(row.id, f.scope(1), {expectedReviewHash: reviewFingerprint(row)})]);
  assert.equal(r.filter(v => v.status === 'fulfilled').length, 1);
  await f.store.saveSigned(row.id, f.scope(2), TXHASH, ENVELOPE);
  r = await Promise.allSettled([f.store.claimBroadcast(row.id, f.scope(3), {expectedReviewHash: reviewFingerprint(row)}), other.claimBroadcast(row.id, f.scope(3), {expectedReviewHash: reviewFingerprint(row)})]);
  assert.equal(r.filter(v => v.status === 'fulfilled').length, 1);
  const after = await f.store.get(row.id, A); assert.equal(after.broadcastClaimed, true); assert.equal(after.envelope, null);
  await f.store.unknown(row.id, f.scope(4)); await assert.rejects(f.store.claimBroadcast(row.id, f.scope(5), {expectedReviewHash: reviewFingerprint(row)}));
});
test('vault replacement between preparation, signing and broadcast always fences next step', async t => {
  for (const stage of ['review', 'signing', 'signed']) {
    const f = await setup(t), row = await f.reserve();
    if (stage !== 'review') await f.store.claimSigning(row.id, f.scope(1), {expectedReviewHash: reviewFingerprint(row)});
    if (stage === 'signed') await f.store.saveSigned(row.id, f.scope(2), TXHASH, ENVELOPE);
    await f.vault.replace(A, f.head.revision, JSON.stringify({syntheticEncrypted: 'replacement'}));
    const op = stage === 'review' ? f.store.claimSigning(row.id, f.scope(3), {expectedReviewHash: reviewFingerprint(row)}) : stage === 'signing' ? f.store.saveSigned(row.id, f.scope(3), TXHASH, ENVELOPE) : f.store.claimBroadcast(row.id, f.scope(3), {expectedReviewHash: reviewFingerprint(row)});
    await assert.rejects(op, e => e.code === 'TRANSFER_VAULT_CHANGED');
    await f.store.unknown(row.id, f.scope(4)); assert.equal((await f.store.get(row.id, A)).state, 'unknown');
  }
});
test('expired, backwards or drifting dual clocks cannot claim a signature or broadcast', async t => {
  for (const bad of [{wall: WALL + 60000, mono: MONO + 60000}, {wall: WALL - 1, mono: MONO + 1}, {wall: WALL + 100, mono: MONO + 5000}]) {
    const f = await setup(t), row = await f.reserve(); await assert.rejects(f.store.claimSigning(row.id, {...f.scope(), stamp: bad}, {expectedReviewHash: reviewFingerprint(row)}));
    assert.equal((await f.store.get(row.id, A)).state, 'review');
  }
});
test('reconciliation consumes neither history nor nonce lock and requires bounded finalized outcome', async t => {
  const f = await setup(t), row = await f.reserve(); await f.store.claimSigning(row.id, f.scope(1), {expectedReviewHash: reviewFingerprint(row)}); await f.store.saveSigned(row.id, f.scope(2), TXHASH, ENVELOPE);
  await f.store.claimBroadcast(row.id, f.scope(3), {expectedReviewHash: reviewFingerprint(row)}); await f.store.acknowledge(row.id, f.scope(4));
  const outcome = {status: 'reverted', hash: TXHASH, blockNumber: '101', blockHash: '0x' + 'b'.repeat(64), finalizedBlockNumber: '102', finalizedBlockHash: '0x' + 'c'.repeat(64), gasUsed: '21000', effectiveGasPrice: '2000000000'};
  await assert.rejects(f.store.reconcile(row.id, f.scope(5), {...outcome, finalizedBlockNumber: '100'}));
  await f.store.reconcile(row.id, f.scope(6), outcome); assert.equal((await f.store.get(row.id, A)).state, 'reverted');
  await assert.rejects(f.reserve(plan(), 7), e => e.code === 'TRANSFER_NONCE_RESERVED');
  assert.equal((await f.store.list(A)).length, 1); const next = await f.reserve(plan(A, '1'), 8); assert.equal(next.plan.nonce, '1');
});
test('failed transaction abort never leaves a half reservation; data cannot cross normal profile API', async t => {
  const f = await setup(t), abort = new AbortController(); abort.abort();
  await assert.rejects(f.store.reserve({plan: plan(), vaultRevision: f.head.revision, anchor: stamp(), stamp: stamp()}, {signal: abort.signal}));
  const row = await f.reserve(); await assert.rejects(f.store.get(row.id, B), e => e.code === 'TRANSFER_SCOPE'); assert.deepEqual(await f.store.list(B), []);
});
test('blocked v1 upgrade rejects, late success cannot modify old database or revive store', async () => {
  const factory = new IDBFactory(), open = factory.open(VAULT_DB_NAME, 1); open.onupgradeneeded = () => {open.result.createObjectStore('heads'); open.result.createObjectStore('capsules');};
  const held = await request(open); held.onversionchange = () => {}; const store = createEthereumTransferStore(factory);
  await assert.rejects(store.receiver(A), e => e.code === 'TRANSFER_STORAGE_UNAVAILABLE'); held.close();
  await new Promise(r => setImmediate(r)); await assert.rejects(store.receiver(A)); await store.close();
  const old = await request(factory.open(VAULT_DB_NAME, 1)); assert.equal(old.version, 1); old.close();
});
test('unknown legacy stores and invalid old store layout survive rejected upgrade byte-for-byte',async()=>{
 for(const kind of['unknown','keypath','index']){
  const factory=new IDBFactory(),open=factory.open(VAULT_DB_NAME,1);open.onupgradeneeded=()=>{const d=open.result;d.createObjectStore('heads',kind==='keypath'?{keyPath:'id'}:undefined);const c=d.createObjectStore('capsules');if(kind==='index')c.createIndex('unexpected','x');if(kind==='unknown')d.createObjectStore('old-private-history');};
  const d=await request(open);await new Promise((resolve,reject)=>{const tx=d.transaction('capsules','readwrite');tx.objectStore('capsules').put('PUBLIC_LEGACY_MARKER','retained');tx.oncomplete=resolve;tx.onabort=reject;});d.close();
  const vault=createVaultStore(factory),store=createEthereumTransferStore(factory);await assert.rejects(vault.load(A));await assert.rejects(store.receiver(A));await vault.close();await store.close();
  const old=await request(factory.open(VAULT_DB_NAME,1));assert.equal(old.version,1);assert.equal(await request(old.transaction('capsules').objectStore('capsules').get('retained')),'PUBLIC_LEGACY_MARKER');if(kind==='unknown')assert.ok(old.objectStoreNames.contains('old-private-history'));old.close();
 }
});
test('version change closes stores and notifies authorizer/page before further signing or broadcast claims',async t=>{
 const f=await setup(t),row=await f.reserve();let changed=0;f.store.subscribe(()=>changed++);
 const next=await request(f.factory.open(VAULT_DB_NAME,VAULT_DB_VERSION+1));next.close();assert.equal(changed,1);
 await assert.rejects(f.store.claimSigning(row.id,f.scope(1),{expectedReviewHash:reviewFingerprint(row)}),e=>e.code==='TRANSFER_STORAGE_UNAVAILABLE');
});
test('modified review with same id/head cannot replace the exact human-rendered plan at claim',async t=>{
 const f=await setup(t),row=await f.reserve();await assert.rejects(f.store.claimSigning(row.id,f.scope(1),{expectedReviewHash:'0x'+'f'.repeat(64)}),e=>e.code==='TRANSFER_REVIEW_CHANGED');assert.equal((await f.store.get(row.id,A)).state,'review');
});
