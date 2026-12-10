// SPDX-License-Identifier: Apache-2.0
// Entirely synthetic unsigned cells. No wallet keys, calls, signatures or funds.
import {createRequire} from 'node:module';
import {writeFile,mkdir} from 'node:fs/promises';
const require=createRequire(import.meta.url);
const {Address,ExternalAddress,beginCell,Cell,Dictionary,storeMessage,storeTransaction}=require('@ton/core');
const {inspectTransaction,normalizeExternalBoc}=await import('./output/ton-codec-0.63.1.mjs');
const {MessageValue}=require('@ton/core/dist/types/Message.js');
const sender=Address.parseRaw('0:'+'11'.repeat(32)),recipient=Address.parseRaw('0:'+'22'.repeat(32)),value=10000000n;
const external={info:{type:'external-in',src:new ExternalAddress(7n,3),dest:sender,importFee:3n},init:{code:beginCell().storeUint(0xaa,8).endCell(),data:Cell.EMPTY},body:beginCell().storeUint(0xdeadbeef,32).storeUint(123,32).endCell()};
const transfer={info:{type:'internal',ihrDisabled:true,bounce:false,bounced:false,src:sender,dest:recipient,value:{coins:value},ihrFee:0n,forwardFee:2n,createdLt:1001n,createdAt:1700000000},init:null,body:Cell.EMPTY};
const compute={type:'vm',success:true,messageStateUsed:false,accountActivated:false,gasFees:1n,gasUsed:2n,gasLimit:100n,mode:0,exitCode:0,vmSteps:2,vmInitStateHash:0n,vmFinalStateHash:0n};
const action=count=>({success:true,valid:true,noFunds:false,statusChange:'unchanged',totalFwdFees:1n,totalActionFees:1n,resultCode:0,totalActions:count,specActions:0,skippedActions:0,messagesCreated:count,actionListHash:0n,totalMessageSize:{cells:1n,bits:0n}});
const tx=(address,inMessage,outMessages,count,lt)=>({address:BigInt('0x'+address.hash.toString('hex')),lt,prevTransactionHash:0n,prevTransactionLt:0n,now:1700000000,outMessagesCount:count,oldStatus:'active',endStatus:'active',inMessage,outMessages,totalFees:{coins:1n},stateUpdate:{oldHash:Buffer.alloc(32),newHash:Buffer.alloc(32,1)},description:{type:'generic',creditFirst:false,computePhase:compute,actionPhase:action(count),aborted:false,destroyed:false}});
const walletTx=tx(sender,external,Dictionary.empty(Dictionary.Keys.Uint(15),MessageValue).set(0,transfer),1,1000n);
const recipientTx=tx(recipient,transfer,Dictionary.empty(Dictionary.Keys.Uint(15),MessageValue),0,1002n);
const walletCell=beginCell().store(storeTransaction(walletTx)).endCell(),recipientCell=beginCell().store(storeTransaction(recipientTx)).endCell();
const inline=beginCell().store(storeMessage(external)).endCell(),referenced=beginCell().store(storeMessage(external,{forceRef:true})).endCell();
const altered={...external,info:{...external.info,src:undefined,importFee:0n},init:null};
const alteredInline=beginCell().store(storeMessage(altered)).endCell();
// Build a semantically identical tx with an ORIGINAL by-reference internal body.
// storeTransaction would choose inline again, hiding the important hash difference.
const rawMessages=beginCell().storeMaybeRef(beginCell().store(storeMessage(external,{forceRef:true})).endCell()).storeDict(Dictionary.empty(Dictionary.Keys.Uint(15),{serialize:(cell,builder)=>builder.storeRef(cell),parse:slice=>slice.loadRef()}).set(0,beginCell().store(storeMessage(transfer,{forceRef:true})).endCell())).endCell();
const refWalletCell=new Cell({bits:walletCell.bits,refs:[rawMessages,...walletCell.refs.slice(1)]});
const rawRecipientMessages=beginCell().storeMaybeRef(beginCell().store(storeMessage(transfer,{forceRef:true})).endCell()).storeDict(Dictionary.empty(Dictionary.Keys.Uint(15),MessageValue)).endCell();
const refRecipientCell=new Cell({bits:recipientCell.bits,refs:[rawRecipientMessages,...recipientCell.refs.slice(1)]});
const data={synthetic:true,signaturesCreated:0,externalRequests:0,expected:{sender:sender.toRawString(),recipient:recipient.toRawString(),amount:value.toString(),normalizedHash:normalizeExternalBoc(inline.toBoc().toString('base64')).messageHash,originalInlineInternalHash:beginCell().store(storeMessage(transfer)).endCell().hash().toString('hex'),originalRefInternalHash:beginCell().store(storeMessage(transfer,{forceRef:true})).endCell().hash().toString('hex')},external:{inline:inline.toBoc().toString('base64'),referenced:referenced.toBoc().toString('base64'),withoutInitOrSource:alteredInline.toBoc().toString('base64')},wallet:{raw:walletCell.toBoc().toString('hex'),parsed:inspectTransaction(walletCell.toBoc().toString('hex'))},recipient:{raw:recipientCell.toBoc().toString('hex'),parsed:inspectTransaction(recipientCell.toBoc().toString('hex'))},byReferenceWallet:{raw:refWalletCell.toBoc().toString('hex'),parsed:inspectTransaction(refWalletCell.toBoc().toString('hex'))},byReferenceRecipient:{raw:refRecipientCell.toBoc().toString('hex'),parsed:inspectTransaction(refRecipientCell.toBoc().toString('hex'))}};
await mkdir(new URL('./output/',import.meta.url),{recursive:true});
await writeFile(new URL('./output/synthetic-fixtures.json',import.meta.url),JSON.stringify(data,null,2)+'\n');
console.log(JSON.stringify({synthetic:true,walletHash:data.wallet.parsed.hash,recipientHash:data.recipient.parsed.hash,normalizedHash:data.expected.normalizedHash,inlineAndRefHashDiffer:data.expected.originalInlineInternalHash!==data.expected.originalRefInternalHash}));
