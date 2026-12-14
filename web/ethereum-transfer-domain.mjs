// SPDX-License-Identifier: Apache-2.0
// Pure native ETH review policy. No RPC, storage or keys; relay has a separate OFF-by-default gate.
import {keccak_256} from './vendor-wallet/crypto-bundle.mjs';

export const ETHEREUM_TRANSFER_POLICY = Object.freeze({
  chainId: 1,
  reviewTtlMs: 60000,
  maxGasLimit: '300000',
  maxFeePerGas: '500000000000',
  maxFeeWei: '100000000000000000',
});

const UINT256_MAX = (1n << 256n) - 1n;
const NONCE_LIMIT = (1n << 64n) - 1n;
const PROFILE = /^(?:browser-v1|wa_[A-Za-z0-9_-]{32})(?![\s\S])/;
const encoder = new TextEncoder();
const PLAN_KEYS = Object.freeze([
  'type', 'version', 'profileId', 'chainId', 'from', 'to', 'valueWei',
  'balanceWei', 'nonce', 'estimatedGas', 'gasLimit', 'baseFeePerGas',
  'maxPriorityFeePerGas', 'maxFeePerGas', 'observedBlockNumber',
  'observedBlockHash', 'observedAtMs', 'expiresAtMs',
]);

export class EthereumTransferError extends Error {
  constructor(code) {
    super(code);
    this.name = 'EthereumTransferError';
    this.code = code;
  }
}
const fail = code => { throw new EthereumTransferError(code); };

// Copy plain data without invoking supplied getters/toJSON. The same guard is
// used before any arithmetic, cryptographic derivation or asynchronous work.
function exactRecord(input, keys, code) {
  try {
    if (input === null || typeof input !== 'object' || Array.isArray(input)) fail(code);
    const proto = Object.getPrototypeOf(input);
    if (proto !== Object.prototype && proto !== null) fail(code);
    const descriptors = Object.getOwnPropertyDescriptors(input);
    const names = Reflect.ownKeys(descriptors);
    if (names.length !== keys.length || names.some(name =>
      typeof name !== 'string' || !keys.includes(name) ||
      !Object.prototype.hasOwnProperty.call(descriptors[name], 'value') ||
      !descriptors[name].enumerable)) fail(code);
    return Object.fromEntries(keys.map(name => [name, descriptors[name].value]));
  } catch { fail(code); }
}

function profile(value) {
  if (typeof value !== 'string' || !PROFILE.test(value)) fail('TRANSFER_CONTEXT');
  return value;
}

function integer(value, code = 'TRANSFER_INTEGER') {
  if (typeof value !== 'string' || value.length > 78 || !/^(?:0|[1-9][0-9]*)(?![\s\S])/.test(value)) fail(code);
  const parsed = BigInt(value);
  if (parsed > UINT256_MAX) fail(code);
  return parsed;
}

function milliseconds(value) {
  if (!Number.isSafeInteger(value) || Object.is(value, -0) || value < 0) fail('TRANSFER_TIME');
  return value;
}

function checksum(lower) {
  const hash = keccak_256(encoder.encode(lower));
  try {
    const digest = Array.from(hash, byte => byte.toString(16).padStart(2, '0')).join('');
    return '0x' + Array.from(lower, (char, index) =>
      parseInt(digest[index], 16) >= 8 ? char.toUpperCase() : char).join('');
  } finally { hash.fill(0); }
}

export function normalizeEthereumTransferAddress(value) {
  if (arguments.length !== 1) fail('TRANSFER_ARGUMENT');
  if (typeof value !== 'string' || value.length !== 42 || !/^0x[0-9a-fA-F]{40}$/.test(value) || /^0x0{40}$/.test(value)) fail('TRANSFER_ADDRESS');
  const raw = value.slice(2), normalized = checksum(raw.toLowerCase());
  if (raw !== raw.toLowerCase() && raw !== raw.toUpperCase() && value !== normalized) fail('TRANSFER_ADDRESS');
  return normalized;
}

export function parseEthereumTransferAmount(value) {
  if (arguments.length !== 1) fail('TRANSFER_ARGUMENT');
  if (typeof value !== 'string' || value.length > 99 || !/^(?:0|[1-9][0-9]*)(?:\.[0-9]{1,18})?(?![\s\S])/.test(value)) fail('TRANSFER_AMOUNT');
  const [whole, fraction = ''] = value.split('.');
  const units = BigInt(whole) * 10n ** 18n + BigInt(fraction.padEnd(18, '0'));
  if (units <= 0n || units > UINT256_MAX) fail('TRANSFER_AMOUNT');
  return units.toString();
}

export function validateEthereumTransferPlan(input, options) {
  if (arguments.length !== 2) fail('TRANSFER_ARGUMENT');
  const expected = exactRecord(options, ['nowMs', 'profileId', 'from'], 'TRANSFER_CONTEXT');
  const p = exactRecord(input, PLAN_KEYS, 'TRANSFER_PLAN');
  const nowMs = milliseconds(expected.nowMs);
  profile(expected.profileId);
  if (normalizeEthereumTransferAddress(expected.from) !== expected.from) fail('TRANSFER_CONTEXT');
  if (p.type !== 'yldx.ethereum-transfer-review' || p.version !== 1 ||
      p.chainId !== 1 || profile(p.profileId) !== expected.profileId ||
      p.from !== expected.from) fail('TRANSFER_CONTEXT');
  if (normalizeEthereumTransferAddress(p.to) !== p.to) fail('TRANSFER_ADDRESS');
  // Match the native wallet's reserved/precompile-address exclusion. This is a
  // recipient policy only; never silently alter or reject a derived sender.
  if (BigInt(p.to) < 65536n) fail('TRANSFER_RECIPIENT');
  milliseconds(p.observedAtMs);
  milliseconds(p.expiresAtMs);
  if (p.expiresAtMs - p.observedAtMs !== ETHEREUM_TRANSFER_POLICY.reviewTtlMs ||
      p.observedAtMs > nowMs || nowMs >= p.expiresAtMs) fail('TRANSFER_EXPIRED');
  integer(p.observedBlockNumber);
  if (typeof p.observedBlockHash !== 'string' || p.observedBlockHash.length !== 66 || !/^0x[0-9a-f]{64}$/.test(p.observedBlockHash) || /^0x0{64}$/.test(p.observedBlockHash)) fail('TRANSFER_BLOCK');
  const value = integer(p.valueWei), balance = integer(p.balanceWei), nonce = integer(p.nonce);
  const estimatedGas = integer(p.estimatedGas), gasLimit = integer(p.gasLimit);
  const baseFee = integer(p.baseFeePerGas), priority = integer(p.maxPriorityFeePerGas), maxFee = integer(p.maxFeePerGas);
  if (value === 0n) fail('TRANSFER_AMOUNT');
  // EIP2681 rejects a transaction nonce >= 2^64 - 1, not only > that value.
  if (nonce >= NONCE_LIMIT) fail('TRANSFER_NONCE');
  // Never assume a plain transfer necessarily costs21000. Preserve the node's
  // bounded estimate and explicitly review a20% ceiling, rounded upwards.
  if (estimatedGas < 21000n || gasLimit !== (estimatedGas * 6n + 4n) / 5n ||
      gasLimit > BigInt(ETHEREUM_TRANSFER_POLICY.maxGasLimit)) fail('TRANSFER_GAS');
  if (baseFee === 0n || maxFee !== baseFee * 2n + priority ||
      maxFee > BigInt(ETHEREUM_TRANSFER_POLICY.maxFeePerGas)) fail('TRANSFER_FEE');
  const feeCeiling = gasLimit * maxFee;
  if (feeCeiling > BigInt(ETHEREUM_TRANSFER_POLICY.maxFeeWei)) fail('TRANSFER_FEE');
  if (value + feeCeiling > UINT256_MAX || value + feeCeiling > balance) fail('TRANSFER_BALANCE');
  return Object.freeze(p);
}

export function createEthereumTransferPlan(input, nowMs) {
  if (arguments.length !== 2) fail('TRANSFER_ARGUMENT');
  const data = exactRecord(input, ['profileId', 'from', 'to', 'amountEth', 'observation'], 'TRANSFER_ARGUMENT');
  const observation = exactRecord(data.observation, [
    'chainId', 'balanceWei', 'nonce', 'estimatedGas', 'baseFeePerGas',
    'maxPriorityFeePerGas', 'blockNumber', 'blockHash', 'observedAtMs',
  ], 'TRANSFER_OBSERVATION');
  if (observation.chainId !== 1) fail('TRANSFER_CONTEXT');
  milliseconds(nowMs);
  const observedAtMs = milliseconds(observation.observedAtMs);
  const from = normalizeEthereumTransferAddress(data.from);
  const to = normalizeEthereumTransferAddress(data.to);
  const estimate = integer(observation.estimatedGas);
  const baseFee = integer(observation.baseFeePerGas);
  const priority = integer(observation.maxPriorityFeePerGas);
  return validateEthereumTransferPlan({
    type: 'yldx.ethereum-transfer-review', version: 1,
    profileId: profile(data.profileId), chainId: 1, from, to,
    valueWei: parseEthereumTransferAmount(data.amountEth),
    balanceWei: observation.balanceWei, nonce: observation.nonce,
    estimatedGas: observation.estimatedGas,
    gasLimit: ((estimate * 6n + 4n) / 5n).toString(),
    baseFeePerGas: observation.baseFeePerGas,
    maxPriorityFeePerGas: observation.maxPriorityFeePerGas,
    maxFeePerGas: (baseFee * 2n + priority).toString(),
    observedBlockNumber: observation.blockNumber,
    observedBlockHash: observation.blockHash,
    observedAtMs, expiresAtMs: observedAtMs + ETHEREUM_TRANSFER_POLICY.reviewTtlMs,
  }, {nowMs, profileId: data.profileId, from});
}

export function ethereumTransferReviewSummary(plan, options) {
  if (arguments.length !== 2) fail('TRANSFER_ARGUMENT');
  const p = validateEthereumTransferPlan(plan, options);
  const feeCeilingWei = (BigInt(p.gasLimit) * BigInt(p.maxFeePerGas)).toString();
  return Object.freeze({
    network: 'Ethereum', chainId: 1, asset: 'ETH', from: p.from, to: p.to,
    valueWei: p.valueWei, feeCeilingWei,
    totalCeilingWei: (BigInt(p.valueWei) + BigInt(feeCeilingWei)).toString(),
    nonce: p.nonce, gasLimit: p.gasLimit,
    maxPriorityFeePerGas: p.maxPriorityFeePerGas, maxFeePerGas: p.maxFeePerGas,
    observedBlockNumber: p.observedBlockNumber, observedBlockHash: p.observedBlockHash,
    observedAtMs: p.observedAtMs, expiresAtMs: p.expiresAtMs,
  });
}
