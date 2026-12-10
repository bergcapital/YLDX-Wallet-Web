// SPDX-License-Identifier: Apache-2.0
// Only unsigned/public transfer metadata. No seed, key, signature or account token.
import {CHAIN,address,decimals,parseUnits,tokenLabel,txHash,quantity} from './domain.mjs';
const key='yldx-wallet-review-transfer-v1'; // Keep the old key and lock: old tabs fail closed on v2.
export const HISTORY_LIMIT=64;
export const TERMINAL=new Set(['success','reverted','rejected']);
export function emptyHistory(){return {schema:'yldx.wallet.history.v2',records:[],nonceFloors:{}};}
const decimal=(value)=>{if(typeof value!=='string'||!/^(0|[1-9][0-9]*)$/.test(value)||value.length>78)throw new Error('Invalid saved integer.');return quantity('0x'+BigInt(value).toString(16)).toString();};
export function restoreRecord(previous,legacy=false){
  if(!previous||!['awaiting-wallet','unknown','submitted','pending','mined','reorg','success','reverted','rejected'].includes(previous.status)||previous.chain!==CHAIN.id)throw new Error('Saved transfer record needs manual review.');
  address(previous.owner);address(previous.contract);address(previous.recipient);tokenLabel(previous.label);decimals(previous.decimals);parseUnits(previous.amount,previous.decimals);
  if(!legacy&&(typeof previous.id!=='string'||!/^[a-zA-Z0-9-]{1,64}$/.test(previous.id)||!Number.isSafeInteger(previous.createdAt)||previous.createdAt<0))throw new Error('Invalid saved identity.');
  const isLegacy=legacy||previous.legacy===true;
  const record={id:legacy?'legacy-v1':previous.id,createdAt:legacy?0:previous.createdAt,legacy:isLegacy,status:previous.status==='awaiting-wallet'?'unknown':previous.status,chain:CHAIN.id,owner:previous.owner,contract:previous.contract,recipient:previous.recipient,label:previous.label,decimals:previous.decimals,amount:previous.amount,hash:previous.hash==null?null:txHash(previous.hash),nonce:isLegacy?null:decimal(previous.nonce),gas:isLegacy?null:decimal(previous.gas),gasPrice:isLegacy?null:decimal(previous.gasPrice),preparedBlock:isLegacy?null:decimal(previous.preparedBlock),blockNumber:previous.blockNumber==null?null:decimal(previous.blockNumber),blockHash:previous.blockHash==null?null:txHash(previous.blockHash),feeWei:previous.feeWei==null?null:decimal(previous.feeWei)};
  if(isLegacy&&!['unknown','rejected'].includes(record.status))record.status='unknown';
  if(!isLegacy&&(BigInt(record.nonce)>((1n<<64n)-1n)||BigInt(record.gas)<21000n||BigInt(record.gas)>3000000n||BigInt(record.gasPrice)===0n))throw new Error('Invalid saved transaction context.');
  if(['success','reverted','mined'].includes(record.status)&&(!record.hash||!record.blockHash||record.blockNumber===null||record.feeWei===null))throw new Error('Incomplete saved receipt.');
  return record;
}
export function loadHistory(value){
  if(value==null)return emptyHistory();
  if(value.schema!=='yldx.wallet.history.v2'){const h=emptyHistory();h.records=[restoreRecord(value,true)];return h;}
  if(!Array.isArray(value.records)||value.records.length>HISTORY_LIMIT||!value.nonceFloors||typeof value.nonceFloors!=='object'||Array.isArray(value.nonceFloors)||Object.keys(value.nonceFloors).length>HISTORY_LIMIT)throw new Error('Saved history needs manual review.');
  const records=value.records.map(r=>restoreRecord(r));if(new Set(records.map(r=>r.id)).size!==records.length)throw new Error('Duplicate saved transfer identity.');
  const nonceFloors={};for(const [owner,floor]of Object.entries(value.nonceFloors)){address(owner);nonceFloors[owner]=decimal(floor);}
  for(const r of records)if(['success','reverted'].includes(r.status)&&BigInt(nonceFloors[r.owner]??'0')<=BigInt(r.nonce))throw new Error('Saved nonce floor is missing.');
  return {schema:'yldx.wallet.history.v2',records,nonceFloors};
}
export function removeCompleted(history,reviewed){
  if(!Array.isArray(reviewed)||!reviewed.length||reviewed.length>HISTORY_LIMIT||new Set(reviewed.map(r=>r?.id)).size!==reviewed.length)throw new Error('Review completed records before removal.');
  for(const item of reviewed){const current=history.records.find(r=>r.id===item.id);if(!current||!TERMINAL.has(current.status)||JSON.stringify(current)!==JSON.stringify(item))throw new Error('Reviewed history changed; review it again.');}
  const ids=new Set(reviewed.map(r=>r.id));return {...history,records:history.records.filter(r=>!ids.has(r.id))};
}
export function publicJournal(storage,locks=()=>globalThis.navigator?.locks){
  const target=()=>typeof storage==='function'?storage():storage;
  return {
    async exclusive(operation){let manager;try{manager=typeof locks==='function'?locks():locks;}catch{throw new Error('Browser transaction locking is unavailable. Sending is disabled.');}if(!manager||typeof manager.request!=='function')throw new Error('Browser transaction locking is unavailable. Sending is disabled.');return manager.request('yldx-wallet-review-transfer-v1',{mode:'exclusive',ifAvailable:true},async lock=>{if(!lock)throw new Error('Another wallet tab is processing a transfer.');return operation();});},
    load(){try{const raw=target().getItem(key);if(raw===null)return null;if(typeof raw!=='string'||raw.length>96000)throw new Error();return JSON.parse(raw);}catch{throw new Error('Saved public transfer journal is unavailable or needs manual review.');}},
    save(record){const raw=JSON.stringify(record);if(raw.length>96000)throw new Error('Transfer record too large.');target().setItem(key,raw);if(target().getItem(key)!==raw)throw new Error('Transfer record did not persist.');}
  };
}
