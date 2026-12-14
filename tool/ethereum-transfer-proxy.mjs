// SPDX-License-Identifier: Apache-2.0
// Fixed-provider relay for canonical native ETH only. No signing/custody/retries.
import {decodeSignedEthereumTransfer} from '../web/ethereum-signed-transfer.mjs';
import {exact, strictTransferJson, hexQuantity, hash} from '../web/ethereum-transfer-values.mjs';
import {normalizeEthereumTransferAddress} from '../web/ethereum-transfer-domain.mjs';
export const ETHEREUM_TRANSFER_RPC_URL = 'https://ethereum-rpc.publicnode.com';
export class TransferProxyError extends Error {constructor(status = 400) {super('Ethereum transfer request could not be verified.'); this.status = status;}}
const need = (v, status) => {if (!v) throw new TransferProxyError(status);};
const address = v => {try {return normalizeEthereumTransferAddress(v);} catch {throw new TransferProxyError();}};
const tag = v => {need(typeof v === 'string' && v.length <= 18); try {hexQuantity(v);} catch {throw new TransferProxyError();} return v;};
function params(value) {
  need(Array.isArray(value)&&Object.getPrototypeOf(value)===Array.prototype);
  const d=Object.getOwnPropertyDescriptors(value),n=d.length?.value;
  need(Number.isInteger(n)&&n>=0&&n<=2&&Reflect.ownKeys(d).length===n+1);
  for(let i=0;i<n;i++)need(d[i]&&Object.hasOwn(d[i],'value')&&d[i].enumerable);
  return Array.from({length:n},(_,i)=>d[i].value);
}
export function ethereumTransferRpcRequest(value) {
  try {
    const r = exact(value, ['jsonrpc', 'id', 'method', 'params']);
    need(r.jsonrpc === '2.0' && Number.isSafeInteger(r.id) && r.id >= 1 && r.id <= 1000000000 && Array.isArray(r.params));
    const p = params(r.params); let signedHash = null;
    switch (r.method) {
      case 'eth_chainId': case 'eth_maxPriorityFeePerGas': need(p.length === 0); break;
      case 'eth_getBlockByNumber': need(p.length === 2 && p[1] === false); if (!['latest', 'finalized'].includes(p[0])) tag(p[0]); break;
      case 'eth_getBalance': case 'eth_getCode': need(p.length === 2); address(p[0]); tag(p[1]); break;
      case 'eth_getTransactionCount': need(p.length === 2); address(p[0]); if (p[1] !== 'pending') tag(p[1]); break;
      case 'eth_getTransactionByHash': case 'eth_getTransactionReceipt': need(p.length === 1); hash(p[0]); break;
      case 'eth_estimateGas': {
        need(p.length === 2); tag(p[1]); const tx = exact(p[0], ['from', 'to', 'value', 'data']);
        address(tx.from); const to = address(tx.to); need(BigInt(to) >= 65536n && tx.data === '0x' && hexQuantity(tx.value) > 0n);p[0]=Object.freeze(tx); break;
      }
      case 'eth_sendRawTransaction': need(p.length === 1); signedHash = decodeSignedEthereumTransfer(p[0]).hash; break;
      default: throw new TransferProxyError();
    }
    return Object.freeze({request:Object.freeze({jsonrpc:'2.0',id:r.id,method:r.method,params:Object.freeze(p)}),signedHash});
  } catch {throw new TransferProxyError();}
}
export function createEthereumTransferProxy({fetchImpl = globalThis.fetch, enabled = false} = {}) {
  need(typeof fetchImpl === 'function' && typeof enabled === 'boolean');
  return async function readOrRelay(value, signal) {
    need(enabled, 503); const {request, signedHash} = ethereumTransferRpcRequest(value);
    let reader;
    try {
      signal?.throwIfAborted();
      const response = await fetchImpl(ETHEREUM_TRANSFER_RPC_URL, {method: 'POST', credentials: 'omit', cache: 'no-store', redirect: 'error', referrerPolicy: 'no-referrer', signal,
        headers: {Accept: 'application/json', 'Content-Type': 'application/json'}, body: JSON.stringify(request)});
      need(response.status === 200 && response.redirected !== true && response.headers.get('content-type')?.split(';')[0].trim().toLowerCase() === 'application/json', 502);
      const length = response.headers.get('content-length'); need(length === null || /^\d+$/.test(length) && Number(length) <= 1048576, 502);
      reader = response.body?.getReader(); need(reader, 502); let size = 0; const parts = [];
      for (;;) {signal?.throwIfAborted(); const part = await reader.read(); signal?.throwIfAborted(); if (part.done) break; need(part.value instanceof Uint8Array, 502); size += part.value.byteLength; need(size <= 1048576, 502); parts.push(part.value);}
      const bytes = new Uint8Array(size); let at = 0; for (const part of parts) {bytes.set(part, at); at += part.length;}
      const result = exact(strictTransferJson(new TextDecoder('utf-8', {fatal: true}).decode(bytes)), ['jsonrpc', 'id', 'result']);
      need(result.jsonrpc === '2.0' && result.id === request.id, 502);
      if (signedHash !== null) need(hash(result.result) === signedHash, 502);
      signal?.throwIfAborted(); return result;
    } catch {throw new TransferProxyError(502);}
    finally {try {await reader?.cancel(); reader?.releaseLock();} catch {}}
  };
}
