// SPDX-License-Identifier: Apache-2.0
import test from 'node:test';
import assert from 'node:assert/strict';
import {prepareTonTransfer,prepareMainnetTonTransfer,parseMainnetTonAccount} from '../web/ton-domain.mjs';
import {verifyMainnetTonNativeReceipt,verifyTonNativeReceipt,TON_RECEIPT_STATUS,TON_RECEIPT_VERIFICATION} from '../web/ton-reconciliation.mjs';

const OWNER='0:'+'1'.repeat(64),RECIPIENT_RAW='0:'+'2'.repeat(64),NOW=1800000000;
// Test-only checksummed non-bounceable/test-only basechain recipient, no signer.
function recipientAddress(){
  const bytes=Buffer.from([0xd1,0,...Buffer.from('2'.repeat(64),'hex')]);
  let checksum=0;for(const byte of bytes){checksum^=byte<<8;for(let i=0;i<8;i++)checksum=((checksum<<1)^((checksum&0x8000)?0x1021:0))&65535;}
  return Buffer.concat([bytes,Buffer.from([checksum>>>8,checksum&255])]).toString('base64url');
}
const RECIPIENT=recipientAddress();
const MESSAGE_HASH='3'.repeat(64),ROOT_HASH='4'.repeat(64),CHILD_HASH='5'.repeat(64),EDGE_HASH='6'.repeat(64);
const block={workchain:0,shard:'8000000000000000',seqno:123};
const execution=(messages)=>({type:'generic',aborted:false,destroyed:false,computePhase:{type:'vm',success:true,exitCode:0},actionPhase:{success:true,valid:true,noFunds:false,resultCode:0,skippedActions:0,messagesCreated:messages,totalActions:messages}});

/** Fake codec DTOs isolate verifier decisions; real-codec fixtures are separate. */
function sample(){
  const review=prepareTonTransfer({account:{chain:'-3',address:OWNER},recipient:RECIPIENT,amount:'1',nowSeconds:NOW});
  const record={id:'offline-intent-1',createdAt:NOW,network:'-3',owner:OWNER,recipient:RECIPIENT,amount:'1000000000',validUntil:review.request.validUntil,intent:review.intent,messageHash:MESSAGE_HASH};
  const edge={hash:EDGE_HASH,type:'internal',source:OWNER,destination:RECIPIENT_RAW,value:record.amount,bounce:false,bounced:false,bodyEmpty:true,hasInit:false,extraCurrency:false};
  const root={hash:ROOT_HASH,accountHash:OWNER.slice(2),lt:'9007199254740993',now:NOW+1,description:execution(1),inMessage:{hash:'7'.repeat(64),type:'external-in',destination:OWNER,normalizedHash:MESSAGE_HASH},outMessages:[edge]};
  const child={hash:CHILD_HASH,accountHash:RECIPIENT_RAW.slice(2),lt:'9007199254740994',now:NOW+2,description:execution(0),inMessage:structuredClone(edge),outMessages:[]};
  const observation={network:'-3',messageHash:MESSAGE_HASH,trace:{emulated:false,transaction:{raw:'01',hash:ROOT_HASH,account:{address:OWNER},block:structuredClone(block)},children:[{emulated:false,transaction:{raw:'02',hash:CHILD_HASH,account:{address:RECIPIENT_RAW},block:structuredClone(block)},children:[]}]},blockHeaders:[{id:structuredClone(block),global_id:-3}],fetchedAt:new Date((NOW+3)*1000).toISOString()};
  const codec={inspectTransaction(raw){if(raw==='01')return root;if(raw==='02')return child;throw new Error('Unsupported offline fixture.');}};
  return {record,observation,codec,root,child};
}
const verify=value=>verifyTonNativeReceipt({record:value.record,observation:value.observation,codec:value.codec});
function unconfirmed(value){const result=verify(value);assert.equal(result.status,'UNCONFIRMED');assert.match(result.reason,/^[A-Z0-9_]{1,80}$/);assert.deepEqual(Object.keys(result),['status','reason']);return result;}

test('receipt verifier closes only exact raw-transaction linked native testnet observations',()=>{
  const s=sample(),result=verify(s);
  assert.deepEqual(result,{status:TON_RECEIPT_STATUS,recordId:s.record.id,intent:s.record.intent,network:'-3',owner:OWNER,recipient:RECIPIENT,amount:'1000000000',messageHash:MESSAGE_HASH,transactionHash:ROOT_HASH,recipientTransactionHash:CHILD_HASH,messageCellHash:EDGE_HASH,fetchedAt:s.observation.fetchedAt,provider:'tonapi-testnet',verification:TON_RECEIPT_VERIFICATION});
  assert.equal(Object.isFrozen(result),true);
  assert.equal(s.root.lt,'9007199254740993'); // No floating-point conversion.
  assert.equal(s.record.status,undefined); // Verifier never persists or mutates.
});

test('network proof requires actual exact block identities and testnet global_id',()=>{
  for(const change of [
    s=>{s.observation.network='-239';},s=>{s.observation.network=-3;},
    s=>{s.observation.blockHeaders=[];},s=>{s.observation.blockHeaders[0].global_id=-239;},
    s=>{s.observation.blockHeaders[0].global_id='-3';},s=>{delete s.observation.blockHeaders[0].global_id;},
    s=>{s.observation.blockHeaders[0].id.seqno++;},s=>{s.observation.blockHeaders[0].id.shard='4000000000000000';},
    s=>{s.observation.blockHeaders[0].id.workchain=-1;},s=>{s.observation.blockHeaders.push(structuredClone(s.observation.blockHeaders[0]));},
    s=>{s.observation.trace.children[0].transaction.block.seqno++;},
    s=>{s.observation.blockHeaders.push({id:{...block,seqno:124},global_id:-3});},
  ]){const s=sample();change(s);unconfirmed(s);}
  const s=sample();s.observation.trace.children[0].transaction.block.seqno++;
  s.observation.blockHeaders.push({id:{...block,seqno:124},global_id:-3});assert.equal(verify(s).status,TON_RECEIPT_STATUS);
});

test('both raw transaction hashes, accounts and exact internal message cells are bound',()=>{
  for(const change of [
    s=>{s.root.hash='8'.repeat(64);},s=>{s.child.hash='8'.repeat(64);},
    s=>{s.root.accountHash='8'.repeat(64);},s=>{s.child.accountHash='8'.repeat(64);},
    s=>{s.observation.trace.transaction.account.address=RECIPIENT_RAW;},
    s=>{s.observation.trace.children[0].transaction.account.address=OWNER;},
    s=>{s.root.inMessage.normalizedHash='8'.repeat(64);},s=>{s.root.inMessage.destination=RECIPIENT_RAW;},
    s=>{s.root.inMessage.type='internal';},s=>{s.child.inMessage.hash='8'.repeat(64);},
    s=>{s.observation.messageHash='8'.repeat(64);},s=>{s.record.messageHash='8'.repeat(64);},
  ]){const s=sample();change(s);unconfirmed(s);}
});

test('native transfer receipt rejects wrong value/destination, batches, payloads, extra currencies and bounce',()=>{
  for(const target of ['out','in'])for(const [field,value] of [
    ['type','external-out'],['source',RECIPIENT_RAW],['destination',OWNER],['value','1000000001'],['value',1000000000],
    ['bounce',true],['bounced',true],['bodyEmpty',false],['hasInit',true],['extraCurrency',true],
  ]){
    const s=sample(),message=target==='out'?s.root.outMessages[0]:s.child.inMessage;message[field]=value;unconfirmed(s);
  }
  for(const change of [s=>{s.root.outMessages=[];},s=>{s.root.outMessages.push(structuredClone(s.root.outMessages[0]));},s=>{s.child.outMessages=[structuredClone(s.root.outMessages[0])];}]){const s=sample();change(s);unconfirmed(s);}
});

test('execution failures, skipped compute, pending/emulated or incomplete trees stay reserved',()=>{
  for(const target of ['root','child'])for(const change of [
    tx=>{tx.description.aborted=true;},tx=>{tx.description.destroyed=true;},tx=>{tx.description.type='tick-tock';},
    tx=>{tx.description.bouncePhase={type:'ok'};},tx=>{tx.description.computePhase={type:'skipped',reason:'no-state'};},
    tx=>{tx.description.computePhase.success=false;},tx=>{tx.description.computePhase.exitCode=2;},
    tx=>{tx.description.actionPhase.success=false;},tx=>{tx.description.actionPhase.valid=false;},tx=>{tx.description.actionPhase.noFunds=true;},
    tx=>{tx.description.actionPhase.resultCode=37;},tx=>{tx.description.actionPhase.skippedActions=1;},tx=>{tx.description.actionPhase.messagesCreated++;},tx=>{tx.description.actionPhase.totalActions++;},
  ]){const s=sample();change(s[target]);unconfirmed(s);}
  for(const change of [
    s=>{s.observation.trace.emulated=true;},s=>{delete s.observation.trace.emulated;},
    s=>{s.observation.trace.children[0].emulated=true;},s=>{s.observation.trace.children=[];},
    s=>{s.observation.trace.children.push(structuredClone(s.observation.trace.children[0]));},
    s=>{s.observation.trace.children[0].children=[structuredClone(s.observation.trace.children[0])];},
  ]){const s=sample();change(s);unconfirmed(s);}
  const s=sample();delete s.child.description.actionPhase;assert.equal(verify(s).status,TON_RECEIPT_STATUS);
});

test('expired or missing lookup is never inferred as a failed transfer or permission to retry',()=>{
  for(const change of [
    s=>{s.observation=null;},s=>{delete s.record.messageHash;},s=>{s.observation.trace=null;},
    s=>{s.observation={error:'not found',network:'-3'};},s=>{s.root.now=NOW-1;},
    s=>{s.root.now=s.record.validUntil+1;},s=>{s.child.now=NOW;},s=>{s.child.now=NOW+4;},
    s=>{s.observation.fetchedAt='invalid';},s=>{s.observation.fetchedAt=new Date((NOW-1)*1000).toISOString();},
    s=>{s.observation.fetchedAt=s.observation.fetchedAt.replace('.000Z','Z');},
  ]){const s=sample();change(s);unconfirmed(s);}
  const s=sample();s.observation.fetchedAt=new Date((NOW+86400)*1000).toISOString();
  assert.equal(verify(s).status,TON_RECEIPT_STATUS); // A later matching receipt remains useful.
});

test('stored intent mutation or malformed provider/codec structures fail closed without side effects',()=>{
  for(const change of [
    s=>{s.record.intent+='changed';},s=>{s.record.amount='2';},s=>{s.record.network='-239';},
    s=>{s.record.createdAt++;},s=>{s.record.validUntil++;},s=>{s.record.owner=RECIPIENT_RAW;},
    s=>{s.observation.trace.transaction.raw='';},s=>{s.observation.trace.transaction.raw='not hex';},
    s=>{s.observation.trace.transaction.raw='00'.repeat(128*1024+1);},
    s=>{s.observation.trace.transaction.hash=ROOT_HASH.toUpperCase();s.observation.trace.transaction.hash='G'.repeat(64);},
    s=>{s.root.lt='01';},s=>{s.root.lt=9007199254740993;},s=>{s.root.now=NOW+0.5;},
    s=>{s.codec={};},s=>{s.codec={inspectTransaction(){throw new Error('sensitive provider or signed-payload text');}};},
    s=>{s.root.description.computePhase=null;},s=>{s.root.inMessage=null;},
    s=>{s.observation.trace.children.extra='hidden';},s=>{s.observation.trace.transaction.unexpected='hidden';},
  ]){const s=sample();change(s);unconfirmed(s);}
  let accessed=0;
  for(const target of ['record','observation','codec','root']){
    const s=sample(),object=s[target];Object.defineProperty(object,'trap',{enumerable:true,get(){accessed++;throw new Error('must not execute');}});unconfirmed(s);
  }
  const s=sample();s.record.amount={valueOf(){accessed++;return 1n;}};unconfirmed(s);
  assert.equal(accessed,0);
  for(const input of [null,undefined,{},[],{record:sample().record,observation:null,codec:{}}]){
    const result=verifyTonNativeReceipt(input);assert.equal(result.status,'UNCONFIRMED');assert.match(result.reason,/^[A-Z0-9_]{1,80}$/);
  }
});


// Generated offline with official @ton/core 0.63.1. These are unsigned synthetic
// cells with dummy contract code/body, not executable wallet payment fixtures.
const unsignedCells={
  "synthetic": true,
  "signaturesCreated": 0,
  "externalRequests": 0,
  "expected": {
    "sender": "0:1111111111111111111111111111111111111111111111111111111111111111",
    "recipient": "0:2222222222222222222222222222222222222222222222222222222222222222",
    "amount": "10000000",
    "normalizedHash": "7aeef92fa25cb923c06ad0f0c63a26ffb2aed669abaf5f4dd4e67f9d4df2da03",
    "originalInlineInternalHash": "64c4e52a768b191178f63cb9c2c52a7e41036a02aa83a355f5d9438a5aa71205",
    "originalRefInternalHash": "77bc73d7e1d0b9cc47e32b81d1645321611908ea45e87234562b1bbcd5d9c901"
  },
  "external": {
    "inline": "te6cckEBAwEANwACW5AfgAIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIgcZvVt93gAAAPcBAgACqgAAloXg2A==",
    "referenced": "te6cckEBBQEAPgACS5AfgAIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIgfgAQQCATQCAwACqgAAABDerb7vAAAAeyQEgUY=",
    "withoutInitOrSource": "te6cckEBAQEALQAAVYgAIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIG9W33eAAAA9y9B6EC"
  },
  "wallet": {
    "raw": "b5ee9c7241020b010001c30003b17111111111111111111111111111111111111111111111111111111111111111100000000000003e8000000000000000000000000000000000000000000000000000000000000000000000000000000006553f1000003420280107080201e00205025b901f800222222222222222222222222222222222222222222222222222222222222222220719bd5b7dde000000f703040002aa00000101df0600ab480022222222222222222222222222222222222222222222222222222222222222230008888888888888888888888888888888888888888888888888888888888888888e625a00020400000000000007d2caa7e2004000827200000000000000000000000000000000000000000000000000000000000000000101010101010101010101010101010101010101010101010101010101010101020701820310090a0098204590000000000000000002000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000063c880c40400000000000200000000000200000000000000000000000000000000000000000000000000000000000000004044d2811fa4",
    "hash": "37cbc4b637eebf57bd11582f32c4274f1a21fea80be2bd96318f73d5fbb3caf3"
  },
  "recipient": {
    "raw": "b5ee9c72410207010001870003b17222222222222222222222222222222222222222222222222222222222222222200000000000003ea000000000000000000000000000000000000000000000000000000000000000000000000000000006553f1000001420280103040101a00200ab480022222222222222222222222222222222222222222222222222222222222222230008888888888888888888888888888888888888888888888888888888888888888e625a00020400000000000007d2caa7e200400082720000000000000000000000000000000000000000000000000000000000000000010101010101010101010101010101010101010101010101010101010101010102070182031005060098204590000000000000000002000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000063c880c404000000000000000000000000000000000000000000000000000000000000000000000000000000000000000040443510f488",
    "hash": "d149744298c40b050cab217c740afb2189e590e3ffa9769251f4a275189fbd94"
  },
  "byReferenceWallet": {
    "raw": "b5ee9c7241020d010001cb0003b17111111111111111111111111111111111111111111111111111111111111111100000000000003e8000000000000000000000000000000000000000000000000000000000000000000000000000000006553f10000034202801090a0201e00206024b901f8002222222222222222222222222222222222222222222222222222222222222222207e0030502013404080002aa0010deadbeef0000007b0101df0701ab480022222222222222222222222222222222222222222222222222222222222222230008888888888888888888888888888888888888888888888888888888888888888e625a00020400000000000007d2caa7e200c0080000008272000000000000000000000000000000000000000000000000000000000000000001010101010101010101010101010101010101010101010101010101010101010207018203100b0c0098204590000000000000000002000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000063c880c4040000000000020000000000020000000000000000000000000000000000000000000000000000000000000000404423063d90",
    "hash": "2ca4315cfbb6de03491f95b65f581afb16cd187ce4534493f46fb327ed153517"
  },
  "byReferenceRecipient": {
    "raw": "b5ee9c724102080100018a0003b17222222222222222222222222222222222222222222222222222222222222222200000000000003ea000000000000000000000000000000000000000000000000000000000000000000000000000000006553f1000001420280104050101a00201ab480022222222222222222222222222222222222222222222222222222222222222230008888888888888888888888888888888888888888888888888888888888888888e625a00020400000000000007d2caa7e200c00300000082720000000000000000000000000000000000000000000000000000000000000000010101010101010101010101010101010101010101010101010101010101010102070182031006070098204590000000000000000002000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000063c880c40400000000000000000000000000000000000000000000000000000000000000000000000000000000000000004044655d1e8a",
    "hash": "28d3f712b29c1a0623401eb742608d0617d84a2e7ef612c8bca176ec8af7e3e3"
  }
};

function actualObservation(codec,wallet,recipient){
  const createdAt=1700000000,review=prepareTonTransfer({account:{chain:'-3',address:OWNER},recipient:RECIPIENT,amount:'0.01',nowSeconds:createdAt});
  const record={id:'unsigned-offline-record',createdAt,network:'-3',owner:OWNER,recipient:RECIPIENT,amount:'10000000',validUntil:review.request.validUntil,intent:review.intent,messageHash:unsignedCells.expected.normalizedHash};
  const observation={network:'-3',messageHash:record.messageHash,fetchedAt:new Date((createdAt+3)*1000).toISOString(),blockHeaders:[{id:{...block},global_id:-3}],trace:{emulated:false,transaction:{raw:wallet.raw,hash:wallet.hash,account:{address:OWNER},block:{...block}},children:[{emulated:false,transaction:{raw:recipient.raw,hash:recipient.hash,account:{address:RECIPIENT_RAW},block:{...block}},children:[]}]}};
  return {record,observation,codec};
}

test('official core parses unsigned cells: normalized identity and original inline/reference message edges',async()=>{
  const codec=await import('../web/ton-codec-0.63.1.mjs');
  assert.equal(unsignedCells.synthetic,true);assert.equal(unsignedCells.signaturesCreated,0);assert.equal(unsignedCells.externalRequests,0);
  for(const encoded of Object.values(unsignedCells.external))assert.deepEqual(codec.normalizeExternalBoc(encoded),{messageHash:unsignedCells.expected.normalizedHash,destination:OWNER});
  const inline=verify(actualObservation(codec,unsignedCells.wallet,unsignedCells.recipient));
  assert.equal(inline.status,TON_RECEIPT_STATUS);assert.equal(inline.messageCellHash,unsignedCells.expected.originalInlineInternalHash);
  const referenced=verify(actualObservation(codec,unsignedCells.byReferenceWallet,unsignedCells.byReferenceRecipient));
  assert.equal(referenced.status,TON_RECEIPT_STATUS);assert.equal(referenced.messageCellHash,unsignedCells.expected.originalRefInternalHash);
  assert.notEqual(inline.messageCellHash,referenced.messageCellHash);
  assert.notEqual(inline.transactionHash,referenced.transactionHash);
  assert.equal(unconfirmed(actualObservation(codec,unsignedCells.byReferenceWallet,unsignedCells.recipient)).reason,'MESSAGE_IDENTITY_MISMATCH');
  assert.equal(unconfirmed(actualObservation(codec,unsignedCells.wallet,unsignedCells.byReferenceRecipient)).reason,'MESSAGE_IDENTITY_MISMATCH');
});

test('actual raw transaction cells cannot be replaced by matching-looking DTO identities or a different intent',async()=>{
  const codec=await import('../web/ton-codec-0.63.1.mjs');
  for(const change of [
    s=>{s.observation.trace.transaction.hash=unsignedCells.byReferenceWallet.hash;},
    s=>{s.observation.trace.transaction.raw=unsignedCells.byReferenceWallet.raw;},
    s=>{s.observation.trace.transaction.account.address=RECIPIENT_RAW;},
    s=>{s.observation.trace.children[0].transaction.hash=unsignedCells.byReferenceRecipient.hash;},
    s=>{s.observation.trace.children[0].transaction.raw=unsignedCells.byReferenceRecipient.raw;},
    s=>{s.observation.trace.children[0].transaction.account.address=OWNER;},
    s=>{s.observation.trace.transaction.raw=s.observation.trace.transaction.raw.slice(0,-2)+'00';},
    s=>{s.observation.blockHeaders[0].global_id=-239;},
  ]){const s=actualObservation(codec,unsignedCells.wallet,unsignedCells.recipient);change(s);unconfirmed(s);}
  const s=actualObservation(codec,unsignedCells.wallet,unsignedCells.recipient);
  const changed=prepareTonTransfer({account:{chain:'-3',address:OWNER},recipient:RECIPIENT,amount:'0.02',nowSeconds:s.record.createdAt});
  s.record.amount='20000000';s.record.intent=changed.intent;
  assert.equal(unconfirmed(s).reason,'MESSAGE_MISMATCH');
});

test('mainnet receipt requires linked transactions on matching blocks and a mainnet intent',()=>{
  const {record,observation,codec,child}=sample(),input={record,observation,codec};
  const account={chain:'-239',address:OWNER},recipient=parseMainnetTonAccount({...account,address:RECIPIENT_RAW}).friendly;
  const review=prepareMainnetTonTransfer({account,recipient,amount:'1',nowSeconds:NOW});
  Object.assign(record,{network:'-239',recipient,intent:review.intent});
  observation.network='-239';
  assert.equal(verifyMainnetTonNativeReceipt(input).status,'UNCONFIRMED');
  observation.blockHeaders.forEach(header=>{header.global_id=-239;});
  const result=verifyMainnetTonNativeReceipt(input);
  assert.equal(result.status,'OBSERVED_MAINNET_RECEIPT');
  assert.equal(result.provider,'tonapi-mainnet');
  assert.equal(result.network,'-239');
  assert.equal(verifyTonNativeReceipt(input).status,'UNCONFIRMED');
  child.inMessage.value='999999999';
  assert.equal(verifyMainnetTonNativeReceipt(input).status,'UNCONFIRMED');
});
