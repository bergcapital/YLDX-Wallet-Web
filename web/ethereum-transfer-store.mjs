// SPDX-License-Identifier: Apache-2.0
// Dedicated spend-authorization journal. No mnemonic, password or raw tx storage.
import {VAULT_DB_NAME, VAULT_DB_VERSION, upgradeVaultDatabase, verifyVaultDatabase} from './vault-database.mjs';
import {normalizeEthereumTransferAddress, validateEthereumTransferPlan} from './ethereum-transfer-domain.mjs';
import {exact, fail, profile, identifier, hash, milliseconds, freshClock, planSnapshot, clone, TransferFlowError, reviewFingerprint} from './ethereum-transfer-values.mjs';
const STATES = new Set(['review', 'signing', 'signed', 'broadcasting', 'pending', 'unknown', 'success', 'reverted', 'cancelled']);
const terminal = s => ['success', 'reverted', 'cancelled'].includes(s);
const STORES = ['heads', 'receivers', 'transferAttempts', 'transferLocks'];
const randomId = () => {const a = new Uint8Array(16); globalThis.crypto.getRandomValues(a); return Array.from(a, n => n.toString(16).padStart(2, '0')).join('');};
export function envelopeSnapshot(value) {
  const e = exact(value, ['version', 'iv', 'ciphertext']);
  if (e.version !== 1 || typeof e.iv !== 'string' || !/^[0-9a-f]{24}$/.test(e.iv) ||
      typeof e.ciphertext !== 'string' || e.ciphertext.length < 64 || e.ciphertext.length > 4200 ||
      !/^(?:[0-9a-f]{2})+$/.test(e.ciphertext)) fail('TRANSFER_ENVELOPE');
  return Object.freeze(e);
}
function receiverSnapshot(value) {
  const r = exact(value, ['version', 'profileId', 'revision', 'chainId', 'address']);
  if (r.version !== 1 || r.chainId !== 1 || normalizeEthereumTransferAddress(r.address) !== r.address) fail('TRANSFER_RECEIVER');
  profile(r.profileId); identifier(r.revision); return Object.freeze(r);
}
export function transferAttemptSnapshot(value) {
  const r = exact(value, ['version', 'id', 'profileId', 'vaultRevision', 'plan', 'anchor', 'state', 'hash', 'envelope', 'broadcastClaimed', 'createdAt', 'updatedAt', 'receipt']);
  if (r.version !== 1 || !STATES.has(r.state) || typeof r.broadcastClaimed !== 'boolean') fail('TRANSFER_JOURNAL_RECORD');
  identifier(r.id); profile(r.profileId); identifier(r.vaultRevision);
  const plan = planSnapshot(r.plan), anchor = exact(r.anchor, ['wall', 'mono']);
  milliseconds(anchor.wall); milliseconds(anchor.mono); milliseconds(r.createdAt); milliseconds(r.updatedAt);
  if (plan.profileId !== r.profileId || anchor.wall !== plan.observedAtMs || r.createdAt !== plan.observedAtMs || r.updatedAt < r.createdAt) fail('TRANSFER_JOURNAL_RECORD');
  if (r.hash !== null) hash(r.hash);
  if (r.envelope !== null) envelopeSnapshot(r.envelope);
  if (['signed', 'broadcasting', 'pending', 'success', 'reverted'].includes(r.state) && r.hash === null ||
      r.state === 'signed' && r.envelope === null || ['broadcasting', 'pending', 'success', 'reverted'].includes(r.state) && !r.broadcastClaimed ||
      ['review', 'signing', 'cancelled'].includes(r.state) && (r.hash !== null || r.envelope !== null || r.broadcastClaimed)) fail('TRANSFER_JOURNAL_RECORD');
  const receipt = r.receipt === null ? null : validateReceipt(r.receipt, r);
  if (['success', 'reverted'].includes(r.state) && receipt === null || receipt !== null && receipt.status !== r.state) fail('TRANSFER_JOURNAL_RECORD');
  return Object.freeze({...r, plan, anchor: Object.freeze(anchor), envelope: r.envelope === null ? null : envelopeSnapshot(r.envelope), receipt});
}
function validateReceipt(value, row) {
  const r = exact(value, ['status', 'hash', 'blockNumber', 'blockHash', 'finalizedBlockNumber', 'finalizedBlockHash', 'gasUsed', 'effectiveGasPrice']);
  const integer = v => {if (typeof v !== 'string' || v.length > 78 || !/^(?:0|[1-9][0-9]*)(?![\s\S])/.test(v) || BigInt(v) >= 1n << 256n) fail('TRANSFER_RECEIPT'); return BigInt(v);};
  if (!['success', 'reverted'].includes(r.status) || hash(r.hash) !== row.hash ||
      integer(r.finalizedBlockNumber) < integer(r.blockNumber) || integer(r.gasUsed) < 21000n ||
      integer(r.gasUsed) > BigInt(row.plan.gasLimit) || integer(r.effectiveGasPrice) === 0n || integer(r.effectiveGasPrice) > BigInt(row.plan.maxFeePerGas)) fail('TRANSFER_RECEIPT');
  hash(r.blockHash); hash(r.finalizedBlockHash);
  if (r.finalizedBlockNumber === r.blockNumber && r.finalizedBlockHash !== r.blockHash) fail('TRANSFER_RECEIPT');
  return Object.freeze(r);
}
const lockKey = row => [1, row.plan.from.toLowerCase(), row.plan.nonce];

export function createEthereumTransferStore(indexedDB) {
  let opening = null, closed = false; const listeners = new Set();
  async function db() {
    if (closed || !indexedDB?.open) fail('TRANSFER_STORAGE_UNAVAILABLE');
    if (opening) return opening;
    opening = new Promise((resolve, reject) => {
      let request, failed = false;
      const timer = setTimeout(() => {failed = true; reject(new TransferFlowError('TRANSFER_STORAGE_UNAVAILABLE'));}, 4000);
      try {request = indexedDB.open(VAULT_DB_NAME, VAULT_DB_VERSION);} catch {clearTimeout(timer); reject(new TransferFlowError('TRANSFER_STORAGE_UNAVAILABLE')); return;}
      request.onupgradeneeded = () => {try {if (failed || closed) throw 0; upgradeVaultDatabase(request.result, request.transaction);} catch {request.transaction.abort();}};
      request.onblocked = request.onerror = () => {clearTimeout(timer); failed = true; reject(new TransferFlowError('TRANSFER_STORAGE_UNAVAILABLE'));};
      request.onsuccess = () => {
        clearTimeout(timer); const d = request.result;
        try {verifyVaultDatabase(d); if (closed || failed) throw 0; d.onversionchange = () => {closed = true; d.close(); for (const listener of listeners) try {listener();} catch {}}; resolve(d);}
        catch {d.close(); reject(new TransferFlowError('TRANSFER_STORAGE_UNAVAILABLE'));}
      };
    });
    return opening;
  }
  async function run(write, signal, body) {
    if (signal?.aborted) fail('TRANSFER_CANCELLED'); const d = await db(); if (signal?.aborted) fail('TRANSFER_CANCELLED');
    return new Promise((resolve, reject) => {
      let tx, result = null, error = null;
      try {tx = d.transaction(STORES, write ? 'readwrite' : 'readonly', {durability: 'strict'});} catch {reject(new TransferFlowError('TRANSFER_STORAGE_UNAVAILABLE')); return;}
      const abort = code => {error = new TransferFlowError(code); try {tx.abort();} catch {}};
      const cancel = () => abort('TRANSFER_CANCELLED'); signal?.addEventListener('abort', cancel, {once: true});
      const end = () => signal?.removeEventListener('abort', cancel);
      tx.onabort = () => {end(); reject(error ?? new TransferFlowError('TRANSFER_STORAGE_UNAVAILABLE'));};
      tx.onerror = () => {}; tx.oncomplete = () => {end(); resolve(result);};
      const get = (name, key, next) => {
        const request = tx.objectStore(name).get(key);
        request.onsuccess = () => {try {next(request.result ?? null);} catch (e) {abort(e instanceof TransferFlowError ? e.code : 'TRANSFER_STORAGE_UNAVAILABLE');}};
      };
      const save = row => {transferAttemptSnapshot(row); tx.objectStore('transferAttempts').put(clone(row), row.id); result = transferAttemptSnapshot(row);};
      try {body({tx, get, save, result: value => {result = value;}, abort});} catch (e) {abort(e instanceof TransferFlowError ? e.code : 'TRANSFER_STORAGE_UNAVAILABLE');}
    });
  }
  function scope(value) {
    const s = exact(value, ['profileId', 'vaultRevision', 'from', 'stamp']); profile(s.profileId); identifier(s.vaultRevision);
    if (normalizeEthereumTransferAddress(s.from) !== s.from) fail('TRANSFER_SCOPE');
    const stamp = exact(s.stamp, ['wall', 'mono']); milliseconds(stamp.wall); milliseconds(stamp.mono);
    return {...s, stamp};
  }
  async function mutate(id, input, allowed, change, {signal, requireHead = true, requireFresh = true, expectedReviewHash = null} = {}) {
    identifier(id); const s = scope(input);
    return run(true, signal, ({get, tx, save}) => get('transferAttempts', id, value => {
      const row = transferAttemptSnapshot(value);
      if (row.profileId !== s.profileId || row.vaultRevision !== s.vaultRevision || row.plan.from !== s.from || !allowed.includes(row.state)) fail('TRANSFER_STATE');
      if (expectedReviewHash !== null && reviewFingerprint(row) !== hash(expectedReviewHash)) fail('TRANSFER_REVIEW_CHANGED');
      if (requireFresh) {freshClock(row.anchor, s.stamp); validateEthereumTransferPlan(row.plan, {nowMs: s.stamp.wall, profileId: row.profileId, from: s.from});}
      const update = () => get('transferLocks', lockKey(row), lock => {
        if (lock !== row.id) fail('TRANSFER_RESERVATION');
        change(row, tx, save, s.stamp);
      });
      if (requireHead) get('heads', row.profileId, revision => {if (revision !== row.vaultRevision) fail('TRANSFER_VAULT_CHANGED'); update();}); else update();
    }));
  }
  return Object.freeze({
    publishReceiver(input, {signal} = {}) {
      const row = receiverSnapshot(input);
      return run(true, signal, ({get, tx, result}) => get('heads', row.profileId, revision => {
        if (revision !== row.revision) fail('TRANSFER_VAULT_CHANGED'); tx.objectStore('receivers').put(clone(row), row.profileId); result(row);
      }));
    },
    receiver(owner, {signal} = {}) {
      profile(owner); return run(false, signal, ({get, result}) => get('heads', owner, revision => get('receivers', owner, value => {
        if (revision !== null) identifier(revision);
        if (value === null) {result(null); return;}
        const row = receiverSnapshot(value); if (row.profileId !== owner || row.revision !== revision) fail('TRANSFER_VAULT_CHANGED'); result(row);
      })));
    },
    reserve(input, {signal} = {}) {
      const v = exact(input, ['plan', 'vaultRevision', 'anchor', 'stamp']), plan = planSnapshot(v.plan), revision = identifier(v.vaultRevision);
      const anchor = exact(v.anchor, ['wall', 'mono']), stamp = exact(v.stamp, ['wall', 'mono']);
      freshClock(anchor, stamp); if (anchor.wall !== plan.observedAtMs) fail('TRANSFER_CLOCK');
      validateEthereumTransferPlan(plan, {nowMs: stamp.wall, profileId: plan.profileId, from: plan.from});
      const row = transferAttemptSnapshot({version: 1, id: randomId(), profileId: plan.profileId, vaultRevision: revision, plan,
        anchor, state: 'review', hash: null, envelope: null, broadcastClaimed: false,
        createdAt: plan.observedAtMs, updatedAt: stamp.wall, receipt: null});
      return run(true, signal, ({get, tx, result, abort}) => get('heads', row.profileId, head => {
        if (head !== revision) fail('TRANSFER_VAULT_CHANGED');
        get('receivers', row.profileId, receiver => {const r = receiverSnapshot(receiver); if (r.revision !== head || r.address !== row.plan.from) fail('TRANSFER_RECEIVER');
          get('transferLocks', lockKey(row), lock => {
            if (lock !== null) fail('TRANSFER_NONCE_RESERVED');
            const count = tx.objectStore('transferAttempts').count(); count.onsuccess = () => {
              try {if (count.result >= 4096) fail('TRANSFER_HISTORY_FULL'); tx.objectStore('transferLocks').add(row.id, lockKey(row)); tx.objectStore('transferAttempts').add(clone(row), row.id); result(row);}
              catch (e) {abort(e instanceof TransferFlowError ? e.code : 'TRANSFER_STORAGE_UNAVAILABLE');}
            };
          });
        });
      }));
    },
    get(id, owner, {signal} = {}) {
      identifier(id); profile(owner); return run(false, signal, ({get, result}) => get('transferAttempts', id, value => {
        if (value === null) {result(null); return;} const row = transferAttemptSnapshot(value); if (row.profileId !== owner) fail('TRANSFER_SCOPE'); result(row);
      }));
    },
    list(owner, {signal} = {}) {
      profile(owner); return run(false, signal, ({tx, result, abort}) => {
        const request = tx.objectStore('transferAttempts').getAll(undefined, 4097); request.onsuccess = () => {
          try {if (!Array.isArray(request.result) || request.result.length > 4096) fail('TRANSFER_HISTORY_FULL');
            result(Object.freeze(request.result.map(transferAttemptSnapshot).filter(r => r.profileId === owner).sort((a, b) => b.createdAt - a.createdAt).slice(0, 64)));
          } catch {abort('TRANSFER_JOURNAL_RECORD');}
        };
      });
    },
    claimSigning: (id, s, options) => {if (!options?.expectedReviewHash) fail('TRANSFER_REVIEW_CHANGED'); return mutate(id, s, ['review'], (r, _tx, save, t) => save({...r, state: 'signing', updatedAt: t.wall}), options);},
    saveSigned(id, s, signedHash, envelope, options) {
      hash(signedHash); const e = envelopeSnapshot(envelope);
      return mutate(id, s, ['signing'], (r, _tx, save, t) => save({...r, state: 'signed', hash: signedHash, envelope: e, updatedAt: t.wall}), options);
    },
    claimBroadcast: (id, s, options) => {if (!options?.expectedReviewHash) fail('TRANSFER_REVIEW_CHANGED'); return mutate(id, s, ['signed'], (r, _tx, save, t) => {
      if (r.broadcastClaimed) fail('TRANSFER_ALREADY_BROADCAST'); save({...r, state: 'broadcasting', broadcastClaimed: true, envelope: null, updatedAt: t.wall});
    }, options);},
    acknowledge: (id, s, options) => mutate(id, s, ['broadcasting'], (r, _tx, save, t) => save({...r, state: 'pending', updatedAt: Math.max(t.wall, r.updatedAt)}), {...options, requireFresh: false, requireHead: false}),
    unknown: (id, s, options) => mutate(id, s, ['review', 'signing', 'signed', 'broadcasting', 'pending', 'unknown'], (r, _tx, save, t) => save({...r, state: 'unknown', envelope: null, updatedAt: Math.max(t.wall, r.updatedAt)}), {...options, requireFresh: false, requireHead: false}),
    cancel: (id, s, options) => mutate(id, s, ['review'], (r, tx, save, t) => {tx.objectStore('transferLocks').delete(lockKey(r)); save({...r, state: 'cancelled', updatedAt: Math.max(t.wall, r.updatedAt)});}, {...options, requireFresh: false, requireHead: false}),
    reconcile(id, s, outcome, options) {
      return mutate(id, s, ['broadcasting', 'pending', 'unknown'], (r, _tx, save, t) => {
        if (r.hash === null || outcome.hash !== r.hash) fail('TRANSFER_RECEIPT');
        if (['success', 'reverted'].includes(outcome.status)) save({...r, state: outcome.status, broadcastClaimed: true, envelope: null, receipt: validateReceipt(outcome, r), updatedAt: Math.max(t.wall, r.updatedAt)});
        else if (['pending', 'unknown'].includes(outcome.status) && Object.keys(outcome).sort().join('|') === 'hash|status') save({...r, state: outcome.status, broadcastClaimed: r.broadcastClaimed || outcome.status === 'pending', envelope: null, updatedAt: Math.max(t.wall, r.updatedAt)});
        else fail('TRANSFER_RECEIPT');
      }, {...options, requireFresh: false, requireHead: false});
    },
    subscribe(listener) {if (typeof listener !== 'function') fail('TRANSFER_ARGUMENT'); listeners.add(listener); return () => listeners.delete(listener);},
    async close() {closed = true; listeners.clear(); try {(await opening)?.close();} catch {}}
  });
}
