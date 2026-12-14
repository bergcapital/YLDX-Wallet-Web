// SPDX-License-Identifier: Apache-2.0
// One-tab, short-lived spend authorization. At-rest encryption, NOT an origin boundary.
import {exact, fail, identifier, hash, milliseconds, profile, reviewFingerprint} from './ethereum-transfer-values.mjs';
import {envelopeSnapshot} from './ethereum-transfer-store.mjs';
import {signedTransferMatchesPlan} from './ethereum-signed-transfer.mjs';
export const TRANSFER_HANDOFF_KEY = 'yldx:ethereum-transfer:handoff:v1';
const hex = b => Array.from(b, n => n.toString(16).padStart(2, '0')).join('');
const bytes = s => Uint8Array.from(s.match(/../g), p => parseInt(p, 16));
const keyBytes = s => {if (typeof s !== 'string' || !/^[0-9a-f]{64}$/.test(s)) fail('TRANSFER_HANDOFF'); return bytes(s);};
const aad = (row, signedHash) => new TextEncoder().encode(JSON.stringify(['yldx.transfer-handoff.v1', reviewFingerprint(row), hash(signedHash)]));
export async function sealTransferHandoff(row, signed) {
  const tx = signedTransferMatchesPlan(signed, row.plan), key = new Uint8Array(32), iv = new Uint8Array(12); let plain;
  try {
    globalThis.crypto.getRandomValues(key); globalThis.crypto.getRandomValues(iv);
    const cryptoKey = await globalThis.crypto.subtle.importKey('raw', key, 'AES-GCM', false, ['encrypt']);
    plain = new TextEncoder().encode(tx.rawTransaction);
    const ciphertext = new Uint8Array(await globalThis.crypto.subtle.encrypt({name: 'AES-GCM', iv, additionalData: aad(row, tx.hash), tagLength: 128}, cryptoKey, plain));
    return Object.freeze({key: hex(key), hash: tx.hash, envelope: Object.freeze({version: 1, iv: hex(iv), ciphertext: hex(ciphertext)})});
  } catch {fail('TRANSFER_HANDOFF');}
  finally {key.fill(0); iv.fill(0); plain?.fill(0);}
}
export async function openTransferHandoff(row, keyText) {
  let key, plain;
  try {
    key = keyBytes(keyText); const envelope = envelopeSnapshot(row.envelope);
    const cryptoKey = await globalThis.crypto.subtle.importKey('raw', key, 'AES-GCM', false, ['decrypt']);
    plain = new Uint8Array(await globalThis.crypto.subtle.decrypt({name: 'AES-GCM', iv: bytes(envelope.iv), additionalData: aad(row, row.hash), tagLength: 128}, cryptoKey, bytes(envelope.ciphertext)));
    const rawTransaction = new TextDecoder('utf-8', {fatal: true}).decode(plain);
    const tx = signedTransferMatchesPlan({rawTransaction, hash: row.hash, from: row.plan.from}, row.plan);
    return Object.freeze({rawTransaction: tx.rawTransaction, hash: tx.hash, from: tx.from});
  } catch {fail('TRANSFER_HANDOFF');}
  finally {key?.fill(0); plain?.fill(0);}
}
export function putTransferHandoff(win, row, key, now) {
  identifier(row.id); profile(row.profileId); identifier(row.vaultRevision); hash(row.hash); keyBytes(key).fill(0); milliseconds(now);
  const ticket = {version: 1, id: row.id, profileId: row.profileId, vaultRevision: row.vaultRevision, reviewHash: reviewFingerprint(row), hash: row.hash, key, createdAt: now};
  try {win.sessionStorage.setItem(TRANSFER_HANDOFF_KEY, JSON.stringify(ticket));} catch {fail('TRANSFER_HANDOFF');}
}
export function takeTransferHandoff(win, row, now) {
  let raw;
  try {raw = win.sessionStorage.getItem(TRANSFER_HANDOFF_KEY); win.sessionStorage.removeItem(TRANSFER_HANDOFF_KEY);} catch {fail('TRANSFER_HANDOFF');}
  try {
    if (typeof raw !== 'string' || raw.length > 1024) fail('TRANSFER_HANDOFF');
    const v = exact(JSON.parse(raw), ['version', 'id', 'profileId', 'vaultRevision', 'reviewHash', 'hash', 'key', 'createdAt']);
    milliseconds(now); milliseconds(v.createdAt);
    if (v.version !== 1 || v.id !== row.id || v.profileId !== row.profileId || v.vaultRevision !== row.vaultRevision ||
        v.reviewHash !== reviewFingerprint(row) || v.hash !== row.hash || v.createdAt > now || now - v.createdAt >= 60000) fail('TRANSFER_HANDOFF');
    keyBytes(v.key).fill(0); return v.key;
  } catch {fail('TRANSFER_HANDOFF');}
}
export function clearTransferHandoff(win) {try {win.sessionStorage.removeItem(TRANSFER_HANDOFF_KEY);} catch {}}
