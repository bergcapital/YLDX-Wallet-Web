// SPDX-License-Identifier: Apache-2.0
// Bounded public values shared by the local transfer stores and transports.
import {validateEthereumTransferPlan} from './ethereum-transfer-domain.mjs';
import {keccak_256} from './vendor-wallet/crypto-bundle.mjs';

export class TransferFlowError extends Error {
  constructor(code) { super(code); this.name = 'TransferFlowError'; this.code = code; }
}
export const fail = code => { throw new TransferFlowError(code); };
export function exact(value, keys, code = 'TRANSFER_RECORD') {
  try {
    if (!value || typeof value !== 'object' || Array.isArray(value) ||
        ![Object.prototype, null].includes(Object.getPrototypeOf(value))) fail(code);
    const descriptors = Object.getOwnPropertyDescriptors(value), names = Reflect.ownKeys(descriptors);
    if (names.length !== keys.length || names.some(k => typeof k !== 'string' ||
        !keys.includes(k) || !Object.hasOwn(descriptors[k], 'value') || !descriptors[k].enumerable)) fail(code);
    return Object.fromEntries(keys.map(k => [k, descriptors[k].value]));
  } catch { fail(code); }
}
export function profile(value) {
  if (typeof value !== 'string' || !/^(?:browser-v1|wa_[A-Za-z0-9_-]{32})(?![\s\S])/.test(value)) fail('TRANSFER_PROFILE');
  return value;
}
export function identifier(value) {
  if (typeof value !== 'string' || !/^[a-f0-9]{32}$/.test(value)) fail('TRANSFER_ID');
  return value;
}
export function hash(value) {
  if (typeof value !== 'string' || !/^0x[0-9a-f]{64}$/.test(value) || /^0x0+$/.test(value)) fail('TRANSFER_HASH');
  return value;
}
export function milliseconds(value) {
  if (!Number.isSafeInteger(value) || value < 0 || Object.is(value, -0)) fail('TRANSFER_CLOCK');
  return value;
}
export function clockStamp({wallNow, monotonicNow}) {
  return Object.freeze({wall: milliseconds(wallNow()), mono: milliseconds(Math.floor(monotonicNow()))});
}
export function freshClock(anchor, stamp, ttl = 60000) {
  const a = exact(anchor, ['wall', 'mono']), s = exact(stamp, ['wall', 'mono']);
  for (const n of [a.wall, a.mono, s.wall, s.mono]) milliseconds(n);
  const wall = s.wall - a.wall, mono = s.mono - a.mono;
  if (wall < 0 || mono < 0 || wall >= ttl || mono >= ttl || Math.abs(wall - mono) > 1000) fail('TRANSFER_EXPIRED');
  return true;
}
export function planSnapshot(value) {
  // Descriptor reads never invoke accessors even when validating persisted input.
  const own = (key) => {
    const d = Object.getOwnPropertyDescriptor(value ?? {}, key);
    if (!d || !Object.hasOwn(d, 'value')) fail('TRANSFER_PLAN');
    return d.value;
  };
  return validateEthereumTransferPlan(value, {nowMs: own('observedAtMs'), profileId: own('profileId'), from: own('from')});
}
export function hexQuantity(value) {
  if (typeof value !== 'string' || value.length > 66 || !/^0x(?:0|[1-9a-f][0-9a-f]*)(?![\s\S])/.test(value)) fail('TRANSFER_RPC_QUANTITY');
  return BigInt(value);
}
export const toHex = n => '0x' + BigInt(n).toString(16);
export const clone = value => JSON.parse(JSON.stringify(value));
export function reviewFingerprint(input) {
  const keys = ['id', 'profileId', 'vaultRevision', 'plan', 'anchor'], values = {};
  for (const key of keys) {const d = Object.getOwnPropertyDescriptor(input ?? {}, key); if (!d || !Object.hasOwn(d, 'value')) fail('TRANSFER_REVIEW'); values[key] = d.value;}
  identifier(values.id); profile(values.profileId); identifier(values.vaultRevision);
  const p = planSnapshot(values.plan), a = exact(values.anchor, ['wall', 'mono']);
  milliseconds(a.wall); milliseconds(a.mono); if (p.profileId !== values.profileId || p.observedAtMs !== a.wall) fail('TRANSFER_REVIEW');
  const bytes = new TextEncoder().encode(JSON.stringify(['yldx.ethereum-review.v1', values.id, values.profileId, values.vaultRevision, p, a]));
  return '0x' + Array.from(keccak_256(bytes), n => n.toString(16).padStart(2, '0')).join('');
}
export function strictTransferJson(text, maxBytes = 1048576) {
  if (typeof text !== 'string' || new TextEncoder().encode(text).length > maxBytes) fail('TRANSFER_JSON');
  let at = 0, containers = 0;
  const ws = () => {while (/[\x20\t\r\n]/.test(text[at] ?? '!')) at++;};
  function string() {
    const start = at++;
    for (; at < text.length; at++) {
      if (text[at] === '\\') {at++; continue;}
      if (text[at] === '"') {
        at++; const value = JSON.parse(text.slice(start, at));
        for (const char of value) {const n = char.codePointAt(0); if (n >= 0xd800 && n <= 0xdfff) fail('TRANSFER_JSON');}
        return value;
      }
    }
    fail('TRANSFER_JSON');
  }
  function value(depth) {
    if (depth > 16) fail('TRANSFER_JSON'); ws(); const ch = text[at];
    if (ch === '"') {string(); return;}
    if (ch === '{' || ch === '[') {
      if (++containers > 20000) fail('TRANSFER_JSON'); at++; ws(); const end = ch === '{' ? '}' : ']', seen = new Set();
      if (text[at] === end) {at++; return;}
      for (;;) {
        if (ch === '{') {
          if (text[at] !== '"') fail('TRANSFER_JSON'); const key = string();
          if (seen.has(key) || ['__proto__', 'prototype', 'constructor'].includes(key)) fail('TRANSFER_JSON'); seen.add(key); ws(); if (text[at++] !== ':') fail('TRANSFER_JSON');
        }
        value(depth + 1); ws(); if (text[at] === end) {at++; return;} if (text[at++] !== ',') fail('TRANSFER_JSON'); ws();
      }
    }
    const start = at; while (at < text.length && !/[\x20\t\r\n,}\]]/.test(text[at])) at++;
    if (at === start) fail('TRANSFER_JSON'); JSON.parse(text.slice(start, at));
  }
  try {value(0); ws(); if (at !== text.length) fail('TRANSFER_JSON'); return JSON.parse(text);}
  catch {fail('TRANSFER_JSON');}
}
