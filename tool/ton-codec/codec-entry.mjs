// SPDX-License-Identifier: Apache-2.0
// Public TON serialization and observation only; no signing or network I/O.
import {Buffer} from 'buffer';
import {Cell} from '@ton/core/dist/boc/Cell.js';
import {beginCell} from '@ton/core/dist/boc/Builder.js';
import {Dictionary} from '@ton/core/dist/dict/Dictionary.js';
import {Address} from '@ton/core/dist/address/Address.js';
import {loadMessage,storeMessage} from '@ton/core/dist/types/Message.js';
import {loadTransaction} from '@ton/core/dist/types/Transaction.js';
import {loadCommonMessageInfo} from '@ton/core/dist/types/CommonMessageInfo.js';
import {loadStateInit} from '@ton/core/dist/types/StateInit.js';
export {Cell,beginCell,Dictionary,Address,loadMessage,storeMessage,loadTransaction};

const MAX_BOC_BYTES=65536,MAX_CELLS=4096,MAX_DEPTH=128,MAX_MESSAGES=256;
const fail=code=>{throw new Error(code);};
const freeze=object=>Object.freeze(object);
function strictBoc(bytes){
  if(bytes.length<11||bytes.length>MAX_BOC_BYTES||bytes.readUInt32BE(0)!==0xb5ee9c72)fail('UNSUPPORTED_TON_BOC');
  const flags=bytes[4],size=flags&7,offsetBytes=bytes[5];
  if(flags&0x38||size<1||size>4||offsetBytes<1||offsetBytes>4)fail('UNSUPPORTED_TON_BOC_FLAGS');
  let position=6;
  const number=length=>{if(position+length>bytes.length)fail('TRUNCATED_TON_BOC');const value=bytes.readUIntBE(position,length);position+=length;return value;};
  const cells=number(size),roots=number(size),absent=number(size),dataBytes=number(offsetBytes);
  if(cells<1||cells>MAX_CELLS||roots!==1||absent!==0||dataBytes<1)fail('UNSUPPORTED_TON_BOC_MEMBERSHIP');
  if(number(size)>=cells)fail('INVALID_TON_BOC_ROOT');
  const expected=position+((flags&0x80)?cells*offsetBytes:0)+dataBytes+((flags&0x40)?4:0);
  if(expected!==bytes.length)fail('TON_BOC_LENGTH_MISMATCH');
  const indexStart=position,indexBytes=(flags&0x80)?cells*offsetBytes:0,dataStart=position+indexBytes,dataEnd=dataStart+dataBytes;
  let cellPosition=dataStart;
  for(let i=0;i<cells;i++){
    if(cellPosition+2>dataEnd)fail('TRUNCATED_TON_CELL');
    const descriptor=bytes[cellPosition],bitDescriptor=bytes[cellPosition+1],refs=descriptor&7;
    // This narrow observer accepts ordinary, level-zero cells only. Cached
    // hashes/exotic/pruned proofs require a separately reviewed proof verifier.
    if(descriptor&0xf8||refs>4)fail('UNSUPPORTED_TON_CELL_DESCRIPTOR');
    cellPosition+=2+Math.ceil(bitDescriptor/2)+refs*size;
    if(cellPosition>dataEnd)fail('TRUNCATED_TON_CELL');
    if(indexBytes&&bytes.readUIntBE(indexStart+i*offsetBytes,offsetBytes)!==cellPosition-dataStart)fail('INVALID_TON_BOC_INDEX');
  }
  if(cellPosition!==dataEnd)fail('UNUSED_TON_CELL_DATA');
  const parsed=Cell.fromBoc(bytes);
  if(parsed.length!==1||parsed[0].isExotic||parsed[0].depth()>MAX_DEPTH)fail('UNSUPPORTED_TON_BOC_ROOT');
  const seen=new Set(),pending=[parsed[0]];
  while(pending.length){const cell=pending.pop();if(seen.has(cell))continue;seen.add(cell);if(cell.isExotic)fail('EXOTIC_TON_CELL_UNSUPPORTED');for(const ref of cell.refs)pending.push(ref);}
  if(seen.size!==cells)fail('UNREACHABLE_TON_BOC_CELL');
  return parsed[0];
}
function fromBase64(encoded){
  if(typeof encoded!=='string'||encoded.length>4*Math.ceil(MAX_BOC_BYTES/3)||! /^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(encoded)||!encoded.length)fail('INVALID_TON_BOC_BASE64');
  const bytes=Buffer.from(encoded,'base64');if(bytes.toString('base64')!==encoded)fail('NONCANONICAL_TON_BOC_BASE64');return strictBoc(bytes);
}
function fromHex(encoded){
  if(typeof encoded!=='string'||encoded.length<2||encoded.length>MAX_BOC_BYTES*2||! /^(?:[a-fA-F0-9]{2})+$/.test(encoded))fail('INVALID_TON_TRANSACTION_HEX');
  return strictBoc(Buffer.from(encoded,'hex'));
}
// Official core parsing, with an additional exhausted-envelope check when a
// message body is by reference. Inline body bits/refs are deliberately retained.
function message(cell){
  if(cell.isExotic)fail('EXOTIC_TON_MESSAGE_UNSUPPORTED');
  const envelope=cell.beginParse();loadCommonMessageInfo(envelope);
  if(envelope.loadBit()){
    if(envelope.loadBit()){const init=envelope.loadRef().beginParse();loadStateInit(init);init.endParse();}
    else loadStateInit(envelope);
  }
  if(envelope.loadBit()){envelope.loadRef();envelope.endParse();}
  return loadMessage(cell.beginParse());
}
// TEP-467: src=addr_none, import_fee=0, init absent, body by reference.
// This is an external message identity, NOT a transaction hash or receipt.
function normalizedHash(parsed){
  if(parsed.info.type!=='external-in')fail('EXTERNAL_IN_MESSAGE_REQUIRED');
  return beginCell().store(storeMessage({...parsed,info:{...parsed.info,src:undefined,importFee:0n},init:null},{forceRef:true})).endCell().hash().toString('hex');
}
export function normalizeExternalBoc(encoded){
  const root=fromBase64(encoded),parsed=message(root);
  return freeze({messageHash:normalizedHash(parsed),destination:parsed.info.dest.toRawString()});
}
function messageSummary(cell){
  const parsed=message(cell),info=parsed.info,internal=info.type==='internal';
  return freeze({hash:cell.hash().toString('hex'),normalizedHash:info.type==='external-in'?normalizedHash(parsed):null,type:info.type,source:info.type==='external-in'?null:info.src.toRawString(),destination:info.type==='external-out'?null:info.dest.toRawString(),value:internal?info.value.coins.toString():null,bounced:internal?info.bounced:false,bounce:internal?info.bounce:false,bodyEmpty:parsed.body.bits.length===0&&parsed.body.refs.length===0,hasInit:parsed.init!=null,extraCurrency:internal?(info.value.other?.size??0)>0:false});
}
function descriptionSummary(description){
  const compute=description.computePhase,action=description.actionPhase;
  return freeze({type:description.type,aborted:description.aborted??null,destroyed:description.destroyed??null,computePhase:compute?freeze({type:compute.type,success:compute.success??null,exitCode:compute.exitCode??null,reason:compute.reason??null}):null,actionPhase:action?freeze({success:action.success,valid:action.valid,noFunds:action.noFunds,resultCode:action.resultCode,totalActions:action.totalActions,skippedActions:action.skippedActions,messagesCreated:action.messagesCreated}):null,bouncePhase:description.bouncePhase?freeze({type:description.bouncePhase.type}):null});
}
const rawMessageValue={parse:slice=>slice.loadRef(),serialize:(cell,builder)=>builder.storeRef(cell)};
export function inspectTransaction(rawHex){
  const root=fromHex(rawHex),slice=root.beginParse(),transaction=loadTransaction(slice);slice.endParse();
  if(transaction.outMessagesCount>MAX_MESSAGES)fail('TON_MESSAGE_LIMIT_EXCEEDED');
  // Retain original refs: loadTransaction's parsed messages cannot recover the
  // original inline/ref layout, so reserialization is forbidden for their hash.
  const messages=root.refs[0].beginParse(),inCell=messages.loadMaybeRef(),outCells=messages.loadDict(Dictionary.Keys.Uint(15),rawMessageValue);messages.endParse();
  if(outCells.size!==transaction.outMessagesCount||Boolean(inCell)!==Boolean(transaction.inMessage))fail('TON_TRANSACTION_MESSAGE_COUNT_MISMATCH');
  const outMessages=[...outCells.keys()].sort((a,b)=>a-b).map(key=>messageSummary(outCells.get(key)));
  return freeze({hash:root.hash().toString('hex'),accountHash:transaction.address.toString(16).padStart(64,'0'),lt:transaction.lt.toString(),now:transaction.now,outMessagesCount:transaction.outMessagesCount,description:descriptionSummary(transaction.description),inMessage:inCell?messageSummary(inCell):null,outMessages:freeze(outMessages)});
}
