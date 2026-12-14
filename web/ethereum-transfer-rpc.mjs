// SPDX-License-Identifier: Apache-2.0
// Public Ethereum observations and one explicit relay. No vault or secret API.
import {createEthereumTransferPlan, normalizeEthereumTransferAddress, parseEthereumTransferAmount} from './ethereum-transfer-domain.mjs';
import {exact, fail, hash, hexQuantity as quantity, toHex, clockStamp, freshClock, planSnapshot, strictTransferJson} from './ethereum-transfer-values.mjs';
import {decodeSignedEthereumTransfer, signedTransferMatchesPlan} from './ethereum-signed-transfer.mjs';
const MAX_BODY = 1024 * 1024;
async function interrupted(promise, signal) {
  if(signal.aborted){void Promise.resolve(promise).catch(()=>{});fail('TRANSFER_CANCELLED');}let onAbort;
  const aborted=new Promise((_,reject)=>{onAbort=()=>reject(new Error('TRANSFER_CANCELLED'));signal.addEventListener('abort',onAbort,{once:true});});
  try{return await Promise.race([promise,aborted]);}finally{signal.removeEventListener('abort',onAbort);}
}
const own = (v, k) => {const d = Object.getOwnPropertyDescriptor(v ?? {}, k); if (!d || !Object.hasOwn(d, 'value')) fail('TRANSFER_RPC_RECORD'); return d.value;};
const normalized = a => normalizeEthereumTransferAddress(a);
function block(value, {transactions = false, fresh = false, wall} = {}) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) fail('TRANSFER_RPC_BLOCK');
  const result = {number: quantity(own(value, 'number')), hash: hash(own(value, 'hash')),
    timestamp: quantity(own(value, 'timestamp')), baseFee: quantity(own(value, 'baseFeePerGas'))};
  if (result.baseFee === 0n || result.number > (1n << 64n) - 1n || result.timestamp > BigInt(Math.floor(Number.MAX_SAFE_INTEGER / 1000))) fail('TRANSFER_RPC_BLOCK');
  if (fresh && (Number(result.timestamp) * 1000 > wall + 10000 || wall - Number(result.timestamp) * 1000 > 180000)) fail('TRANSFER_RPC_STALE');
  if (transactions) {
    const txs = own(value, 'transactions');
    if (!Array.isArray(txs) || txs.length > 10000) fail('TRANSFER_RPC_BLOCK');
    result.transactions = txs.map(v => hash(v));
  }
  return Object.freeze(result);
}
const sameBlock = (a, b) => {if (a.number !== b.number || a.hash !== b.hash ||
  a.baseFee !== undefined && b.baseFee !== undefined && a.baseFee !== b.baseFee ||
  a.timestamp !== undefined && b.timestamp !== undefined && a.timestamp !== b.timestamp) fail('TRANSFER_RPC_REORG');};
const nondecreasing = (a, b) => {if (b.number < a.number) fail('TRANSFER_RPC_REORG');if(b.number===a.number)sameBlock(a,b);};
function transaction(value, plan, expectedHash) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) fail('TRANSFER_RPC_TRANSACTION');
  const tx = {
    hash: hash(own(value, 'hash')), from: normalized(own(value, 'from')), to: normalized(own(value, 'to')),
    chainId: quantity(own(value, 'chainId')), type: quantity(own(value, 'type')),
    nonce: quantity(own(value, 'nonce')), value: quantity(own(value, 'value')),
    gas: quantity(own(value, 'gas')), priority: quantity(own(value, 'maxPriorityFeePerGas')),
    maxFee: quantity(own(value, 'maxFeePerGas')), input: own(value, 'input'), accessList: own(value, 'accessList'),
    blockNumber: own(value, 'blockNumber'), blockHash: own(value, 'blockHash'), index: own(value, 'transactionIndex'),
  };
  if (tx.hash !== expectedHash || tx.from !== plan.from || tx.to !== plan.to || tx.chainId !== 1n || tx.type !== 2n ||
      tx.nonce !== BigInt(plan.nonce) || tx.value !== BigInt(plan.valueWei) || tx.gas !== BigInt(plan.gasLimit) ||
      tx.priority !== BigInt(plan.maxPriorityFeePerGas) || tx.maxFee !== BigInt(plan.maxFeePerGas) ||
      tx.input !== '0x' || !Array.isArray(tx.accessList) || tx.accessList.length !== 0) fail('TRANSFER_RPC_TRANSACTION');
  if (tx.blockNumber === null || tx.blockHash === null || tx.index === null) {
    if (tx.blockNumber !== null || tx.blockHash !== null || tx.index !== null) fail('TRANSFER_RPC_TRANSACTION');
    return {...tx, pending: true};
  }
  return {...tx, pending: false, blockNumber: quantity(tx.blockNumber), blockHash: hash(tx.blockHash), index: quantity(tx.index)};
}
function receipt(value, tx, plan) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) fail('TRANSFER_RPC_RECEIPT');
  const r = {hash: hash(own(value, 'transactionHash')), blockNumber: quantity(own(value, 'blockNumber')),
    blockHash: hash(own(value, 'blockHash')), index: quantity(own(value, 'transactionIndex')),
    status: quantity(own(value, 'status')), gasUsed: quantity(own(value, 'gasUsed')),
    effectiveGasPrice: quantity(own(value, 'effectiveGasPrice'))};
  if (r.hash !== tx.hash || r.blockNumber !== tx.blockNumber || r.blockHash !== tx.blockHash || r.index !== tx.index ||
      r.status > 1n || r.gasUsed < 21000n || r.gasUsed > BigInt(plan.gasLimit) ||
      r.effectiveGasPrice === 0n || r.effectiveGasPrice > BigInt(plan.maxFeePerGas) ||
      normalized(own(value, 'from')) !== plan.from || normalized(own(value, 'to')) !== plan.to ||
      quantity(own(value, 'type')) !== 2n || own(value, 'contractAddress') !== null ||
      !Array.isArray(own(value, 'logs')) || own(value, 'logs').length !== 0) fail('TRANSFER_RPC_RECEIPT');
  return r;
}
function sameReceipt(a, b) {if (Object.keys(a).some(k => a[k] !== b[k])) fail('TRANSFER_RPC_REORG');}

export function createEthereumTransferRpc({fetchImpl = globalThis.fetch,
  wallNow = () => Date.now(), monotonicNow = () => performance.timeOrigin + performance.now(), timeoutMs = 12000} = {}) {
  let rpcId = 0;
  if (!Number.isInteger(timeoutMs) || timeoutMs < 1 || timeoutMs > 12000 || typeof wallNow !== 'function' || typeof monotonicNow !== 'function') fail('TRANSFER_RPC_CONFIGURATION');
  const stamp = () => clockStamp({wallNow, monotonicNow});
  async function rpc(method, params, signal) {
    if (typeof fetchImpl !== 'function' || rpcId >= 1000000000) fail('TRANSFER_RPC_UNAVAILABLE');
    const id = ++rpcId, timeout = AbortSignal.timeout(timeoutMs), combined = signal ? AbortSignal.any([signal, timeout]) : timeout;
    let response, reader;
    try {
      const fetchWork=Promise.resolve().then(()=>{combined.throwIfAborted();return fetchImpl('/api/ethereum-transfer/rpc', {method: 'POST', credentials: 'omit', cache: 'no-store',
        redirect: 'error', referrerPolicy: 'no-referrer', signal: combined,
        headers: {'Content-Type': 'application/json', Accept: 'application/json'},
        body: JSON.stringify({jsonrpc: '2.0', id, method, params})});});
      void fetchWork.then(r=>{if(combined.aborted)try{void r.body?.cancel().catch(()=>{});}catch{}}).catch(()=>{});
      response=await interrupted(fetchWork,combined);
      if (!response.ok || !response.headers.get('content-type')?.toLowerCase().includes('application/json')) fail('TRANSFER_RPC_UNAVAILABLE');
      const length = response.headers.get('content-length');
      if (length && (!/^\d+$/.test(length) || Number(length) > MAX_BODY)) fail('TRANSFER_RPC_LIMIT');
      reader = response.body?.getReader(); if (!reader) fail('TRANSFER_RPC_UNAVAILABLE');
      const parts = []; let size = 0;
      for (;;) {combined.throwIfAborted();const {done, value} = await interrupted(reader.read(),combined);combined.throwIfAborted(); if (done) break; size += value.byteLength; if (size > MAX_BODY) fail('TRANSFER_RPC_LIMIT'); parts.push(value);}
      const bytes = new Uint8Array(size); let at = 0; for (const p of parts) {bytes.set(p, at); at += p.length;}
      const value = strictTransferJson(new TextDecoder('utf-8', {fatal: true}).decode(bytes));
      const envelope = exact(value, ['jsonrpc', 'id', 'result'], 'TRANSFER_RPC_RESPONSE');
      if (envelope.jsonrpc !== '2.0' || envelope.id !== id || combined.aborted) fail('TRANSFER_RPC_RESPONSE');
      return envelope.result;
    } catch (e) {
      try {void reader?.cancel().catch(()=>{});} catch {}
      fail(signal?.aborted ? 'TRANSFER_CANCELLED' : 'TRANSFER_RPC_UNAVAILABLE');
    }
  }
  async function chain(signal) {if (quantity(await rpc('eth_chainId', [], signal)) !== 1n) fail('TRANSFER_RPC_CHAIN');}
  async function latest(signal) {return block(await rpc('eth_getBlockByNumber', ['latest', false], signal), {fresh: true, wall: stamp().wall});}
  async function canonical(b, signal, txs = false) {
    const observed = block(await rpc('eth_getBlockByNumber', [toHex(b.number), false], signal), {transactions: txs});
    sameBlock(b, observed); return observed;
  }
  async function codeAndNonce(from, to, b, signal) {
    const tag = toHex(b.number);
    if (await rpc('eth_getCode', [from, tag], signal) !== '0x' || await rpc('eth_getCode', [to, tag], signal) !== '0x') fail('TRANSFER_RPC_CODE');
    const nonce = quantity(await rpc('eth_getTransactionCount', [from, tag], signal)), pending = quantity(await rpc('eth_getTransactionCount', [from, 'pending'], signal));
    if (nonce !== pending || nonce >= (1n << 64n) - 1n) fail('TRANSFER_RPC_PENDING_NONCE');
    return nonce;
  }
  async function observe(input, {signal} = {}) {
    signal=signal?AbortSignal.any([signal,AbortSignal.timeout(14000)]):AbortSignal.timeout(14000);
    let {profileId, from, to, amountEth} = exact(input, ['profileId', 'from', 'to', 'amountEth']);
    from = normalized(from); to = normalized(to); const valueWei = parseEthereumTransferAmount(amountEth), anchor = stamp();
    await chain(signal); const head = await latest(signal), nonce = await codeAndNonce(from, to, head, signal), tag = toHex(head.number);
    const balanceWei = quantity(await rpc('eth_getBalance', [from, tag], signal)).toString();
    const estimatedGas = quantity(await rpc('eth_estimateGas', [{from, to, value: toHex(valueWei), data: '0x'}, tag], signal)).toString();
    const priority = quantity(await rpc('eth_maxPriorityFeePerGas', [], signal));
    await canonical(head, signal); const finalHead = await latest(signal); sameBlock(head, finalHead); await chain(signal);
    freshClock(anchor, stamp());
    const plan = createEthereumTransferPlan({profileId, from, to, amountEth, observation: {chainId: 1,
      balanceWei, nonce: nonce.toString(), estimatedGas, baseFeePerGas: head.baseFee.toString(),
      maxPriorityFeePerGas: priority.toString(), blockNumber: head.number.toString(), blockHash: head.hash, observedAtMs: anchor.wall}}, stamp().wall);
    return Object.freeze({plan, anchor});
  }
  async function recheck(planInput, anchor, {signal} = {}) {
    signal=signal?AbortSignal.any([signal,AbortSignal.timeout(14000)]):AbortSignal.timeout(14000);
    const plan = planSnapshot(planInput), reviewAnchor=exact(anchor,['wall','mono']);
    if(reviewAnchor.wall!==plan.observedAtMs)fail('TRANSFER_CLOCK');freshClock(reviewAnchor, stamp()); await chain(signal);
    const original = {number: BigInt(plan.observedBlockNumber), hash: plan.observedBlockHash,baseFee:BigInt(plan.baseFeePerGas)}; await canonical(original, signal);
    const head = await latest(signal), nonce = await codeAndNonce(plan.from, plan.to, head, signal), tag = toHex(head.number);
    nondecreasing(original,head);
    if (nonce.toString() !== plan.nonce) fail('TRANSFER_RPC_NONCE_CHANGED');
    const balance = quantity(await rpc('eth_getBalance', [plan.from, tag], signal));
    if (balance < BigInt(plan.valueWei) + BigInt(plan.gasLimit) * BigInt(plan.maxFeePerGas)) fail('TRANSFER_RPC_BALANCE_CHANGED');
    const estimate = quantity(await rpc('eth_estimateGas', [{from: plan.from, to: plan.to, value: toHex(plan.valueWei), data: '0x'}, tag], signal));
    if (estimate < 21000n || estimate > BigInt(plan.gasLimit) || head.baseFee + BigInt(plan.maxPriorityFeePerGas) > BigInt(plan.maxFeePerGas)) fail('TRANSFER_RPC_FEES_CHANGED');
    await canonical(head, signal); sameBlock(head, await latest(signal)); await chain(signal); freshClock(reviewAnchor, stamp());
    return true;
  }
  async function broadcast(signed, plan, {signal} = {}) {
    // Caller must durably claim this exact attempt first. This method has no retry.
    const tx = signedTransferMatchesPlan(signed, plan);
    const result = await rpc('eth_sendRawTransaction', [tx.rawTransaction], signal);
    if (hash(result) !== tx.hash) fail('TRANSFER_BROADCAST_UNKNOWN');
    return tx.hash;
  }
  async function reconcile(planInput, expectedHash, {signal} = {}) {
    signal=signal?AbortSignal.any([signal,AbortSignal.timeout(14000)]):AbortSignal.timeout(14000);
    const plan = planSnapshot(planInput); hash(expectedHash); const anchor = stamp(); await chain(signal);
    const raw = await rpc('eth_getTransactionByHash', [expectedHash], signal);
    if (raw === null) return Object.freeze({status: 'unknown', hash: expectedHash});
    const tx = transaction(raw, plan, expectedHash), rawReceipt = await rpc('eth_getTransactionReceipt', [expectedHash], signal);
    if (tx.pending) {if (rawReceipt !== null) fail('TRANSFER_RPC_RECEIPT'); return Object.freeze({status: 'pending', hash: expectedHash});}
    if (rawReceipt === null) return Object.freeze({status: 'unknown', hash: expectedHash});
    const r = receipt(rawReceipt, tx, plan), mined = await canonical({number: tx.blockNumber, hash: tx.blockHash}, signal, true);
    if(mined.number<BigInt(plan.observedBlockNumber))fail('TRANSFER_RPC_INCLUSION');
    if (r.effectiveGasPrice !== (mined.baseFee + BigInt(plan.maxPriorityFeePerGas) > BigInt(plan.maxFeePerGas) ? BigInt(plan.maxFeePerGas) : mined.baseFee + BigInt(plan.maxPriorityFeePerGas))) fail('TRANSFER_RPC_FEE_IDENTITY');
    if (tx.index >= BigInt(mined.transactions.length) || mined.transactions[Number(tx.index)] !== expectedHash) fail('TRANSFER_RPC_INCLUSION');
    const head = await latest(signal); if (mined.number > head.number) fail('TRANSFER_RPC_REORG');if(mined.number===head.number)sameBlock(mined,head);
    const finalizedValue = await rpc('eth_getBlockByNumber', ['finalized', false], signal);
    let finalized = null;
    if (finalizedValue !== null) {
      finalized = block(finalizedValue); if (finalized.number > head.number) fail('TRANSFER_RPC_FINALITY');if(finalized.number===head.number)sameBlock(finalized,head);
      await canonical(finalized, signal);
    }
    const repeatedTx = transaction(await rpc('eth_getTransactionByHash', [expectedHash], signal), plan, expectedHash);
    if (repeatedTx.pending || repeatedTx.blockHash !== tx.blockHash || repeatedTx.blockNumber !== tx.blockNumber || repeatedTx.index !== tx.index) fail('TRANSFER_RPC_REORG');
    sameReceipt(r, receipt(await rpc('eth_getTransactionReceipt', [expectedHash], signal), repeatedTx, plan));
    const repeatedBlock = await canonical(mined, signal, true);
    if (repeatedBlock.transactions[Number(tx.index)] !== expectedHash) fail('TRANSFER_RPC_REORG');
    let nextFinalized = finalized;
    if (finalized) {
      await canonical(finalized, signal);
      const next = await rpc('eth_getBlockByNumber', ['finalized', false], signal);
      if (next === null) fail('TRANSFER_RPC_FINALITY'); nextFinalized = block(next); nondecreasing(finalized, nextFinalized); await canonical(nextFinalized, signal);
    }
    const finalHead = await latest(signal); nondecreasing(head, finalHead);
    if (nextFinalized && nextFinalized.number > finalHead.number) fail('TRANSFER_RPC_FINALITY');
    if(nextFinalized?.number===finalHead.number)sameBlock(nextFinalized,finalHead);
    if (finalized) await canonical(finalized, signal);
    await chain(signal); freshClock(anchor, stamp());
    if (!finalized || finalized.number < mined.number) return Object.freeze({status: 'pending', hash: expectedHash});
    if (finalized.number === mined.number) sameBlock(finalized,mined);
    return Object.freeze({status: r.status === 1n ? 'success' : 'reverted', hash: expectedHash,
      blockNumber: mined.number.toString(), blockHash: mined.hash, finalizedBlockNumber: finalized.number.toString(),
      finalizedBlockHash: finalized.hash, gasUsed: r.gasUsed.toString(), effectiveGasPrice: r.effectiveGasPrice.toString()});
  }
  return Object.freeze({observe, recheck, broadcast, reconcile, stamp});
}
