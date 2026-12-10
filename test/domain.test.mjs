// SPDX-License-Identifier: Apache-2.0
import test from 'node:test';
import assert from 'node:assert/strict';
import {CHAIN, UINT256_MAX, address, quantity, uintWord, decimals, parseUnits, formatUnits, balanceOf, transferData, tokenLabel, txHash} from '../web/domain.mjs';

const owner = `0x${'1'.repeat(40)}`;
const recipient = `0x${'a'.repeat(40)}`;

test('only the explicit Sepolia chain is configured', () => {
  assert.deepEqual(CHAIN, {id:'0xaa36a7', decimal:11155111, name:'Sepolia', currency:'ETH'});
  assert.equal(Object.isFrozen(CHAIN), true);
});

test('addresses require full nonzero lowercase hex, never ENS or implicit normalization', () => {
  assert.equal(address(owner), owner);
  for (const value of [null, 1, '', 'alice.eth', `0x${'0'.repeat(40)}`, `0x${'a'.repeat(39)}`, `0x${'A'.repeat(40)}`, `${owner} `, owner.replace('0x', '0X')]) {
    assert.throws(() => address(value));
  }
});

test('amounts use exact integer arithmetic beyond the JavaScript number range', () => {
  assert.equal(parseUnits('9007199254740993.000000000000000001', 18), 9007199254740993000000000000000001n);
  assert.equal(parseUnits('1.000001', 6), 1000001n);
  assert.equal(parseUnits('1', 0), 1n);
  assert.equal(parseUnits(`0.${'0'.repeat(35)}1`, 36), 1n);
  assert.equal(parseUnits(UINT256_MAX.toString(), 0), UINT256_MAX);
  assert.throws(() => parseUnits((UINT256_MAX + 1n).toString(), 0));
  assert.equal(formatUnits(9007199254740993000000000000000001n, 18), '9007199254740993.000000000000000001');
  assert.equal(formatUnits(1000000n, 6), '1');
  assert.equal(formatUnits(0n, 18), '0');
  assert.equal(formatUnits(1n, 18), '0.000000000000000001');
});

test('ambiguous or zero transfer amounts and unsupported precision are rejected', () => {
  for (const amount of ['0', '0.0', '-1', '+1', '01', '1e3', ' 1', '1 ', '.1', '1.', '1,2', '1.0000001', '', null, 1]) {
    assert.throws(() => parseUnits(amount, 6), String(amount));
  }
  for (const precision of [-1, 37, 1.2, '18', NaN, Infinity]) assert.throws(() => decimals(precision));
  assert.equal(decimals(0), 0);
  assert.equal(decimals(36), 36);
});

test('RPC quantities and token words are bounded and distinguish their encodings', () => {
  assert.equal(quantity('0x0'), 0n);
  assert.equal(quantity(`0x${'f'.repeat(64)}`), UINT256_MAX);
  assert.equal(uintWord(`0x${'0'.repeat(63)}1`), 1n);
  for (const value of ['0x', '0x00', '0x01', '123', '0x-1', `0x${'f'.repeat(65)}`, null]) assert.throws(() => quantity(value));
  for (const value of ['0x1', `0x${'0'.repeat(65)}`, `0x${'g'.repeat(64)}`, null]) assert.throws(() => uintWord(value));
});

test('ERC20 balance and transfer calldata contain only exact address and uint256 ABI words', () => {
  assert.equal(balanceOf(owner), `0x70a08231${'0'.repeat(24)}${'1'.repeat(40)}`);
  const data = transferData(recipient, UINT256_MAX);
  assert.equal(data, `0xa9059cbb${'0'.repeat(24)}${'a'.repeat(40)}${'f'.repeat(64)}`);
  assert.equal(data.length, 138);
  for (const amount of [0n, -1n, UINT256_MAX + 1n, 1, '1']) assert.throws(() => transferData(recipient, amount));
});

test('token labels are plain bounded labels and transaction hashes are exact public identifiers', () => {
  assert.equal(tokenLabel('LP ETH-USDC_v2/1.0'), 'LP ETH-USDC_v2/1.0');
  for (const value of ['<img src=x>', 'a\nscript', 'a'.repeat(33), '', 'Токен']) assert.throws(() => tokenLabel(value));
  assert.equal(txHash(`0x${'A'.repeat(64)}`), `0x${'a'.repeat(64)}`);
  for (const value of ['0x', `0x${'a'.repeat(63)}`, `0x${'z'.repeat(64)}`, null]) assert.throws(() => txHash(value));
});
