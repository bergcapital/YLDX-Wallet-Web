// SPDX-License-Identifier: Apache-2.0
export const CHAIN = Object.freeze({id:'0xaa36a7', decimal:11155111, name:'Sepolia', currency:'ETH'});
export const UINT256_MAX = (1n << 256n) - 1n;
export function address(value) {
  if (typeof value !== 'string' || !/^0x[0-9a-f]{40}$/.test(value) || /^0x0{40}$/.test(value)) {
    throw new Error('Use a non-zero, lowercase 0x address (40 hex characters). ENS is not supported.');
  }
  return value;
}
export function quantity(value) {
  if (typeof value !== 'string' || value.length > 66 || !/^0x(?:0|[1-9a-f][0-9a-f]*)$/i.test(value)) throw new Error('Invalid RPC quantity.');
  return BigInt(value);
}
export function uintWord(value) {
  if (typeof value !== 'string' || !/^0x[0-9a-fA-F]{64}$/.test(value)) throw new Error('Invalid token response.');
  return BigInt(value);
}
export function decimals(value) {
  if (!Number.isInteger(value) || value < 0 || value > 36) throw new Error('Unsupported token decimals (0–36 only).');
  return value;
}
export function parseUnits(text, precision) {
  decimals(precision);
  if (typeof text !== 'string' || text.length > 120 || !/^(?:0|[1-9][0-9]*)(?:\.[0-9]+)?$/.test(text)) throw new Error('Enter an exact positive amount using a decimal point.');
  const [whole, fraction=''] = text.split('.');
  if (fraction.length > precision) throw new Error('Amount has more decimal places than this token.');
  const units = BigInt(whole) * 10n ** BigInt(precision) + BigInt((fraction.padEnd(precision, '0')) || '0');
  if (units <= 0n || units > UINT256_MAX) throw new Error('Amount is outside the supported range.');
  return units;
}
export function formatUnits(units, precision) {
  decimals(precision);
  const s = units.toString().padStart(precision + 1, '0');
  if (!precision) return s;
  return `${s.slice(0,-precision)}.${s.slice(-precision)}`.replace(/\.?0+$/, '');
}
export function balanceOf(owner) { return '0x70a08231' + address(owner).slice(2).padStart(64,'0'); }
export function transferData(recipient, units) {
  address(recipient);
  if (typeof units !== 'bigint' || units <= 0n || units > UINT256_MAX) throw new Error('Invalid token amount.');
  return '0xa9059cbb' + recipient.slice(2).padStart(64,'0') + units.toString(16).padStart(64,'0');
}
export function tokenLabel(text) {
  if (typeof text !== 'string' || !/^[a-zA-Z0-9][a-zA-Z0-9 ._/-]{0,31}$/.test(text)) throw new Error('Use a short Latin token label (up to 32 characters).');
  return text;
}
export function txHash(value) {
  if (typeof value !== 'string' || !/^0x[0-9a-fA-F]{64}$/.test(value)) throw new Error('No valid transaction hash was returned.');
  return value.toLowerCase();
}
export const TRANSFER_TOPIC='0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef';
const rpcAddress=value=>address(typeof value==='string'?value.toLowerCase():value);
export function verifyTransaction(record,hash,tx){
  if(!tx||typeof tx!=='object'||txHash(tx.hash)!==hash||rpcAddress(tx.from)!==record.owner||rpcAddress(tx.to)!==record.contract||quantity(tx.chainId)!==BigInt(CHAIN.decimal)||quantity(tx.value)!==0n||typeof tx.input!=='string'||tx.input.toLowerCase()!==transferData(record.recipient,parseUnits(record.amount,record.decimals)))throw new Error('Transaction does not match this reviewed token transfer.');
  const nonce=quantity(tx.nonce),gas=quantity(tx.gas),gasPrice=quantity(tx.gasPrice);
  if(!record.legacy&&(nonce!==BigInt(record.nonce)||gas!==BigInt(record.gas)||gasPrice!==BigInt(record.gasPrice)))throw new Error('Transaction nonce or approved fee differs from the saved review.');
  if(tx.blockHash!=null){txHash(tx.blockHash);const number=quantity(tx.blockNumber);if(!record.legacy&&number<=BigInt(record.preparedBlock))throw new Error('Transaction is already in or predates the observed review block.');quantity(tx.transactionIndex);}
  else if(tx.blockNumber!=null)throw new Error('Invalid transaction block context.');
  return {nonce,gas,gasPrice};
}
export function verifyReceipt(record,hash,tx,receipt,block,finalized){
  const context=verifyTransaction(record,hash,tx);
  if(!receipt||txHash(receipt.transactionHash)!==hash||rpcAddress(receipt.from)!==record.owner||rpcAddress(receipt.to)!==record.contract||receipt.contractAddress!=null)throw new Error('Receipt does not match this transfer.');
  const number=quantity(receipt.blockNumber),blockHash=txHash(receipt.blockHash),index=quantity(receipt.transactionIndex);
  if(tx.blockHash==null||txHash(tx.blockHash)!==blockHash||quantity(tx.blockNumber)!==number||quantity(tx.transactionIndex)!==index)throw new Error('Transaction and receipt disagree.');
  const status=quantity(receipt.status),gasUsed=quantity(receipt.gasUsed),price=quantity(receipt.effectiveGasPrice);
  if((status!==0n&&status!==1n)||gasUsed===0n||gasUsed>context.gas||price!==context.gasPrice)throw new Error('Invalid receipt status or fee.');
  if(!Array.isArray(receipt.logs)||receipt.logs.length>512)throw new Error('Unsupported receipt log count.');
  const seen=new Set();let matches=0;
  for(const log of receipt.logs){
    if(log.removed!==false||txHash(log.transactionHash)!==hash||txHash(log.blockHash)!==blockHash||quantity(log.blockNumber)!==number||quantity(log.transactionIndex)!==index||!Array.isArray(log.topics)||log.topics.length>4||typeof log.data!=='string'||log.data.length>8194||!/^0x(?:[0-9a-fA-F]{2})*$/.test(log.data))throw new Error('Invalid receipt log.');
    const logIndex=quantity(log.logIndex).toString();if(seen.has(logIndex))throw new Error('Duplicate receipt log.');seen.add(logIndex);for(const topic of log.topics)txHash(topic);
    if(rpcAddress(log.address)===record.contract&&log.topics[0]?.toLowerCase()===TRANSFER_TOPIC){
      if(log.topics.length!==3||log.topics[1].toLowerCase()!=='0x'+record.owner.slice(2).padStart(64,'0')||log.topics[2].toLowerCase()!=='0x'+record.recipient.slice(2).padStart(64,'0')||uintWord(log.data)!==parseUnits(record.amount,record.decimals))throw new Error('Token Transfer event differs from the reviewed amount or recipient.');matches++;
    }
  }
  if(status===1n&&matches!==1)throw new Error('An exact token Transfer event is required; success status alone is insufficient.');
  if(status===0n&&receipt.logs.length!==0)throw new Error('Reverted transaction unexpectedly contains logs.');
  if(!block||quantity(block.number)!==number||txHash(block.hash)!==blockHash||!Array.isArray(block.transactions)||block.transactions.length>10000) return {status:'reorg'};
  if(index>=BigInt(block.transactions.length)||txHash(block.transactions[Number(index)])!==hash)return {status:'reorg'};
  if(record.blockHash&&record.blockHash!==blockHash&&record.status!=='reorg')return {status:'reorg'};
  const finalizedNumber=finalized==null?null:quantity(finalized.number);if(finalized!=null)txHash(finalized.hash);
  if(finalizedNumber===number&&txHash(finalized.hash)!==blockHash)return {status:'reorg'};
  return {status:record.legacy?'unknown':finalizedNumber!==null&&finalizedNumber>=number?(status===1n?'success':'reverted'):'mined',blockNumber:number.toString(),blockHash,feeWei:(gasUsed*price).toString()};
}
