// SPDX-License-Identifier: Apache-2.0
// Offline native ETH signing. No network, persistence, UI or broadcast authority.
import {HDKey, mnemonicToSeedSync, secp256k1, keccak_256} from './vendor-wallet/crypto-bundle.mjs';
import {normalizeMnemonic} from './vault-crypto.mjs';
import {normalizeEthereumTransferAddress, validateEthereumTransferPlan} from './ethereum-transfer-domain.mjs';

const PROFILE = /^(?:browser-v1|wa_[A-Za-z0-9_-]{32})$(?![\s\S])/;
const ARGUMENT_KEYS = Object.freeze(['mnemonic', 'plan', 'profileId', 'nowMs']);
const PATH = Object.freeze([0x8000002c, 0x8000003c, 0x80000000, 0, 0]);

export class EthereumTransferSigningError extends Error {
  constructor(code) {
    super(code);
    this.name = 'EthereumTransferSigningError';
    this.code = code;
  }
}
const fail = code => { throw new EthereumTransferSigningError(code); };

function exactArguments(input) {
  try {
    if (input === null || typeof input !== 'object' || Array.isArray(input)) fail('SIGNING_ARGUMENT');
    const proto = Object.getPrototypeOf(input);
    if (proto !== Object.prototype && proto !== null) fail('SIGNING_ARGUMENT');
    const descriptors = Object.getOwnPropertyDescriptors(input);
    const keys = Reflect.ownKeys(descriptors);
    if (keys.length !== ARGUMENT_KEYS.length || keys.some(key =>
      typeof key !== 'string' || !ARGUMENT_KEYS.includes(key) ||
      !Object.prototype.hasOwnProperty.call(descriptors[key], 'value') ||
      !descriptors[key].enumerable)) fail('SIGNING_ARGUMENT');
    const args = Object.fromEntries(ARGUMENT_KEYS.map(key => [key, descriptors[key].value]));
    if (typeof args.profileId !== 'string' || !PROFILE.test(args.profileId) ||
        !Number.isSafeInteger(args.nowMs) || Object.is(args.nowMs, -0) || args.nowMs < 0) fail('SIGNING_ARGUMENT');
    return args;
  } catch { fail('SIGNING_ARGUMENT'); }
}

const hex = bytes => Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('');
const unhex = value => Uint8Array.from(value.match(/../g) || [], pair => parseInt(pair, 16));

function concat(parts) {
  const result = new Uint8Array(parts.reduce((length, part) => length + part.length, 0));
  let offset = 0;
  for (const part of parts) { result.set(part, offset); offset += part.length; }
  return result;
}

// Only unsigned, already-validated integers and the fixed ETH transaction fields
// reach this private RLP subset. Zero is the empty byte string, never byte0.
function integerBytes(value) {
  if (value === 0n) return new Uint8Array();
  const valueHex = value.toString(16);
  return unhex(valueHex.length % 2 ? '0' + valueHex : valueHex);
}

function rlpBytes(bytes) {
  if (bytes.length === 1 && bytes[0] < 0x80) return bytes.slice();
  if (bytes.length < 56) return concat([Uint8Array.of(0x80 + bytes.length), bytes]);
  const length = integerBytes(BigInt(bytes.length));
  return concat([Uint8Array.of(0xb7 + length.length), length, bytes]);
}

function rlpList(encodedFields) {
  const body = concat(encodedFields);
  if (body.length < 56) return concat([Uint8Array.of(0xc0 + body.length), body]);
  const length = integerBytes(BigInt(body.length));
  return concat([Uint8Array.of(0xf7 + length.length), length, body]);
}

function addressOf(publicKey) {
  const digest = keccak_256(publicKey.subarray(1));
  try { return normalizeEthereumTransferAddress('0x' + hex(digest.subarray(12))); }
  finally { digest.fill(0); }
}

function sameBytes(left, right) {
  if (left.length !== right.length) return false;
  let difference = 0;
  for (let index = 0; index < left.length; index++) difference |= left[index] ^ right[index];
  return difference === 0;
}

function claimedSender(plan) {
  try {
    if (plan === null || typeof plan !== 'object') fail('SIGNING_PLAN');
    const descriptor = Object.getOwnPropertyDescriptor(plan, 'from');
    if (!descriptor || !Object.prototype.hasOwnProperty.call(descriptor, 'value') ||
        typeof descriptor.value !== 'string') fail('SIGNING_PLAN');
    return descriptor.value;
  } catch { fail('SIGNING_PLAN'); }
}

export function signEthereumTransfer(input) {
  if (arguments.length !== 1) fail('SIGNING_ARGUMENT');
  const args = exactArguments(input);
  let failureCode = 'SIGNING_PLAN';
  let seed, privateKey, publicKey, digest, signature, recoveredKey, unsigned, raw, transactionHash;
  const nodes = [], fields = [];
  try {
    // Reject malformed/expired public data before deriving a private key. The
    // claimed sender here is not authority: it is rechecked against the derived
    // key below, and only the validator's immutable copy is subsequently used.
    const review = validateEthereumTransferPlan(args.plan,
      {nowMs: args.nowMs, profileId: args.profileId, from: claimedSender(args.plan)});
    failureCode = 'SIGNING_MNEMONIC';
    const phrase = normalizeMnemonic(args.mnemonic);
    failureCode = 'SIGNING_FAILED';
    seed = mnemonicToSeedSync(phrase, '');
    let node = HDKey.fromMasterSeed(seed);
    nodes.push(node);
    for (const index of PATH) { node = node.deriveChild(index); nodes.push(node); }
    privateKey = node.privateKey;
    publicKey = secp256k1.getPublicKey(privateKey, false);
    const from = addressOf(publicKey);
    failureCode = 'SIGNING_PLAN';
    const plan = validateEthereumTransferPlan(review, {nowMs: args.nowMs, profileId: args.profileId, from});
    failureCode = 'SIGNING_FAILED';
    // Exactly EIP1559's nine signing fields. Observation/profile/expiry are local
    // admission evidence; they do not add an on-chain transaction expiry.
    for (const value of [1n, BigInt(plan.nonce), BigInt(plan.maxPriorityFeePerGas),
      BigInt(plan.maxFeePerGas), BigInt(plan.gasLimit)]) fields.push(rlpBytes(integerBytes(value)));
    fields.push(rlpBytes(unhex(plan.to.slice(2))), rlpBytes(integerBytes(BigInt(plan.valueWei))),
      Uint8Array.of(0x80), Uint8Array.of(0xc0)); // Empty data and access_list.
    unsigned = concat([Uint8Array.of(2), rlpList(fields)]);
    digest = keccak_256(unsigned);
    // Noble2 defaults prehash=true (SHA256). Ethereum needs the exact Keccak
    // digest, and its recovered encoding is recovery-prefix || r32 || s32.
    signature = secp256k1.sign(digest, privateKey, {
      prehash: false, lowS: true, format: 'recovered', extraEntropy: false,
    });
    if (signature.length !== 65 || (signature[0] !== 0 && signature[0] !== 1)) fail('SIGNING_FAILED');
    const parsed = secp256k1.Signature.fromBytes(signature, 'recovered');
    if (parsed.hasHighS() || !secp256k1.verify(signature, digest, publicKey,
      {prehash: false, lowS: true, format: 'recovered'})) fail('SIGNING_FAILED');
    recoveredKey = parsed.recoverPublicKey(digest).toBytes(false);
    if (!sameBytes(recoveredKey, publicKey) || addressOf(recoveredKey) !== from) fail('SIGNING_FAILED');
    const signedFields = [rlpBytes(integerBytes(BigInt(signature[0]))),
      rlpBytes(integerBytes(parsed.r)), rlpBytes(integerBytes(parsed.s))];
    fields.push(...signedFields);
    raw = concat([Uint8Array.of(2), rlpList(fields)]);
    transactionHash = keccak_256(raw);
    return Object.freeze({rawTransaction: '0x' + hex(raw), hash: '0x' + hex(transactionHash), from});
  } catch { fail(failureCode); }
  finally {
    // Best effort only: JavaScript strings/BigInts and library/runtime copies
    // cannot be guaranteed erased. Never return seed/privateKey/HDKey objects.
    for (const bytes of [seed, privateKey, publicKey, digest, signature, recoveredKey,
      unsigned, raw, transactionHash, ...fields]) { try { bytes?.fill(0); } catch {} }
    for (const node of nodes) {
      try { node.wipePrivateData(); node.chainCode?.fill(0); } catch {}
    }
  }
}
