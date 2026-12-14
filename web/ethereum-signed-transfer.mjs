// SPDX-License-Identifier: Apache-2.0
// Canonical EIP1559 native-ETH decoder; never accepts calldata or approvals.
import {keccak_256, secp256k1} from './vendor-wallet/crypto-bundle.mjs';
import {normalizeEthereumTransferAddress, ETHEREUM_TRANSFER_POLICY} from './ethereum-transfer-domain.mjs';
import {fail, exact, planSnapshot} from './ethereum-transfer-values.mjs';
const hex = b => Array.from(b, n => n.toString(16).padStart(2, '0')).join('');
const join = parts => {const a = new Uint8Array(parts.reduce((n, p) => n + p.length, 0)); let at = 0; for (const p of parts) {a.set(p, at); at += p.length;} return a;};
const integerBytes = n => n === 0n ? new Uint8Array() : Uint8Array.from((n.toString(16).length % 2 ? '0' : '') .concat(n.toString(16)).match(/../g), p => parseInt(p, 16));
function bytesRlp(b) {
  if (b.length === 1 && b[0] < 128) return b;
  if (b.length < 56) return join([Uint8Array.of(128 + b.length), b]);
  const l = integerBytes(BigInt(b.length)); return join([Uint8Array.of(183 + l.length), l, b]);
}
function listRlp(fields) {const body = join(fields), l = integerBytes(BigInt(body.length)); return body.length < 56 ? join([Uint8Array.of(192 + body.length), body]) : join([Uint8Array.of(247 + l.length), l, body]);}
function parse(bytes, start, end) {
  if (start >= end) fail('TRANSFER_SIGNED_BYTES');
  const p = bytes[start]; let at = start + 1, size, list = false;
  if (p < 128) return {value: bytes.slice(start, start + 1), end: at};
  if (p < 184) size = p - 128;
  else if (p < 192) {
    const n = p - 183; if (n > 2 || at + n > end || bytes[at] === 0) fail('TRANSFER_SIGNED_BYTES');
    size = 0; for (let i = 0; i < n; i++) size = size * 256 + bytes[at++];
    if (size < 56) fail('TRANSFER_SIGNED_BYTES');
  } else if (p < 248) {list = true; size = p - 192;}
  else {
    list = true; const n = p - 247; if (n > 2 || at + n > end || bytes[at] === 0) fail('TRANSFER_SIGNED_BYTES');
    size = 0; for (let i = 0; i < n; i++) size = size * 256 + bytes[at++];
    if (size < 56) fail('TRANSFER_SIGNED_BYTES');
  }
  const stop = at + size; if (stop > end || stop > 1024) fail('TRANSFER_SIGNED_BYTES');
  if (!list) {
    if (size === 1 && bytes[at] < 128) fail('TRANSFER_SIGNED_BYTES');
    return {value: bytes.slice(at, stop), end: stop};
  }
  const value = [];
  while (at < stop) {if (value.length >= 12) fail('TRANSFER_SIGNED_BYTES'); const next = parse(bytes, at, stop); value.push(next.value); at = next.end;}
  return {value, end: stop};
}
function number(b) {
  if (!(b instanceof Uint8Array) || b.length > 32 || b.length && b[0] === 0) fail('TRANSFER_SIGNED_BYTES');
  return b.length ? BigInt('0x' + hex(b)) : 0n;
}
export function decodeSignedEthereumTransfer(rawTransaction) {
  if (typeof rawTransaction !== 'string' || rawTransaction.length > 2050 || !/^0x02(?:[0-9a-f]{2})+(?![\s\S])/.test(rawTransaction)) fail('TRANSFER_SIGNED_BYTES');
  const bytes = Uint8Array.from(rawTransaction.slice(2).match(/../g), p => parseInt(p, 16));
  const parsed = parse(bytes, 1, bytes.length), f = parsed.value;
  if (parsed.end !== bytes.length || !Array.isArray(f) || f.length !== 12 ||
      f.slice(0, 8).some(b => !(b instanceof Uint8Array)) || !Array.isArray(f[8]) || f[8].length !== 0 ||
      f[5].length !== 20 || f[7].length !== 0 || f.slice(9).some(b => !(b instanceof Uint8Array))) fail('TRANSFER_SIGNED_BYTES');
  const [chain, nonce, priority, maxFee, gas, value, parity, r, s] = [f[0], f[1], f[2], f[3], f[4], f[6], f[9], f[10], f[11]].map(number);
  if (chain !== 1n || nonce >= (1n << 64n) - 1n || gas < 21000n || gas > BigInt(ETHEREUM_TRANSFER_POLICY.maxGasLimit) ||
      maxFee === 0n || maxFee > BigInt(ETHEREUM_TRANSFER_POLICY.maxFeePerGas) || priority > maxFee ||
      gas * maxFee > BigInt(ETHEREUM_TRANSFER_POLICY.maxFeeWei) || value === 0n || value + gas * maxFee >= 1n << 256n ||
      parity > 1n || r === 0n || s === 0n || r >= secp256k1.Point.Fn.ORDER || s > secp256k1.Point.Fn.ORDER / 2n) fail('TRANSFER_SIGNED_BYTES');
  const to = normalizeEthereumTransferAddress('0x' + hex(f[5]));
  if (BigInt(to) < 65536n) fail('TRANSFER_SIGNED_BYTES');
  const unsigned = join([Uint8Array.of(2), listRlp(f.slice(0, 9).map(v => Array.isArray(v) ? Uint8Array.of(192) : bytesRlp(v)))]);
  const digest = keccak_256(unsigned), signature = join([Uint8Array.of(Number(parity)), Uint8Array.from(r.toString(16).padStart(64, '0').match(/../g), p => parseInt(p, 16)), Uint8Array.from(s.toString(16).padStart(64, '0').match(/../g), p => parseInt(p, 16))]);
  let publicKey;
  try {
    const sig = secp256k1.Signature.fromBytes(signature, 'recovered');
    publicKey = sig.recoverPublicKey(digest).toBytes(false);
    if (!secp256k1.verify(signature, digest, publicKey, {prehash: false, lowS: true, format: 'recovered'})) fail('TRANSFER_SIGNED_BYTES');
    const from = normalizeEthereumTransferAddress('0x' + hex(keccak_256(publicKey.subarray(1)).subarray(12)));
    return Object.freeze({rawTransaction, hash: '0x' + hex(keccak_256(bytes)), from, to,
      chainId: 1, type: '0x2', nonce: nonce.toString(), valueWei: value.toString(), gasLimit: gas.toString(),
      maxPriorityFeePerGas: priority.toString(), maxFeePerGas: maxFee.toString()});
  } catch {fail('TRANSFER_SIGNED_BYTES');}
  finally {digest.fill(0); signature.fill(0); publicKey?.fill(0);}
}
export function signedTransferMatchesPlan(signed, plan) {
  const s = exact(signed, ['rawTransaction', 'hash', 'from'], 'TRANSFER_SIGNED_PLAN'), p = planSnapshot(plan);
  const tx = decodeSignedEthereumTransfer(s.rawTransaction);
  if (s.hash !== tx.hash || s.from !== tx.from ||
      ['from', 'to', 'nonce', 'valueWei', 'gasLimit', 'maxPriorityFeePerGas', 'maxFeePerGas'].some(k => tx[k] !== p[k])) fail('TRANSFER_SIGNED_PLAN');
  return tx;
}
