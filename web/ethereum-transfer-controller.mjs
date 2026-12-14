// SPDX-License-Identifier: Apache-2.0
// Public-side state machine. A signature is a spend authorization, never payment.
import {fail, profile, identifier, reviewFingerprint, freshClock, exact} from './ethereum-transfer-values.mjs';
import {openTransferHandoff} from './ethereum-transfer-handoff.mjs';
import {signedTransferMatchesPlan} from './ethereum-signed-transfer.mjs';
import {transferAttemptSnapshot} from './ethereum-transfer-store.mjs';
export function createEthereumTransferController({store, rpc, profileId, stamp, onChange = () => {}, openHandoff = openTransferHandoff} = {}) {
  profile(profileId); let epoch = 0, closed = false, flight = null, signed = null;
  let state = Object.freeze({phase: 'checking', receiver: null, attempt: null, history: Object.freeze([]), error: null, busy: true});
  const emit = (next, verifiedAttempt = null) => {
    let history = [...(next.history ?? [])];
    if (verifiedAttempt !== null) {
      const row = transferAttemptSnapshot(verifiedAttempt), previous = history.find(value => value.id === row.id);
      if (row.profileId !== profileId || previous && reviewFingerprint(previous) !== reviewFingerprint(row)) fail('TRANSFER_REVIEW_CHANGED');
      history = previous ? history.map(value => value.id === row.id ? row : value) : [row, ...history];
      history.sort((a, b) => b.createdAt - a.createdAt);
    }
    state = Object.freeze({...next, history: Object.freeze(history.slice(0, 64))}); try {onChange(state);} catch {}
  };
  const scope = row => ({profileId, vaultRevision: row.vaultRevision, from: row.plan.from, stamp: stamp()});
  const current = n => !closed && epoch === n && !flight?.signal.aborted;
  const check = n => {if (!current(n)) fail('TRANSFER_CANCELLED');};
  function begin() {if (closed || state.busy) fail('TRANSFER_BUSY'); const n = ++epoch; flight?.abort(); flight = new AbortController(); return {n, signal: flight.signal};}
  async function unknown(row) {if (row && !['success', 'reverted', 'cancelled'].includes(row.state)) try {return await store.unknown(row.id, scope(row));} catch {} return null;}
  async function hydrate(id = null) {
    if (closed) return; const n = ++epoch; flight?.abort(); flight = new AbortController(); signed = null;
    emit({...state, phase: 'checking', attempt: null, error: null, busy: true});
    try {const receiver = await store.receiver(profileId, {signal: flight.signal}); check(n);
      const history = await store.list(profileId, {signal: flight.signal}); check(n);
      const attempt = id === null ? null : await store.get(identifier(id), profileId, {signal: flight.signal}); check(n);
      emit({phase: attempt ? 'attempt' : receiver ? 'ready' : 'no-receiver', receiver, attempt, history, error: null, busy: false}, attempt);
    } catch {if (current(n)) emit({...state, phase: 'unavailable', busy: false, error: 'TRANSFER_STORAGE_UNAVAILABLE'});}
  }
  async function prepare(input) {
    input = exact(input, ['to', 'amountEth']);
    const {n, signal} = begin(); let row = null; emit({...state, phase: 'preparing', attempt: null, error: null, busy: true});
    try {
      const receiver = await store.receiver(profileId, {signal}); check(n); if (!receiver) fail('TRANSFER_RECEIVER');
      const observed = await rpc.observe({profileId, from: receiver.address, to: input.to, amountEth: input.amountEth}, {signal}); check(n);
      row = await store.reserve({...observed, vaultRevision: receiver.revision, stamp: stamp()}, {signal}); check(n);
      const saved = await store.get(row.id, profileId, {signal}); check(n);
      if (!saved || saved.state !== 'review' || reviewFingerprint(saved) !== reviewFingerprint(row)) fail('TRANSFER_SAVE_UNVERIFIED');
      emit({...state, receiver, attempt: saved, phase: 'attempt', error: null, busy: false}, saved); return saved;
    } catch (e) {
      let cancelled = null; if (row) try {cancelled = await store.cancel(row.id, scope(row));} catch {}
      if (current(n)) emit({...state, phase: 'ready', attempt: null, error: e?.code ?? 'TRANSFER_PREPARE_FAILED', busy: false}, cancelled); return null;
    }
  }
  async function acceptHandoff(id, key) {
    const {n, signal} = begin(); let row; emit({...state, phase: 'loading-signed', error: null, busy: true});
    try {
      row = await store.get(id, profileId, {signal}); check(n); if (!row || row.state !== 'signed') fail('TRANSFER_STATE');
      freshClock(row.anchor, stamp()); const value = await openHandoff(row, key); key = ''; check(n);
      signedTransferMatchesPlan(value, row.plan); const saved = await store.get(id, profileId, {signal}); check(n);
      if (!saved || saved.state !== 'signed' || saved.hash !== row.hash || reviewFingerprint(saved) !== reviewFingerprint(row) || JSON.stringify(saved.envelope) !== JSON.stringify(row.envelope)) fail('TRANSFER_REVIEW_CHANGED');
      freshClock(saved.anchor, stamp()); signed = value; emit({...state, phase: 'signed-ready', attempt: saved, error: null, busy: false}, saved); return true;
    } catch {signed = null; const saved = await unknown(row); if (current(n)) emit({...state, phase: 'attempt', attempt: saved ?? (row ? {...row, state: 'unknown', envelope: null} : null), error: 'TRANSFER_SIGNING_UNKNOWN', busy: false}, saved); return false;}
    finally {key = '';}
  }
  async function broadcast() {
    if (!signed || state.phase !== 'signed-ready') fail('TRANSFER_CONSENT');
    const {n, signal} = begin(), row = state.attempt; let value = signed; signed = null;
    emit({...state, phase: 'broadcasting', error: null, busy: true});
    try {
      signedTransferMatchesPlan(value, row.plan); await rpc.recheck(row.plan, row.anchor, {signal}); check(n);
      const claimed = await store.claimBroadcast(row.id, scope(row), {signal, expectedReviewHash: reviewFingerprint(row)}); check(n);
      signedTransferMatchesPlan(value, claimed.plan);
      emit({...state, attempt: claimed}, claimed); check(n);
      await rpc.broadcast(value, claimed.plan, {signal}); value = null; check(n);
      const pending = await store.acknowledge(row.id, scope(row)); check(n);
      emit({...state, phase: 'attempt', attempt: pending, error: null, busy: false}, pending); return true;
    } catch {value = null; const saved = await unknown(row); if (current(n)) emit({...state, phase: 'attempt', attempt: saved ?? {...row, state: 'unknown', envelope: null}, error: 'TRANSFER_BROADCAST_UNKNOWN', busy: false}, saved); return false;}
    finally {value = null;}
  }
  async function reconcile(id) {
    const {n, signal} = begin(); emit({...state, phase: 'reconciling', error: null, busy: true}); let row;
    try {row = await store.get(id, profileId, {signal}); check(n); if (!row?.hash) fail('TRANSFER_RECEIPT');
      const outcome = await rpc.reconcile(row.plan, row.hash, {signal}); check(n);
      const saved = await store.reconcile(id, scope(row), outcome); check(n); emit({...state, phase: 'attempt', attempt: saved, busy: false, error: null}, saved); return saved;
    } catch {const saved = row && !['success', 'reverted'].includes(row.state) ? await unknown(row) : row ?? null; if (current(n)) emit({...state, phase: 'attempt', attempt: saved ?? (row ? {...row, state: 'unknown'} : null), busy: false, error: 'TRANSFER_RECONCILE_UNKNOWN'}, saved); return null;}
  }
  async function cancelReview() {
    const {n} = begin(), row = state.attempt; signed = null;
    emit({...state, busy: true});
    try {if (!row) fail('TRANSFER_STATE'); const saved = row.state === 'review' ? await store.cancel(row.id, scope(row)) : await unknown(row); check(n); emit({...state, attempt: null, phase: 'ready', error: null, busy: false}, saved);}
    catch {if (current(n)) emit({...state, phase: 'unavailable', error: 'TRANSFER_SIGNING_UNKNOWN', busy: false});}
  }
  function suspend() {if (closed) return; const row = state.attempt, n = ++epoch; flight?.abort(); signed = null; emit({...state, phase: 'suspended', attempt: null, error: null, busy: false});
    if (row && row.state !== 'review') void unknown(row).then(saved => {if (saved && !closed && epoch === n) emit({...state}, saved);}).catch(() => {});
  }
  const unsubscribe = store.subscribe?.(suspend);
  return Object.freeze({snapshot: () => state, hydrate, prepare, acceptHandoff, broadcast, reconcile, cancelReview, suspend,
    dispose() {suspend(); closed = true; epoch++; unsubscribe?.(); signed = null;}});
}
