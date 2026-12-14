// SPDX-License-Identifier: Apache-2.0
// Published, permanently unfunded transaction fixture. Never relay this value.
import test from 'node:test';
import assert from 'node:assert/strict';
import {decodeSignedEthereumTransfer, signedTransferMatchesPlan} from '../web/ethereum-signed-transfer.mjs';
import {createEthereumTransferPlan} from '../web/ethereum-transfer-domain.mjs';
const RAW = '0x02f8710180847735940084ee6b2800826270941111111111111111111111111111111111111111872386f26fc1000080c080a060af21921f6bd8bf9bcd7f0e130dee582eae61212ab9ea15c8f65e6830d9ab68a02b33e35d7420a5735baf9b38921f1f93c7d25e31383c3c419d227426e45478b4';
test('canonical decoder independently recovers exact chain1 native-ETH sender and hash', () => {
  const tx = decodeSignedEthereumTransfer(RAW); assert.equal(tx.from, '0x9858EfFD232B4033E47d90003D41EC34EcaEda94'); assert.equal(tx.hash, '0x7ece50cfb63c657ff1731c32c400aafadf82ab52c05d7743c7c907f65a132fb5');
  assert.equal(tx.nonce, '0'); assert.equal(tx.valueWei, '10000000000000000'); assert.equal(tx.gasLimit, '25200'); assert.equal(tx.chainId, 1);
  const plan = createEthereumTransferPlan({profileId:'browser-v1',from:tx.from,to:tx.to,amountEth:'0.01',observation:{chainId:1,balanceWei:'1000000000000000000',nonce:'0',estimatedGas:'21000',baseFeePerGas:'1000000000',maxPriorityFeePerGas:'2000000000',blockNumber:'100',blockHash:'0x'+'1'.repeat(64),observedAtMs:1000}},1000);
  const signed = {rawTransaction:RAW,hash:tx.hash,from:tx.from}; assert.equal(signedTransferMatchesPlan(signed, plan).hash, tx.hash); assert.throws(() => signedTransferMatchesPlan({...signed,hash:'0x'+'a'.repeat(64)},plan));
});
test('decoder rejects truncation, tails, noncanonical prefixes, other types and malformed signatures', () => {
  for (const raw of [RAW.slice(0, -2), RAW + '00', RAW.replace('0x02', '0x01'), RAW.replace('f871', 'f90071'), RAW.replace('0180', '018100'), RAW.toUpperCase(), RAW.replace(/.$/, 'z'), '0x02c0']) assert.throws(() => decodeSignedEthereumTransfer(raw));
});
