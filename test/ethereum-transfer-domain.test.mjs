// SPDX-License-Identifier: Apache-2.0
// Published never-fund fixture identities. No RPC, wallet access or broadcast.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {
  ETHEREUM_TRANSFER_POLICY as policy, EthereumTransferError,
  normalizeEthereumTransferAddress as address, parseEthereumTransferAmount as amount,
  createEthereumTransferPlan as create, validateEthereumTransferPlan as validate,
  ethereumTransferReviewSummary as summary,
} from '../web/ethereum-transfer-domain.mjs';

const from = '0x9858EfFD232B4033E47d90003D41EC34EcaEda94';
const to = '0x1111111111111111111111111111111111111111';
const now = 1800000000000;
const profileId = 'browser-v1';
const context = () => ({nowMs: now, profileId, from});
const observation = () => ({
  chainId: 1, balanceWei: '1000000000000000000', nonce: '0',
  estimatedGas: '21000', baseFeePerGas: '1000000000',
  maxPriorityFeePerGas: '2000000000', blockNumber: '24000000',
  blockHash: '0x' + 'ab'.repeat(32), observedAtMs: now,
});
const input = () => ({profileId, from, to, amountEth: '0.01', observation: observation()});
const plan = () => create(input(), now);
const code = expected => error => error instanceof EthereumTransferError &&
  error.code === expected && error.message === expected;

test('type2 chain1 review preserves exact integer amount, buffered estimate and total fee ceiling', () => {
  const p = plan();
  assert.equal(p.chainId, 1);
  assert.equal(p.valueWei, '10000000000000000');
  assert.equal(p.estimatedGas, '21000');
  assert.equal(p.gasLimit, '25200');
  assert.equal(p.maxFeePerGas, '4000000000');
  assert.equal(p.expiresAtMs, now + 60000);
  assert.ok(Object.isFrozen(p) && Object.isFrozen(policy));
  assert.deepEqual(validate(p, context()), p);
  const view = summary(p, context());
  assert.ok(Object.isFrozen(view));
  assert.equal(view.feeCeilingWei, '100800000000000');
  assert.equal(view.totalCeilingWei, '10100800000000000');
  assert.equal(view.from, from);
  assert.equal(view.to, to);
  assert.equal(view.asset, 'ETH');
  assert.equal(view.network, 'Ethereum');
  assert.equal(view.observedBlockHash, p.observedBlockHash);
});

test('amount parsing has no float rounding, truncation, locale or implied send-all', () => {
  assert.equal(amount('0.000000000000000001'), '1');
  assert.equal(amount('9007199254740993.000000000000000001'), '9007199254740993000000000000000001');
  assert.equal(amount('1.000000000000000000'), '1000000000000000000');
  for (const value of ['', '0', '0.0', '01', '00.1', '.1', '1.', '1e-18', '1,2',
    '-1', '+1', ' 1', '1 ', '1\n', '1\r', '1\u2028', '1\u2029', '１', 'NaN', 'Infinity',
    '0.0000000000000000001', '1'.repeat(100), null, 1, 1n, ['1']]) {
    assert.throws(() => amount(value), code('TRANSFER_AMOUNT'));
  }
  const max = (1n << 256n) - 1n;
  const whole = max / (10n ** 18n), fractional = (max % (10n ** 18n)).toString().padStart(18, '0');
  assert.equal(amount(whole + '.' + fractional), max.toString());
  assert.throws(() => amount(whole + '.' + (BigInt(fractional) + 1n).toString().padStart(18, '0')), code('TRANSFER_AMOUNT'));
});

test('addresses canonicalize lowercase/uppercase and reject wrong mixed checksum, zero, ENS and trailing controls', () => {
  assert.equal(address(from), from);
  assert.equal(address(from.toLowerCase()), from);
  assert.equal(address('0x' + from.slice(2).toUpperCase()), from);
  for (const value of ['0x' + '0'.repeat(40), from.replace('EfFD', 'EffD'), from + '\n',
    from + '\r', from + '\u2028', from.slice(0, -1), 'vitalik.eth', 'ethereum:' + from + '@1',
    '0X' + '1'.repeat(40), null, {toString() { throw Error('do not call'); }}]) {
    assert.throws(() => address(value), code('TRANSFER_ADDRESS'));
  }
  const p = {...plan(), to: from.toLowerCase()};
  assert.throws(() => validate(p, context()), code('TRANSFER_ADDRESS'));
});

test('preparation snapshots callers and only accepts Ethereum with known typed observation', () => {
  const i = input(), p = create(i, now);
  i.to = from; i.observation.balanceWei = '0';
  assert.equal(p.to, to);
  assert.equal(p.balanceWei, '1000000000000000000');
  const nullPrototype = Object.assign(Object.create(null), input());
  assert.deepEqual(create(nullPrototype, now), p);
  for (const chainId of [11155111, 8453, '1', '0x1', 0, null]) {
    const data = input(); data.observation.chainId = chainId;
    assert.throws(() => create(data, now), code('TRANSFER_CONTEXT'));
  }
  assert.equal(create({...input(), from: from.toLowerCase()}, now).from, from);
  assert.equal(create({...input(), profileId: 'wa_' + '_'.repeat(32)}, now).profileId, 'wa_' + '_'.repeat(32));
});

test('recipient low reserved range is excluded with exact65536 boundary, independent of sender policy', () => {
  for (const n of [1n, 2n, 65535n]) {
    const to = '0x' + n.toString(16).padStart(40, '0');
    assert.throws(() => create({...input(), to}, now), code('TRANSFER_RECIPIENT'));
  }
  const to = '0x' + (65536n).toString(16).padStart(40, '0');
  assert.equal(create({...input(), to}, now).to, address(to));
  const sender = '0x' + '1'.padStart(40, '0');
  assert.equal(create({...input(), from: sender}, now).from, sender);
});

test('all canonical integer fields reject coercion, leading zero, signs, fraction, hex, exponent, line terminator and overflow', () => {
  const fields = ['valueWei', 'balanceWei', 'nonce', 'estimatedGas', 'gasLimit', 'baseFeePerGas',
    'maxPriorityFeePerGas', 'maxFeePerGas', 'observedBlockNumber'];
  const bad = ['00', '01', '-0', '-1', '+1', '1.0', '0x1', '1e1', '1\n', '1\r', '1\u2028',
    '1\u2029', '', ' 1', '1 ', '1'.repeat(79), (1n << 256n).toString(), 1, 1n, null, true];
  for (const field of fields) for (const value of bad) {
    assert.throws(() => validate({...plan(), [field]: value}, context()), code('TRANSFER_INTEGER'), field + ' rejected');
  }
});

test('one-minute review admission is exact; future observations, clock rollback, expiry and malformed time fail closed', () => {
  const p = plan();
  assert.deepEqual(validate(p, {...context(), nowMs: now + 59999}), p);
  for (const time of [now - 1, now + 60000, now + 60001]) {
    assert.throws(() => validate(p, {...context(), nowMs: time}), code('TRANSFER_EXPIRED'));
  }
  for (const field of ['observedAtMs', 'expiresAtMs']) {
    for (const time of [NaN, Infinity, -1, -0, now + 0.1, String(now), null, Number.MAX_SAFE_INTEGER + 1]) {
      assert.throws(() => validate({...p, [field]: time}, context()), code('TRANSFER_TIME'));
    }
  }
  for (const time of [NaN, Infinity, -1, -0, now + 0.1, String(now), null, Number.MAX_SAFE_INTEGER + 1]) {
    assert.throws(() => validate(p, {...context(), nowMs: time}), code('TRANSFER_TIME'));
  }
  for (const offset of [-1, 1, 60000]) {
    assert.throws(() => validate({...p, expiresAtMs: p.expiresAtMs + offset}, context()), code('TRANSFER_EXPIRED'));
  }
  const i = input(); i.observation.observedAtMs = Number.MAX_SAFE_INTEGER;
  assert.throws(() => create(i, Number.MAX_SAFE_INTEGER), code('TRANSFER_TIME'));
});

test('nonce rejects exactly2^64-1 as well as higher values', () => {
  const p = plan();
  assert.equal(validate({...p, nonce: ((1n << 64n) - 2n).toString()}, context()).nonce, '18446744073709551614');
  for (const n of [(1n << 64n) - 1n, 1n << 64n, (1n << 256n) - 1n]) {
    assert.throws(() => validate({...p, nonce: n.toString()}, context()), code('TRANSFER_NONCE'));
  }
});

test('gas uses bounded node estimate plus20percent rounded up; no fixed21000 shortcut', () => {
  for (const estimate of [21000n, 21001n, 21004n, 46000n, 249999n, 250000n]) {
    const i = input(); i.observation.estimatedGas = estimate.toString();
    const p = create(i, now);
    assert.equal(p.gasLimit, ((estimate * 6n + 4n) / 5n).toString());
  }
  const p = plan();
  for (const pair of [ ['20999', '25200'], ['21000', '21000'], ['21001', '25201'],
    ['250001', '300002'], ['0', '0'], ['21000', '300001'] ]) {
    assert.throws(() => validate({...p, estimatedGas: pair[0], gasLimit: pair[1]}, context()), code('TRANSFER_GAS'));
  }
});

test('EIP1559 fee arithmetic,500gwei policy cap and independent total-fee cap cannot be bypassed', () => {
  const p = plan();
  assert.equal(validate({...p, maxPriorityFeePerGas: '0', maxFeePerGas: '2000000000'}, context()).maxPriorityFeePerGas, '0');
  for (const patch of [
    {maxFeePerGas: '3999999999'}, {maxFeePerGas: '4000000001'}, {baseFeePerGas: '0'},
    {baseFeePerGas: '250000000000', maxPriorityFeePerGas: '1', maxFeePerGas: '500000000001'},
    {baseFeePerGas: '250000000000', maxPriorityFeePerGas: '0', maxFeePerGas: '500000000000', estimatedGas: '250000', gasLimit: '300000'},
  ]) assert.throws(() => validate({...p, ...patch}, context()), code('TRANSFER_FEE'));
  const atCap = {...p, baseFeePerGas: '250000000000', maxPriorityFeePerGas: '0', maxFeePerGas: '500000000000'};
  assert.equal(validate(atCap, context()).maxFeePerGas, policy.maxFeePerGas);
});

test('affordability uses max debit, accepts exact equality, rejects1wei deficit and uint256 total overflow', () => {
  const p = plan(), total = BigInt(p.valueWei) + BigInt(p.gasLimit) * BigInt(p.maxFeePerGas);
  assert.equal(validate({...p, balanceWei: total.toString()}, context()).balanceWei, total.toString());
  assert.throws(() => validate({...p, balanceWei: (total - 1n).toString()}, context()), code('TRANSFER_BALANCE'));
  assert.throws(() => validate({...p, valueWei: '0'}, context()), code('TRANSFER_AMOUNT'));
  assert.throws(() => validate({...p, valueWei: ((1n << 256n) - 1n).toString(), balanceWei: ((1n << 256n) - 1n).toString()}, context()), code('TRANSFER_BALANCE'));
});

test('review bindings reject foreign profile, chain, address, unsupported version and hidden transaction authority', () => {
  const p = plan();
  for (const patch of [ {type: 'eth_sign'}, {version: 2}, {chainId: 11155111}, {chainId: '1'},
    {profileId: 'wa_' + 'A'.repeat(32)}, {profileId: 'browser-v1\n'}, {from: to} ]) {
    assert.throws(() => validate({...p, ...patch}, context()), code('TRANSFER_CONTEXT'));
  }
  for (const field of ['data', 'input', 'accessList', 'authorizationList', 'path', 'privateKey', 'secret', 'password', 'rpcUrl', 'feeOverride']) {
    assert.throws(() => validate({...p, [field]: 'not allowed'}, context()), code('TRANSFER_PLAN'));
  }
  for (const blockHash of ['0x' + '0'.repeat(64), '0x' + 'AB'.repeat(32), p.observedBlockHash + '\n', null, '0x1']) {
    assert.throws(() => validate({...p, observedBlockHash: blockHash}, context()), code('TRANSFER_BLOCK'));
  }
});

test('plain-data boundary rejects getters, prototypes, symbols, nonenumerable extras and hostile proxies without reading supplied values', () => {
  let invoked = 0;
  const trap = () => { invoked++; throw Error('must not expose this exception'); };
  const p = plan();
  const getter = {...p}; Object.defineProperty(getter, 'valueWei', {enumerable: true, get: trap});
  const extra = {...p}; Object.defineProperty(extra, 'secret', {value: 'never', enumerable: false});
  const nonEnumerable = {...p}; Object.defineProperty(nonEnumerable, 'nonce', {value: '0', enumerable: false});
  const polluted = Object.assign(Object.create({inherited: true}), p);
  const symbolic = {...p, [Symbol('hidden')]: true};
  const hostile = new Proxy({}, {getPrototypeOf: trap});
  for (const value of [getter, extra, nonEnumerable, polluted, symbolic, hostile, null, [], new Date()]) {
    assert.throws(() => validate(value, context()), code('TRANSFER_PLAN'));
  }
  const opts = context(); Object.defineProperty(opts, 'nowMs', {enumerable: true, get: trap});
  assert.throws(() => validate(p, opts), code('TRANSFER_CONTEXT'));
  const i = input(); Object.defineProperty(i.observation, 'nonce', {enumerable: true, get: trap});
  assert.throws(() => create(i, now), code('TRANSFER_OBSERVATION'));
  assert.equal(invoked, 1); // Only the hostile proxy trap executes, its error is sanitized.
});

test('entry points accept exact arity only and never leak supplied data through fixed errors', () => {
  for (const run of [() => address(from, 1), () => amount('1', 18), () => create(input()),
    () => create(input(), now, 'override'), () => validate(plan()),
    () => validate(plan(), context(), 'override'), () => summary(plan()), () => summary(plan(), context(), 1)]) {
    assert.throws(run, code('TRANSFER_ARGUMENT'));
  }
  const privateText = 'private text MUST NOT APPEAR IN ERROR';
  try { amount(privateText); assert.fail('must reject'); }
  catch (error) { assert.equal(error.message, 'TRANSFER_AMOUNT'); assert.ok(!JSON.stringify(error).includes(privateText)); }
});

test('transfer domain remains pure while activation requires its separate explicit server gate', () => {
  const manifest = readFileSync(new URL('../tool/static-assets.mjs', import.meta.url), 'utf8');
  assert.ok(manifest.includes("'ethereum-transfer-domain.mjs'"));
  assert.ok(manifest.includes("'ethereum-transfer-signing.mjs'"));
  const secretPage = readFileSync(new URL('../web/vault-page.mjs', import.meta.url), 'utf8');
  assert.doesNotMatch(secretPage, /\bfetch\s*\(|XMLHttpRequest|sendBeacon/);
  const source = readFileSync(new URL('../web/ethereum-transfer-domain.mjs', import.meta.url), 'utf8');
  assert.doesNotMatch(source, /\b(?:fetch|eval|setTimeout|setInterval)\s*\(|\b(?:window|document|localStorage|sessionStorage|indexedDB)\b/);
  assert.match(readFileSync(new URL('../tool/wallet-web-server.mjs', import.meta.url),'utf8'), /WALLET_ETHEREUM_SEND_ENABLED==='true'/);
});
