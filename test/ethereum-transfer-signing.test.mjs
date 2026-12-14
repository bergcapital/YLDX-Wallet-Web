// SPDX-License-Identifier: Apache-2.0
// ALL phrases/addresses/signatures are published NEVER-FUND fixtures. No broadcast.
import test from 'node:test';
import assert from 'node:assert/strict';
import {webcrypto} from 'node:crypto';
import {spawnSync} from 'node:child_process';
import {createEthereumTransferPlan} from '../web/ethereum-transfer-domain.mjs';
import {signEthereumTransfer, EthereumTransferSigningError} from '../web/ethereum-transfer-signing.mjs';
import {keccak_256, secp256k1} from '../web/vendor-wallet/crypto-bundle.mjs';

Object.defineProperty(globalThis, 'isSecureContext', {value: true, configurable: true});
Object.defineProperty(globalThis, 'crypto', {value: webcrypto, configurable: true});
const MNEMONIC = 'abandon '.repeat(11) + 'about';
const HARDHAT = 'test '.repeat(11) + 'junk';
const FROM = '0x9858EfFD232B4033E47d90003D41EC34EcaEda94';
const TO = '0x1111111111111111111111111111111111111111';
const NOW = 1797062400000;
const UINT256 = (1n << 256n) - 1n;
const PROFILE = 'browser-v1';
const code = expected => error => error instanceof EthereumTransferSigningError && error.code === expected && error.message === expected;
const clone = value => JSON.parse(JSON.stringify(value));
const hex = bytes => Buffer.from(bytes).toString('hex');
const unhex = value => Uint8Array.from(Buffer.from(value.replace(/^0x/, ''), 'hex'));

// Frozen independent oracle: cached ethers6.17.0 Wallet + encodeRlp/SigningKey,
// the application serializer/bundle was not used. Ethers transitively uses an
// older noble family: this is independent serialization/API/version evidence,
// not independence of the entire crypto family. Both existing native chain1
// literals matched before generation. No ethers dependency is needed by these tests.
// Evidence SHA256: 5244fc5cc6c23f7452710dff3bae5ed0eb808e5dd06b2ce1190b177afa591428.
const GOLDENS = [
  {
    "id": "plan-default-0.01-eth",
    "nonce": "0",
    "valueWei": "10000000000000000",
    "maxFeePerGas": "4000000000",
    "maxPriorityFeePerGas": "2000000000",
    "rawTransactionHex": "0x02f8710180847735940084ee6b2800826270941111111111111111111111111111111111111111872386f26fc1000080c080a060af21921f6bd8bf9bcd7f0e130dee582eae61212ab9ea15c8f65e6830d9ab68a02b33e35d7420a5735baf9b38921f1f93c7d25e31383c3c419d227426e45478b4",
    "transactionHash": "0x7ece50cfb63c657ff1731c32c400aafadf82ab52c05d7743c7c907f65a132fb5",
    "signingDigest": "0x79daad1bbdae22e1fde94f81ad7802c1de16174865204416f54c31ba0d2d8367",
    "signatureParity": 0,
    "estimatedGas": "21000"
  },
  {
    "id": "nonce-1",
    "nonce": "1",
    "valueWei": "1",
    "maxFeePerGas": "4000000000",
    "maxPriorityFeePerGas": "2000000000",
    "rawTransactionHex": "0x02f86a0101847735940084ee6b28008262709411111111111111111111111111111111111111110180c001a00b6a9eb9d2d32fcca03082c4de69e5970cbaf0e7b3313abf728160371f482b34a0577544969e18102627c5e7a8659bf4c87629b12c359f319bb3927fb15eb681a5",
    "transactionHash": "0xfc35f19c93fae57d4d8d1f903f17f3e3fc93672c3ec718ffba300d21c30a2cd9",
    "signingDigest": "0xd294a69b02455656ebc7dd68db45f9417789efa15abc7c61ed09d1bfd3beae1b",
    "signatureParity": 1,
    "estimatedGas": "21000"
  },
  {
    "id": "nonce-127",
    "nonce": "127",
    "valueWei": "1",
    "maxFeePerGas": "4000000000",
    "maxPriorityFeePerGas": "2000000000",
    "rawTransactionHex": "0x02f86a017f847735940084ee6b28008262709411111111111111111111111111111111111111110180c080a0446a6131701ad1deaaa04478a357cf00b13680d3eab33e9e1173f1b7e6e93a16a017fe319d6bfe8fc90af365f7bce56a67a5a4c7325c41f41b722e61e657792336",
    "transactionHash": "0x81e691317839acf7719a4129623bb5fa6c77da23597deebea41bb89503c23663",
    "signingDigest": "0x5314cb0b83e2e0037e33b0fdd6d5535618758ef0854a36e8a560a644e6810cc3",
    "signatureParity": 0,
    "estimatedGas": "21000"
  },
  {
    "id": "nonce-128",
    "nonce": "128",
    "valueWei": "1",
    "maxFeePerGas": "4000000000",
    "maxPriorityFeePerGas": "2000000000",
    "rawTransactionHex": "0x02f86b018180847735940084ee6b28008262709411111111111111111111111111111111111111110180c001a0f1e4eb3bc7e8e972f080af883f1afed5a3e339861a673f7ae76473ddac4168c5a0320eed9f1779fb0ced8bcfda79aeac948192529bbf36f8b8f29a68d7149cfdf1",
    "transactionHash": "0x0430853d524e8040934e0c5dd097a1aef1c66f313b19854f8c7d93c8f6966ed5",
    "signingDigest": "0x722808ddb850b64b24722910f24e23ce0e134d8be9109f250ec5a1282694f0dc",
    "signatureParity": 1,
    "estimatedGas": "21000"
  },
  {
    "id": "nonce-255",
    "nonce": "255",
    "valueWei": "1",
    "maxFeePerGas": "4000000000",
    "maxPriorityFeePerGas": "2000000000",
    "rawTransactionHex": "0x02f86b0181ff847735940084ee6b28008262709411111111111111111111111111111111111111110180c001a0f5bd9ad5505381b7a9a29b6034a7907d0fe8a578d277a6e548e7d5c557947acba03b99459424a0c7a694e872e37a7c43328113d80850645e5b120146e8765c0c66",
    "transactionHash": "0xf473aedca5ffbff954ac7ec958d598dca6561e4f467013a12f777b61ff3c05ca",
    "signingDigest": "0x1d961fb4cf522d717869c489ac2694827c335f1a64f9d8287109425ae076e26f",
    "signatureParity": 1,
    "estimatedGas": "21000"
  },
  {
    "id": "nonce-256",
    "nonce": "256",
    "valueWei": "1",
    "maxFeePerGas": "4000000000",
    "maxPriorityFeePerGas": "2000000000",
    "rawTransactionHex": "0x02f86c01820100847735940084ee6b28008262709411111111111111111111111111111111111111110180c001a0b15c14229812331433cdd67d69e520d36a2f1a1a2fd7110319725d2bb79a3c20a061b7a25bd394af406b715079500e0c25815c39eea45611f922602d7b59666fc0",
    "transactionHash": "0x76a1a06bad35a34ff42e8f0b89ae6bfe8dfadfcee515ed68a271948bfbd130be",
    "signingDigest": "0x370e149783afebdd0e1865c6cd0ea96ba25bcf80981392a5a9364ba582f23f6b",
    "signatureParity": 1,
    "estimatedGas": "21000"
  },
  {
    "id": "nonce-9007199254740993",
    "nonce": "9007199254740993",
    "valueWei": "1",
    "maxFeePerGas": "4000000000",
    "maxPriorityFeePerGas": "2000000000",
    "rawTransactionHex": "0x02f871018720000000000001847735940084ee6b28008262709411111111111111111111111111111111111111110180c001a0fb8d4142a5d79b0c46e2bbb69d439006926a70bbebd1de8d1b4389281a6303fea05c33e80fe5907c9920333f0bc15b786637d8e0ffb3ca2e8c7096b577ec2e42f7",
    "transactionHash": "0xe3875254034e84eb4b2e3be858e7e6f3dee64aadc72c120ab54528ea946c542b",
    "signingDigest": "0xcce028ab40df925c1103aa75bb3503ea00e70422ab83299fe8e9b0c9df890859",
    "signatureParity": 1,
    "estimatedGas": "21000"
  },
  {
    "id": "nonce-18446744073709551614",
    "nonce": "18446744073709551614",
    "valueWei": "1",
    "maxFeePerGas": "4000000000",
    "maxPriorityFeePerGas": "2000000000",
    "rawTransactionHex": "0x02f8720188fffffffffffffffe847735940084ee6b28008262709411111111111111111111111111111111111111110180c080a09b8f2924d0b24b779c960f336c6374c71536d5f79b1d5e3c668c1c10f5405214a01a3eb7aefdad0b1932c0508c51b7e351e3445f1db3bda6c4eeb2a9d42e3056ee",
    "transactionHash": "0xa94c43b8d4bf0d4ffdb2bbd96b67be3bf8ac5cd2639b4f2811f8933acf5c4ede",
    "signingDigest": "0xd74916f3a69dbe040d9bd9417afb41f85a479f19c821b6ef5e082b7f1143c2bf",
    "signatureParity": 0,
    "estimatedGas": "21000"
  },
  {
    "id": "zero-priority-1wei",
    "nonce": "0",
    "valueWei": "1",
    "maxFeePerGas": "2000000000",
    "maxPriorityFeePerGas": "0",
    "rawTransactionHex": "0x02f86601808084773594008262709411111111111111111111111111111111111111110180c080a0e4883dfba797e45a45b3a020135fab3b3ad454e0917d93e830983d028590c4b9a04b62c4514b31f61339ed36b70633510b6e42a9f8368d4816e69a063a378eea3d",
    "transactionHash": "0xaae3437194d4c376a63007d37494a3409c15f9ed8f84e2e12b6bde1fa7aab2a4",
    "signingDigest": "0x7943f759080a1fce0ae65618facd0d5e5800ad798aa7d8558c8c6d53d9f9f554",
    "signatureParity": 0,
    "estimatedGas": "21000"
  },
  {
    "id": "ceil-gas-21001",
    "nonce": "0",
    "valueWei": "1",
    "maxFeePerGas": "4000000000",
    "maxPriorityFeePerGas": "2000000000",
    "rawTransactionHex": "0x02f86a0180847735940084ee6b28008262729411111111111111111111111111111111111111110180c080a0bcb816e70978e603c87e2792f81be4b2ad62a5815c0a9cf0a9d653cc20f49b72a06d0e356ae0caad321a6a4a13c5b240863907fad048d799adc5c39896469ff64a",
    "transactionHash": "0xac0ab484e9fddd01993d9fd8cd76706e39e6bf9f834ecf496a223abf8fdf5eb4",
    "signingDigest": "0x184163d4e792aa13629aa8eaaf83e956729c527da21a50277fe562fac7245102",
    "signatureParity": 0,
    "estimatedGas": "21001"
  },
  {
    "id": "maximum-gas-300000",
    "nonce": "0",
    "valueWei": "1",
    "maxFeePerGas": "4000000000",
    "maxPriorityFeePerGas": "2000000000",
    "rawTransactionHex": "0x02f86b0180847735940084ee6b2800830493e09411111111111111111111111111111111111111110180c080a0417f79d970c54bc10cbdc67049ace8db212742dd54e546e41a6112c7ad4f7688a0104015731a899995197cd4cabcb33ab40690109228fbf55a63b7436405c7245d",
    "transactionHash": "0x1490d7a2742918fd353003b41bce210cde5af42accb6e1f9d2f64a826103afbb",
    "signingDigest": "0x9b2151eed8355f2fad1e1b6677fe2e3c45f880046215c031d90fe9f889d6a573",
    "signatureParity": 0,
    "estimatedGas": "250000"
  },
  {
    "id": "exact-fee-ceiling-0.1eth",
    "nonce": "0",
    "valueWei": "1",
    "maxFeePerGas": "500000000000",
    "maxPriorityFeePerGas": "2000000000",
    "rawTransactionHex": "0x02f86c0180847735940085746a52880083030d409411111111111111111111111111111111111111110180c080a098b7892d240d84572a4c467989b7d0b5ebec7af30ec995a31751dd8448740b9ca0033ec5e7869206310ded24832c6dcf23ac0357a481ee2d4b9000ea612d975e32",
    "transactionHash": "0xc00e30794be4e0a492cf55cbe1d9ae478757577a0e4ad21887822a3fe73a0aef",
    "signingDigest": "0x7e2679b3cccc14e7e179cb094e69e38251d8b1c252479db304dc6aa35908ceca",
    "signatureParity": 0,
    "estimatedGas": "166666"
  },
  {
    "id": "max-uint256-total",
    "nonce": "0",
    "valueWei": "115792089237316195423570985008687907853269984665640564039457583907113129639935",
    "maxFeePerGas": "4000000000",
    "maxPriorityFeePerGas": "2000000000",
    "rawTransactionHex": "0x02f88a0180847735940084ee6b2800826270941111111111111111111111111111111111111111a0ffffffffffffffffffffffffffffffffffffffffffffffffffffa452abce7fff80c001a0cb492c1398f62ee79b4b174e30d800a2540e79844ea3141a6dba90d240f6d97aa06fbddab6995aaa37156248223491d251ec28c297095135e8c4809e92aec9df56",
    "transactionHash": "0x8169886867bcd4e05e87d6502ecf78c8130f976f43a32de3178e0ca7a951017c",
    "signingDigest": "0x31d54aab4b3e974ffa056e58e16115fd6f0f24370c390e1980c9b916f6fdad07",
    "signatureParity": 1,
    "estimatedGas": "21000"
  }
];

function ethFromWei(value) {
  const wei = BigInt(value), whole = wei / 10n ** 18n;
  const fraction = (wei % 10n ** 18n).toString().padStart(18, '0').replace(/0+$/, '');
  return whole.toString() + (fraction ? '.' + fraction : '');
}

function makePlan(vector = GOLDENS[0], changes = {}) {
  const priority = BigInt(vector.maxPriorityFeePerGas);
  const baseFee = (BigInt(vector.maxFeePerGas) - priority) / 2n;
  return createEthereumTransferPlan({
    profileId: PROFILE, from: FROM, to: TO, amountEth: ethFromWei(vector.valueWei),
    observation: {
      chainId: 1, balanceWei: UINT256.toString(), nonce: vector.nonce,
      estimatedGas: vector.estimatedGas, baseFeePerGas: baseFee.toString(),
      maxPriorityFeePerGas: priority.toString(), blockNumber: '1234',
      blockHash: '0x' + 'a'.repeat(64), observedAtMs: NOW,
    }, ...changes,
  }, NOW);
}
const args = (plan = makePlan()) => ({mnemonic: MNEMONIC, plan, profileId: PROFILE, nowMs: NOW});

// Test-only, independent recursive decoder. No product encoder is imported.
function decodeRlp(raw) {
  function item(offset) {
    const prefix = raw[offset];
    if (prefix === undefined) throw Error('TRUNCATED_FIXTURE');
    if (prefix < 0x80) return [raw.slice(offset, offset + 1), offset + 1];
    const list = prefix >= 0xc0, shortBase = list ? 0xc0 : 0x80, longBase = list ? 0xf7 : 0xb7;
    let length, start;
    if (prefix <= longBase) { length = prefix - shortBase; start = offset + 1; }
    else {
      const lengthBytes = prefix - longBase;
      if (raw[offset + 1] === 0 || offset + 1 + lengthBytes > raw.length) throw Error('BAD_LENGTH');
      length = Number(BigInt('0x' + hex(raw.slice(offset + 1, offset + 1 + lengthBytes))));
      if (length < 56) throw Error('NONCANONICAL_LENGTH');
      start = offset + 1 + lengthBytes;
    }
    const end = start + length;
    if (end > raw.length) throw Error('TRUNCATED_FIXTURE');
    if (!list) {
      if (length === 1 && raw[start] < 0x80) throw Error('NONCANONICAL_BYTE');
      return [raw.slice(start, end), end];
    }
    const result = [];
    let current = start;
    while (current < end) { const [value, next] = item(current); result.push(value); current = next; }
    if (current !== end) throw Error('BAD_LIST');
    return [result, end];
  }
  const [value, end] = item(0);
  assert.equal(end, raw.length);
  return value;
}
const integerOf = bytes => bytes.length ? BigInt('0x' + hex(bytes)) : 0n;

for (const vector of GOLDENS) test('independent ethers golden: ' + vector.id, () => {
  const plan = makePlan(vector), signed = signEthereumTransfer(args(plan));
  assert.deepEqual(signed, {rawTransaction: vector.rawTransactionHex, hash: vector.transactionHash, from: FROM});
  assert.ok(Object.isFrozen(signed));
  assert.deepEqual(Object.keys(signed), ['rawTransaction', 'hash', 'from']);
  assert.equal('0x' + hex(keccak_256(unhex(signed.rawTransaction))), signed.hash);
  const raw = unhex(signed.rawTransaction);
  assert.equal(raw[0], 2);
  const fields = decodeRlp(raw.subarray(1));
  assert.equal(fields.length, 12);
  assert.deepEqual(fields.slice(0, 5).map(integerOf), [1n, BigInt(plan.nonce),
    BigInt(plan.maxPriorityFeePerGas), BigInt(plan.maxFeePerGas), BigInt(plan.gasLimit)]);
  assert.equal('0x' + hex(fields[5]), TO);
  assert.equal(integerOf(fields[6]), BigInt(plan.valueWei));
  assert.equal(fields[7].length, 0);
  assert.deepEqual(fields[8], []);
  assert.equal(integerOf(fields[9]), BigInt(vector.signatureParity));
  for (const field of [...fields.slice(0, 5), fields[6], ...fields.slice(9)]) {
    assert.ok(field.length === 0 || field[0] !== 0, 'No leading zero in an RLP integer');
  }
  const recoveredSignature = Uint8Array.from([vector.signatureParity,
    ...unhex(hex(fields[10]).padStart(64, '0')), ...unhex(hex(fields[11]).padStart(64, '0'))]);
  const digest = unhex(vector.signingDigest);
  const parsed = secp256k1.Signature.fromBytes(recoveredSignature, 'recovered');
  assert.equal(parsed.hasHighS(), false);
  const compressed = secp256k1.recoverPublicKey(recoveredSignature, digest, {prehash: false});
  const publicKey = secp256k1.Point.fromBytes(compressed).toBytes(false);
  assert.equal('0x' + hex(keccak_256(publicKey.subarray(1)).subarray(12)), FROM.toLowerCase());
  assert.equal(secp256k1.verify(recoveredSignature, digest, publicKey,
    {prehash: false, lowS: true, format: 'recovered'}), true);
  const changedDigest = digest.slice(); changedDigest[0] ^= 1;
  assert.equal(secp256k1.verify(recoveredSignature, changedDigest, publicKey,
    {prehash: false, lowS: true, format: 'recovered'}), false);
});

test('only nine transaction fields are signed; local evidence is not an on-chain expiry', () => {
  const original = args(), a = signEthereumTransfer(original);
  const plan = {...original.plan, profileId: 'wa_' + 'A'.repeat(32), balanceWei: original.plan.balanceWei,
    observedBlockNumber: '9999', observedBlockHash: '0x' + 'b'.repeat(64),
    observedAtMs: NOW + 100, expiresAtMs: NOW + 60100};
  const b = signEthereumTransfer({...original, mnemonic: '\n' + MNEMONIC.toUpperCase() + '\t',
    profileId: plan.profileId, plan, nowMs: NOW + 100});
  assert.deepEqual(a, b);
  assert.deepEqual(a, signEthereumTransfer(original));
  assert.equal(JSON.stringify(a).includes(MNEMONIC), false);
});

test('every effective ETH field is bound; another phrase/profile never signs the claimed owner', () => {
  const original = makePlan(), baseline = signEthereumTransfer(args(original));
  const mutations = [
    {nonce: '1'}, {to: '0x2222222222222222222222222222222222222222'}, {valueWei: '1'},
    {estimatedGas: '22000', gasLimit: '26400'},
    {baseFeePerGas: '1000000001', maxFeePerGas: '4000000002'},
    {maxPriorityFeePerGas: '2000000001', maxFeePerGas: '4000000001'},
  ];
  for (const change of mutations) assert.notEqual(signEthereumTransfer(args({...original, ...change})).rawTransaction, baseline.rawTransaction);
  assert.throws(() => signEthereumTransfer({...args(), mnemonic: HARDHAT}), code('SIGNING_PLAN'));
  assert.throws(() => signEthereumTransfer({...args(), profileId: 'wa_' + 'A'.repeat(32)}), code('SIGNING_PLAN'));
});

test('exact arity, strict profiles, numeric clock and data-only arguments precede key derivation', () => {
  assert.throws(() => signEthereumTransfer(), code('SIGNING_ARGUMENT'));
  assert.throws(() => signEthereumTransfer(args(), null), code('SIGNING_ARGUMENT'));
  for (const value of [null, [], 'PRIVATE_SENTINEL', {...args(), extra: true}, Object.create(args())])
    assert.throws(() => signEthereumTransfer(value), code('SIGNING_ARGUMENT'));
  for (const profileId of ['browser-v1\n', 'wa_' + 'A'.repeat(32) + '\n', 'wa_short', '', 1])
    assert.throws(() => signEthereumTransfer({...args(), profileId}), code('SIGNING_ARGUMENT'));
  for (const nowMs of [-1, -0, NaN, Infinity, '1797062400000', 1n, Number.MAX_SAFE_INTEGER + 1])
    assert.throws(() => signEthereumTransfer({...args(), nowMs}), code('SIGNING_ARGUMENT'));
  let reads = 0;
  const bad = args(); Object.defineProperty(bad, 'mnemonic', {get() { reads++; throw Error('PRIVATE_SENTINEL'); }, enumerable: true});
  assert.throws(() => signEthereumTransfer(bad), code('SIGNING_ARGUMENT'));
  const symbol = args(); symbol[Symbol('PRIVATE_SENTINEL')] = true;
  assert.throws(() => signEthereumTransfer(symbol), code('SIGNING_ARGUMENT'));
  const proxy = new Proxy({}, {getPrototypeOf() { throw Error('PRIVATE_SENTINEL'); }});
  assert.throws(() => signEthereumTransfer(proxy), code('SIGNING_ARGUMENT'));
  assert.equal(reads, 0);
});

test('unsupported fields, stale evidence, foreign owner and malformed plan fail with fixed codes', () => {
  const original = makePlan();
  for (const change of [
    {chainId: 11155111}, {chainId: '1'}, {type: 'arbitrary-sign'}, {version: 2},
    {data: '0xa9059cbb'}, {accessList: []}, {token: 'USDT'}, {to: null},
    {nonce: '00'}, {nonce: '18446744073709551615'}, {nonce: '1\n'}, {valueWei: '0'},
    {valueWei: '1\n'}, {gasLimit: '21000'}, {gasLimit: '300001'},
    {balanceWei: '0'}, {maxFeePerGas: '500000000001'},
    {observedAtMs: NOW + 1, expiresAtMs: NOW + 60001},
    {expiresAtMs: NOW}, {expiresAtMs: NOW + 60001},
    {from: '0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266'},
  ]) assert.throws(() => signEthereumTransfer(args({...original, ...change})), code('SIGNING_PLAN'));
  assert.throws(() => signEthereumTransfer({...args(), nowMs: NOW + 60000}), code('SIGNING_PLAN'));
  assert.equal(signEthereumTransfer({...args(), nowMs: NOW + 59999}).from, FROM);
  for (const plan of [null, [], 'PRIVATE_SENTINEL', Object.create(original),
    new Proxy({}, {getOwnPropertyDescriptor() { throw Error('PRIVATE_SENTINEL'); }})])
    assert.throws(() => signEthereumTransfer(args(plan)), code('SIGNING_PLAN'));
  let reads = 0;
  for (const field of ['from', 'to', 'valueWei']) {
    const plan = clone(original);
    Object.defineProperty(plan, field, {get() { reads++; throw Error('PRIVATE_SENTINEL'); }, enumerable: true});
    assert.throws(() => signEthereumTransfer(args(plan)), code('SIGNING_PLAN'));
  }
  assert.equal(reads, 0);
});

test('invalid mnemonic and unavailable secure context never leak arbitrary error data', () => {
  for (const mnemonic of ['', null, {}, 'PRIVATE_SENTINEL', MNEMONIC.replace('about', 'abandon'), MNEMONIC + ' about']) {
    assert.throws(() => signEthereumTransfer({...args(), mnemonic}), code('SIGNING_MNEMONIC'));
  }
  Object.defineProperty(globalThis, 'isSecureContext', {value: false, configurable: true});
  try { assert.throws(() => signEthereumTransfer(args()), code('SIGNING_MNEMONIC')); }
  finally { Object.defineProperty(globalThis, 'isSecureContext', {value: true, configurable: true}); }
});

test('isolated core refuses vendor faults, prevalidates public plans and wipes observed key buffers', () => {
  const source = new URL('../web/ethereum-transfer-signing.mjs', import.meta.url).pathname;
  const domain = new URL('../web/ethereum-transfer-domain.mjs', import.meta.url).pathname;
  const vault = new URL('../web/vault-crypto.mjs', import.meta.url).pathname;
  const bundle = new URL('../web/vendor-wallet/crypto-bundle.mjs', import.meta.url).pathname;
  const qr = new URL('../web/vendor-wallet/receive-qr.mjs', import.meta.url).pathname;
  const input = JSON.stringify(args());
  const script = `
    import vm from 'node:vm'; import assert from 'node:assert/strict'; import {readFileSync} from 'node:fs';
    import {webcrypto} from 'node:crypto'; import * as actual from ${JSON.stringify('file://' + bundle)};
    const paths = {source:${JSON.stringify(source)},domain:${JSON.stringify(domain)},vault:${JSON.stringify(vault)},bundle:${JSON.stringify(bundle)},qr:${JSON.stringify(qr)}};
    for (const mode of ['success','prevalidation','overflow','bad-length','high-s','corrupt','wrong-recovery','recovery-mismatch','vendor-error']) {
      const observed = {seeds:[],keys:[],nodes:[],signs:0};
      function wrap(node) { observed.nodes.push(node); return {deriveChild(index){return wrap(node.deriveChild(index));}, get privateKey(){const key=node.privateKey;observed.keys.push(key);return key;},wipePrivateData(){node.wipePrivateData();}}; }
      const secp = {...actual.secp256k1,sign(digest,key,options){
        observed.signs++; assert.equal(JSON.stringify(options),JSON.stringify({prehash:false,lowS:true,format:'recovered',extraEntropy:false}));
        if(mode==='vendor-error')throw Error('PRIVATE_MNEMONIC_SIGNATURE_SENTINEL');
        let signature=actual.secp256k1.sign(digest,key,options);
        if(mode==='overflow')signature[0]=2;
        if(mode==='bad-length')signature=signature.subarray(1);
        if(mode==='high-s'){const s=actual.secp256k1.Signature.fromBytes(signature,'recovered');signature=new actual.secp256k1.Signature(s.r,actual.secp256k1.Point.Fn.ORDER-s.s,s.recovery^1).toBytes('recovered');}
        if(mode==='corrupt')signature[1]^=1;
        if(mode==='wrong-recovery')signature[0]^=1;
        return signature;
      }};
      if(mode==='recovery-mismatch')secp.Signature={fromBytes(bytes,format){const signature=actual.secp256k1.Signature.fromBytes(bytes,format);return {r:signature.r,s:signature.s,hasHighS:()=>signature.hasHighS(),recoverPublicKey:()=>actual.secp256k1.Point.BASE};}};
      const context=vm.createContext({Uint8Array,TextEncoder,TextDecoder,crypto:webcrypto,isSecureContext:true});
      const exports={...actual,secp256k1:secp,HDKey:{fromMasterSeed(seed){observed.seeds.push(seed);return wrap(actual.HDKey.fromMasterSeed(seed));}}};
      const vendor=new vm.SyntheticModule(Object.keys(exports),function(){for(const [name,value]of Object.entries(exports))this.setExport(name,value);},{context});
      const cache=new Map([[paths.bundle,vendor]]);
      async function load(path){if(cache.has(path))return cache.get(path);const mod=new vm.SourceTextModule(readFileSync(path,'utf8'),{context,identifier:path});cache.set(path,mod);await mod.link(specifier=>load(new URL(specifier,'file://'+path).pathname));return mod;}
      const mod=await load(paths.source);await mod.evaluate();
      const input=vm.runInContext('('+${JSON.stringify(input)}+')',context);
      if(mode==='prevalidation')input.plan={...input.plan,data:'0xa9059cbb'};
      if(mode==='success'){const signed=mod.namespace.signEthereumTransfer(input);assert.equal(signed.from,${JSON.stringify(FROM)});assert.ok(Object.isFrozen(signed));}
      else assert.throws(()=>mod.namespace.signEthereumTransfer(input),error=>error.code===(mode==='prevalidation'?'SIGNING_PLAN':'SIGNING_FAILED')&&error.message===error.code&&!error.stack.includes('PRIVATE_MNEMONIC_SIGNATURE_SENTINEL'));
      assert.equal(observed.signs,mode==='prevalidation'?0:1);
      if(mode==='prevalidation')assert.equal(observed.seeds.length,0);
      else {assert.equal(observed.seeds.length,1);assert.equal(observed.keys.length,1);assert.equal(observed.nodes.length,6);}
      for(const bytes of [...observed.seeds,...observed.keys])assert.ok(bytes.every(value=>value===0));
      for(const node of observed.nodes)assert.equal(node.privateKey,null);
      for(const forbidden of ['fetch','XMLHttpRequest','localStorage','indexedDB','document','process','Buffer'])assert.equal(forbidden in context,false);
    }
  `;
  const child = spawnSync(process.execPath, ['--experimental-vm-modules', '--input-type=module', '-e', script], {encoding: 'utf8'});
  assert.equal(child.status, 0, child.stderr);
});
