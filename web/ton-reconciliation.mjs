// SPDX-License-Identifier: Apache-2.0
// Provider-observed TON native-message receipt, never account credit or
// proof of a commercial payment. The injected codec parses official @ton/core
// cells locally; this module has no network, signing or persistence APIs.
import {prepareMainnetTonTransfer,TON_MAINNET_NETWORK,prepareTonTransfer,formatNanoTon,parseTonAddress,TON_TESTNET_NETWORK} from './ton-domain.mjs';

export const TON_RECEIPT_STATUS='OBSERVED_TESTNET_RECEIPT';
export const TON_RECEIPT_VERIFICATION='RAW_TRANSACTION_LINKED_NATIVE_RECEIPT_V1';
const MAX_RAW_HEX=128*1024*2;
const HASH=/^[0-9a-f]{64}$/;
const QUANTITY=/^(?:0|[1-9][0-9]*)$/;

class Unconfirmed extends Error {
  constructor(reason){super(reason);this.reason=reason;}
}
function requireProof(condition,reason){if(!condition)throw new Unconfirmed(reason);}
function object(value,required,allowed=required,reason='INVALID_OBSERVATION'){
  requireProof(value!==null&&typeof value==='object'&&!Array.isArray(value)&&[Object.prototype,null].includes(Object.getPrototypeOf(value)),reason);
  const keys=Reflect.ownKeys(value);
  requireProof(keys.length<=64,reason);
  for(const key of keys){
    const descriptor=Object.getOwnPropertyDescriptor(value,key);
    requireProof(typeof key==='string'&&allowed.includes(key)&&descriptor&&'value' in descriptor&&descriptor.enumerable===true,reason);
  }
  for(const key of required)requireProof(Object.hasOwn(value,key),reason);
  return value;
}
function recordObject(value,network,prepare){
  requireProof(value!==null&&typeof value==='object'&&!Array.isArray(value)&&[Object.prototype,null].includes(Object.getPrototypeOf(value)),'INVALID_RECORD');
  const keys=Reflect.ownKeys(value);
  requireProof(keys.length<=32,'INVALID_RECORD');
  for(const key of keys){
    const descriptor=Object.getOwnPropertyDescriptor(value,key);
    requireProof(typeof key==='string'&&descriptor&&'value' in descriptor&&descriptor.enumerable===true,'INVALID_RECORD');
  }
  for(const key of ['id','createdAt','network','owner','recipient','amount','validUntil','intent','messageHash'])requireProof(Object.hasOwn(value,key),'INVALID_RECORD');
  requireProof(typeof value.id==='string'&&/^[a-zA-Z0-9-]{1,64}$/.test(value.id)&&value.network===network,'INVALID_RECORD');
  requireProof(typeof value.amount==='string'&&/^[1-9][0-9]{0,19}$/.test(value.amount)&&typeof value.intent==='string'&&value.intent.length<=1024,'INVALID_RECORD');
  timestamp(value.createdAt,'INVALID_RECORD');timestamp(value.validUntil,'INVALID_RECORD');
  requireProof(typeof value.messageHash==='string'&&HASH.test(value.messageHash),'MISSING_MESSAGE_IDENTITY');
  try{
    const prepared=prepare({account:{chain:value.network,address:value.owner},recipient:value.recipient,amount:formatNanoTon(BigInt(value.amount)),nowSeconds:value.createdAt,validForSeconds:value.validUntil-value.createdAt});
    requireProof(prepared.request.from===value.owner&&prepared.request.messages[0].address===value.recipient&&prepared.request.messages[0].amount===value.amount&&prepared.intent===value.intent,'INVALID_RECORD');
  }catch(error){if(error instanceof Unconfirmed)throw error;throw new Unconfirmed('INVALID_RECORD');}
  return value;
}
function array(value,maximum,reason='INVALID_OBSERVATION'){
  requireProof(Array.isArray(value)&&Object.getPrototypeOf(value)===Array.prototype&&value.length<=maximum,reason);
  requireProof(Reflect.ownKeys(value).length===value.length+1,reason);
  for(let i=0;i<value.length;i++){
    const descriptor=Object.getOwnPropertyDescriptor(value,String(i));
    requireProof(descriptor&&'value' in descriptor&&descriptor.enumerable===true,reason);
  }
  return value;
}
function hash(value,reason){requireProof(typeof value==='string'&&HASH.test(value),reason);return value;}
function timestamp(value,reason){requireProof(Number.isSafeInteger(value)&&value>=0,reason);return value;}
function rawAddress(value,reason){
  try{const parsed=parseTonAddress(value,{allowRaw:true});requireProof(parsed.raw===value&&parsed.friendly===null,reason);return parsed;}
  catch(error){if(error instanceof Unconfirmed)throw error;throw new Unconfirmed(reason);}
}
function block(value){
  object(value,['workchain','shard','seqno']);
  requireProof(value.workchain===0&&typeof value.shard==='string'&&/^[0-9a-f]{16}$/.test(value.shard)&&Number.isSafeInteger(value.seqno)&&value.seqno>0,'BLOCK_NETWORK_UNCONFIRMED');
  return value;
}
const blockKey=value=>`${value.workchain}:${value.shard}:${value.seqno}`;
function publicNode(value){
  object(value,['emulated','transaction','children']);
  requireProof(value.emulated===false,'TRACE_NOT_FINAL');
  object(value.transaction,['raw','hash','account','block']);
  object(value.transaction.account,['address']);
  requireProof(typeof value.transaction.raw==='string'&&value.transaction.raw.length>0&&value.transaction.raw.length<=MAX_RAW_HEX&&/^(?:[0-9a-fA-F]{2})+$/.test(value.transaction.raw),'INVALID_TRANSACTION');
  hash(value.transaction.hash,'INVALID_TRANSACTION');
  rawAddress(value.transaction.account.address,'INVALID_TRANSACTION');
  block(value.transaction.block);
  array(value.children,16);
  return value;
}
function codecObject(value,reason,allowModule=false){
  requireProof(value!==null&&typeof value==='object'&&!Array.isArray(value)&&[Object.prototype,null].includes(Object.getPrototypeOf(value)),reason);
  for(const key of Reflect.ownKeys(value)){
    const descriptor=Object.getOwnPropertyDescriptor(value,key);
    if(allowModule&&key===Symbol.toStringTag&&descriptor&&'value' in descriptor&&descriptor.value==='Module')continue;
    requireProof(typeof key==='string'&&descriptor&&'value' in descriptor,reason);
  }
  return value;
}
function inspect(node,codec,expectedAccount){
  let tx;
  try{tx=codec.inspectTransaction(node.transaction.raw);}
  catch{throw new Unconfirmed('CODEC_UNAVAILABLE');}
  codecObject(tx,'INVALID_TRANSACTION');
  requireProof(hash(tx.hash,'INVALID_TRANSACTION')===node.transaction.hash,'TRANSACTION_IDENTITY_MISMATCH');
  requireProof(tx.accountHash===expectedAccount.hash&&node.transaction.account.address===expectedAccount.raw,'TRANSACTION_IDENTITY_MISMATCH');
  requireProof(typeof tx.lt==='string'&&QUANTITY.test(tx.lt)&&tx.lt!=='0'&&tx.lt.length<=20,'INVALID_TRANSACTION');
  timestamp(tx.now,'INVALID_TRANSACTION');
  array(tx.outMessages,1,'UNSUPPORTED_TRANSACTION');
  return tx;
}
function successfulExecution(tx,expectedMessages){
  const description=codecObject(tx.description,'EXECUTION_UNCONFIRMED');
  requireProof(description.type==='generic'&&description.aborted===false&&description.destroyed===false&&(description.bouncePhase===undefined||description.bouncePhase===null),'EXECUTION_UNCONFIRMED');
  const compute=codecObject(description.computePhase,'EXECUTION_UNCONFIRMED');
  requireProof(compute.type==='vm'&&compute.success===true&&[0,1].includes(compute.exitCode),'EXECUTION_UNCONFIRMED');
  const action=description.actionPhase;
  if(action===undefined||action===null){requireProof(expectedMessages===0,'EXECUTION_UNCONFIRMED');return;}
  codecObject(action,'EXECUTION_UNCONFIRMED');
  requireProof(action.success===true&&action.valid===true&&action.noFunds===false&&action.resultCode===0&&action.skippedActions===0&&action.messagesCreated===expectedMessages&&action.totalActions===expectedMessages,'EXECUTION_UNCONFIRMED');
}
function plainNativeMessage(value,owner,recipient,amount){
  codecObject(value,'MESSAGE_MISMATCH');
  hash(value.hash,'MESSAGE_MISMATCH');
  requireProof(value.type==='internal'&&value.source===owner&&value.destination===recipient&&value.value===amount&&value.bounce===false&&value.bounced===false&&value.bodyEmpty===true&&value.hasInit===false&&value.extraCurrency===false,'MESSAGE_MISMATCH');
  return value;
}

/**
 * Exact two-transaction native receiving profile: executed sender, one plain
 * internal message, executed recipient, and no onward messages. Uninitialized
 * receivers, contract workflows, bounces, incomplete traces and provider errors
 * remain UNCONFIRMED. The caller retains its reservation and never auto-retries.
 * Only a hash is uploaded for lookup; no wallet response BOC is accepted here.
 */
function verify(input,network,prepare){
  try{
    object(input,['record','observation','codec'],undefined,'INVALID_ARGUMENTS');
    const record=recordObject(input.record,network,prepare),observation=object(input.observation,['network','messageHash','trace','blockHeaders','fetchedAt']);
    requireProof(observation.network===network,'NETWORK_MISMATCH');
    requireProof(hash(observation.messageHash,'MESSAGE_IDENTITY_MISMATCH')===record.messageHash,'MESSAGE_IDENTITY_MISMATCH');
    requireProof(typeof observation.fetchedAt==='string'&&observation.fetchedAt.length===24&&Number.isFinite(Date.parse(observation.fetchedAt))&&new Date(observation.fetchedAt).toISOString()===observation.fetchedAt,'INVALID_OBSERVATION');
    requireProof(Date.parse(observation.fetchedAt)>=record.createdAt*1000,'TIMING_UNCONFIRMED');
    const codec=codecObject(input.codec,'CODEC_UNAVAILABLE',true);
    requireProof(typeof codec.inspectTransaction==='function','CODEC_UNAVAILABLE');
    const root=publicNode(observation.trace);
    requireProof(root.children.length===1,'TRACE_INCOMPLETE_OR_UNSUPPORTED');
    const child=publicNode(root.children[0]);
    requireProof(child.children.length===0,'TRACE_INCOMPLETE_OR_UNSUPPORTED');
    requireProof(root.transaction.hash!==child.transaction.hash,'TRANSACTION_IDENTITY_MISMATCH');
    const headers=array(observation.blockHeaders,2),headerMap=new Map();
    for(const header of headers){
      object(header,['id','global_id']);
      const key=blockKey(block(header.id));
      requireProof(!headerMap.has(key)&&header.global_id===Number(network),'BLOCK_NETWORK_UNCONFIRMED');
      headerMap.set(key,header);
    }
    const usedBlocks=new Set([blockKey(root.transaction.block),blockKey(child.transaction.block)]);
    requireProof(headerMap.size===usedBlocks.size&&[...usedBlocks].every(key=>headerMap.has(key)),'BLOCK_NETWORK_UNCONFIRMED');
    const owner=rawAddress(record.owner,'INVALID_RECORD'),recipient=parseTonAddress(record.recipient);
    const senderTx=inspect(root,codec,owner),recipientTx=inspect(child,codec,recipient);
    requireProof(senderTx.now>=record.createdAt&&senderTx.now<=record.validUntil&&recipientTx.now>=senderTx.now&&recipientTx.now*1000<=Date.parse(observation.fetchedAt),'TIMING_UNCONFIRMED');
    successfulExecution(senderTx,1);successfulExecution(recipientTx,0);
    codecObject(senderTx.inMessage,'MESSAGE_IDENTITY_MISMATCH');
    requireProof(senderTx.inMessage.type==='external-in'&&senderTx.inMessage.destination===record.owner&&senderTx.inMessage.normalizedHash===record.messageHash,'MESSAGE_IDENTITY_MISMATCH');
    requireProof(senderTx.outMessages.length===1&&recipientTx.outMessages.length===0,'UNSUPPORTED_TRANSACTION');
    const outgoing=plainNativeMessage(senderTx.outMessages[0],record.owner,recipient.raw,record.amount);
    const incoming=plainNativeMessage(recipientTx.inMessage,record.owner,recipient.raw,record.amount);
    requireProof(outgoing.hash===incoming.hash,'MESSAGE_IDENTITY_MISMATCH');
    return Object.freeze({status:network===TON_TESTNET_NETWORK?TON_RECEIPT_STATUS:'OBSERVED_MAINNET_RECEIPT',recordId:record.id,intent:record.intent,network,owner:record.owner,recipient:record.recipient,amount:record.amount,messageHash:record.messageHash,transactionHash:senderTx.hash,recipientTransactionHash:recipientTx.hash,messageCellHash:outgoing.hash,fetchedAt:observation.fetchedAt,provider:network===TON_TESTNET_NETWORK?'tonapi-testnet':'tonapi-mainnet',verification:TON_RECEIPT_VERIFICATION});
  }catch(error){
    return Object.freeze({status:'UNCONFIRMED',reason:error instanceof Unconfirmed?error.reason:'VERIFICATION_UNAVAILABLE'});
  }
}

export function verifyTonNativeReceipt(input){return verify(input,TON_TESTNET_NETWORK,prepareTonTransfer);}
export function verifyMainnetTonNativeReceipt(input){return verify(input,TON_MAINNET_NETWORK,prepareMainnetTonTransfer);}
