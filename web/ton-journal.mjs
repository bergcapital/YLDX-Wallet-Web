// SPDX-License-Identifier: Apache-2.0
// Public TON intent metadata only. Never persist signed BOCs or keys.
import {TON_MAINNET_NETWORK,prepareMainnetTonTransfer,TON_TESTNET_NETWORK,TON_MAX_BOC_BYTES,prepareTonTransfer,formatNanoTon} from './ton-domain.mjs';

function journalProfile(network,prepareTonTransfer){
  const main=network===TON_MAINNET_NETWORK;
  const observed=main?'observed-mainnet-receipt':'observed-testnet-receipt';
  const receiptStatus=main?'OBSERVED_MAINNET_RECEIPT':'OBSERVED_TESTNET_RECEIPT';
  const provider=main?'tonapi-mainnet':'tonapi-testnet';
  const TON_JOURNAL_KEY=main?'yldx-ton-mainnet-transfer-v1':'yldx-ton-testnet-transfer-v1';
  const TON_HISTORY_LIMIT=64;
  // Freeze membership itself: freezing a Set would still allow .add('unknown').
  const TON_TERMINAL=Object.freeze({has:status=>status==='rejected'||status===observed});
  const SCHEMA=main?'yldx.ton-mainnet-journal.v1':'yldx.ton-native-journal.v1';
  const STATUSES=new Set(['awaiting-wallet','unknown','submitted-unverified',observed,'rejected']);
  const RECORD_FIELDS=['id','createdAt','updatedAt','status','network','owner','recipient','amount','validUntil','intent','responseBytes','messageHash','receipt'];
  const RECEIPT_FIELDS=['status','recordId','intent','network','owner','recipient','amount','messageHash','transactionHash','recipientTransactionHash','messageCellHash','fetchedAt','provider','verification'];
  const isHash=value=>typeof value==='string'&&/^[0-9a-f]{64}$/.test(value);

  function exactFields(value,keys){
    if(!value||typeof value!=='object'||Array.isArray(value)||![Object.prototype,null].includes(Object.getPrototypeOf(value)))throw new Error('Invalid public TON journal data.');
    if(Reflect.ownKeys(value).length!==keys.length)throw new Error('Unexpected public TON journal fields.');
    for(const key of keys){
      const descriptor=Object.getOwnPropertyDescriptor(value,key);
      if(!descriptor||!('value' in descriptor)||descriptor.enumerable!==true)throw new Error('Invalid public TON journal fields.');
    }
  }
  /** Validate saved evidence shape and binding only; this does NOT query the chain. */
  function validateStoredTonReceipt(receipt,record){
    exactFields(receipt,RECEIPT_FIELDS);
    if(receipt.status!==receiptStatus||receipt.recordId!==record.id||receipt.intent!==record.intent||receipt.network!==network||receipt.network!==record.network||receipt.owner!==record.owner||receipt.recipient!==record.recipient||receipt.amount!==record.amount||receipt.messageHash!==record.messageHash)throw new Error('TON receipt evidence does not match the saved intent.');
    for(const key of ['messageHash','transactionHash','recipientTransactionHash','messageCellHash'])if(!isHash(receipt[key]))throw new Error('Invalid public TON receipt hash.');
    if(receipt.provider!==provider||receipt.verification!=='RAW_TRANSACTION_LINKED_NATIVE_RECEIPT_V1'||typeof receipt.fetchedAt!=='string'||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(receipt.fetchedAt))throw new Error('Unsupported TON receipt evidence source.');
    const timestamp=Date.parse(receipt.fetchedAt);
    if(!Number.isFinite(timestamp)||new Date(timestamp).toISOString()!==receipt.fetchedAt)throw new Error('Invalid public TON receipt observation time.');
    return {...receipt};
  }
  function validateRecord(value,restoring){
    exactFields(value,RECORD_FIELDS);
    if(typeof value.id!=='string'||!/^[a-zA-Z0-9-]{1,64}$/.test(value.id)||!STATUSES.has(value.status)||value.network!==network)throw new Error('Invalid public TON submission identity.');
    if(!Number.isSafeInteger(value.createdAt)||value.createdAt<0||!Number.isSafeInteger(value.updatedAt)||value.updatedAt<value.createdAt||!Number.isSafeInteger(value.validUntil))throw new Error('Invalid public TON submission time.');
    if(typeof value.amount!=='string'||!/^[1-9][0-9]{0,19}$/.test(value.amount))throw new Error('Invalid public TON amount.');
    const expected=prepareTonTransfer({account:{chain:value.network,address:value.owner},recipient:value.recipient,amount:formatNanoTon(BigInt(value.amount)),nowSeconds:value.createdAt,validForSeconds:value.validUntil-value.createdAt});
    if(expected.request.from!==value.owner||expected.request.messages[0].address!==value.recipient||expected.intent!==value.intent)throw new Error('Public TON journal intent differs from its fields.');
    if(value.responseBytes!==null&&(!Number.isSafeInteger(value.responseBytes)||value.responseBytes<4||value.responseBytes>TON_MAX_BOC_BYTES))throw new Error('Invalid public TON response size.');
    if(value.messageHash!==null&&(!isHash(value.messageHash)||value.responseBytes===null))throw new Error('Invalid public TON external-message identity.');
    if(['submitted-unverified',observed].includes(value.status)&&(value.responseBytes===null||value.messageHash===null))throw new Error('Missing unverified wallet-response identity.');
    if(['awaiting-wallet','rejected'].includes(value.status)&&(value.responseBytes!==null||value.messageHash!==null||value.receipt!==null))throw new Error('Unexpected public TON response metadata.');
    const receipt=value.receipt===null?null:validateStoredTonReceipt(value.receipt,value);
    if(value.status===observed&&receipt===null)throw new Error('Missing observed TON receipt evidence.');
    return {...value,receipt,status:restoring&&value.status==='awaiting-wallet'?'unknown':value.status};
  }
  function validateHistory(value,restoring){
    if(value==null)return emptyTonHistory();
    exactFields(value,['schema','records']);
    if(value.schema!==SCHEMA||!Array.isArray(value.records)||value.records.length>TON_HISTORY_LIMIT)throw new Error('Saved TON public history needs manual review.');
    const keys=Reflect.ownKeys(value.records);
    if(keys.length!==value.records.length+1)throw new Error('Invalid public TON record list.');
    const records=[];
    for(let i=0;i<value.records.length;i++){
      const descriptor=Object.getOwnPropertyDescriptor(value.records,String(i));
      if(!descriptor||!('value' in descriptor))throw new Error('Invalid public TON record list.');
      records.push(validateRecord(descriptor.value,restoring));
    }
    const hashes=records.filter(record=>record.messageHash!==null).map(record=>record.messageHash);
    // A historical observation can later become unknown; retain both fences if a
    // newer submission already exists. At most one never-observed intent may enter.
    if(new Set(records.map(record=>record.id)).size!==records.length||new Set(hashes).size!==hashes.length||records.filter(record=>!TON_TERMINAL.has(record.status)&&record.receipt===null).length>1)throw new Error('Conflicting public TON submission reservations.');
    return {schema:SCHEMA,records};
  }
  function emptyTonHistory(){return {schema:SCHEMA,records:[]};}
  /** An interrupted wallet request restores as unknown; no terminal inference. */
  function loadTonHistory(value){return validateHistory(value,true);}

  /** Separate storage key AND Web Lock from the Ethereum transfer journal. */
  function tonPublicJournal(storage,locks=()=>globalThis.navigator?.locks){
    const target=()=>typeof storage==='function'?storage():storage;
    return {
      async exclusive(operation){
        let manager;
        try{manager=typeof locks==='function'?locks():locks;}catch{throw new Error('TON browser transaction locking is unavailable. Sending is disabled.');}
        if(!manager||typeof manager.request!=='function')throw new Error('TON browser transaction locking is unavailable. Sending is disabled.');
        return manager.request(TON_JOURNAL_KEY,{mode:'exclusive',ifAvailable:true},async lock=>{
          if(!lock)throw new Error('Another tab is processing a TON transfer.');
          return operation();
        });
      },
      load(){
        try{
          const raw=target().getItem(TON_JOURNAL_KEY);
          if(raw===null)return null;
          if(typeof raw!=='string'||raw.length>96000)throw new Error();
          const parsed=JSON.parse(raw);validateHistory(parsed,false);return parsed;
        }catch{throw new Error('Saved public TON history is unavailable or needs manual review.');}
      },
      save(history){
        const verified=validateHistory(history,false),raw=JSON.stringify(verified);
        if(raw.length>96000)throw new Error('Public TON history is too large.');
        try{target().setItem(TON_JOURNAL_KEY,raw);if(target().getItem(TON_JOURNAL_KEY)!==raw)throw new Error();}
        catch{throw new Error('Public TON history did not persist.');}
      },
    };
  }
  return Object.freeze({loadTonHistory,tonPublicJournal,emptyTonHistory,validateStoredTonReceipt,TON_TERMINAL,TON_HISTORY_LIMIT,TON_JOURNAL_KEY,observed,receiptStatus});
}
export const TON_MAIN_JOURNAL=journalProfile(TON_MAINNET_NETWORK,prepareMainnetTonTransfer);
export const TON_TEST_JOURNAL=journalProfile(TON_TESTNET_NETWORK,prepareTonTransfer);
export const {loadTonHistory,tonPublicJournal,emptyTonHistory,validateStoredTonReceipt,TON_TERMINAL,TON_HISTORY_LIMIT,TON_JOURNAL_KEY}=TON_TEST_JOURNAL;
