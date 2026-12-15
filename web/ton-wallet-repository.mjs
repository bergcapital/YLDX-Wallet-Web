// SPDX-License-Identifier: Apache-2.0
// Optional external-wallet TON port. No key/seed/import/signing code.
import {parseMainnetTonAccount,prepareMainnetTonTransfer,validateMainnetTonReview,TON_MAX_NANOTON,parseTonAccount,prepareTonTransfer,validateTonReview,validateTonBoc} from './ton-domain.mjs';
import {TON_MAIN_JOURNAL,TON_TEST_JOURNAL} from './ton-journal.mjs';
const physicalRequests=new WeakMap();
class PortFailure extends Error{
  constructor(rejected=false){super(rejected?'Request rejected in the TON wallet.':'The TON wallet request did not complete. Check the wallet before another attempt.');this.userRejected=rejected;}
}

/**
 * Port: account getter; subscribe(fn)=>unsubscribe; connect(key)=>account;
 * disconnect(); readBalance(raw)=>{units:BigInt,observedAt:Unix milliseconds};
 * sendTransaction(request)=>{boc}; messageIdentity(boc,request)=>lower hex64;
 * reconcile(record)=>strict verified receipt or {status:'UNCONFIRMED',reason};
 * isUserRejected(error)=>exact SDK rejection.
 * No auto-connect/restore/read. A wallet-returned BOC is not a chain receipt.
 */
function repositoryClass(parseTonAccount,prepareTonTransfer,validateTonReview,profile){
  const {loadTonHistory,emptyTonHistory,validateStoredTonReceipt,TON_HISTORY_LIMIT,TON_TERMINAL,observed,receiptStatus}=profile;
  return class TonWalletRepository{
    #port;#notify;#journal;#now;#timeout;#unsubscribe;#disposed=false;#revision=0;#userEpoch=0;#busy=false;
    #account=null;#balance=null;#review=null;#history=emptyTonHistory();#unsavedPending=null;
    constructor(port,notify=()=>{},journal=null,{now=()=>Date.now(),timeoutMs=20000}={}){
      if(!port||typeof port!=='object'||!['subscribe','connect','disconnect','readBalance','sendTransaction','messageIdentity','reconcile','isUserRejected'].every(method=>typeof port[method]==='function'))throw new Error('The required TON wallet port is unavailable.');
      if(typeof now!=='function'||!Number.isSafeInteger(timeoutMs)||timeoutMs<1||timeoutMs>120000)throw new Error('Invalid TON request timing policy.');
      this.#port=port;this.#notify=notify;this.#journal=journal;this.#now=now;this.#timeout=timeoutMs;
      this.#history=loadTonHistory(journal?.load());
      const off=port.subscribe(this.#contextChanged);
      if(typeof off!=='function')throw new Error('TON account subscription cannot be safely disposed.');
      this.#unsubscribe=off;
    }
    get account(){return this.#account;}
    get balance(){return this.#balance;}
    get review(){return this.#review;}
    get history(){return structuredClone(this.#history.records);}
    get pending(){return structuredClone(this.#unsavedPending??this.#history.records.find(record=>!TON_TERMINAL.has(record.status))??null);}
    get disposed(){return this.#disposed;}
    get busy(){return this.#busy;}
    #emit(kind){try{this.#notify(kind);}catch{/* Presentation failures never release a reservation. */}}
    #contextChanged=()=>{this.#revision++;this.#account=null;this.#balance=null;this.#review=null;this.#emit('context');};
    #milliseconds(){const value=this.#now();if(!Number.isSafeInteger(value)||value<0)throw new Error('The local TON review clock is unavailable.');return value;}
    #seconds(){return Math.floor(this.#milliseconds()/1000);}
    #same(revision){if(this.#disposed||revision!==this.#revision)throw new Error('TON account context changed. Connect and review again.');}
    #context(revision,expected){
      this.#same(revision);const actual=parseTonAccount(this.#port.account);this.#same(revision);
      if(expected&&actual.address!==expected.address){this.#contextChanged();throw new Error('TON account changed. Connect and review again.');}
      return actual;
    }
    async #exclusive(operation){
      if(this.#disposed)throw new Error('The TON session is disposed.');
      if(this.#busy)throw new Error('A TON wallet request is already open.');
      this.#busy=true;this.#emit('busy');
      try{return await operation();}finally{this.#busy=false;this.#emit('idle');}
    }
    async #request(operation,beforeDispatch=()=>{}){
      if(this.#disposed)throw new Error('The TON session is disposed.');
      if(physicalRequests.has(this.#port))throw new Error('A previous TON wallet request is still open. Resolve it in the wallet first.');
      let timer,guardError;
      const source=Promise.resolve().then(()=>{
        try{if(this.#disposed)throw new Error('The TON session is disposed.');beforeDispatch();}catch(error){guardError=error;throw error;}
        return operation();
      });
      physicalRequests.set(this.#port,source);
      const release=()=>{if(physicalRequests.get(this.#port)===source)physicalRequests.delete(this.#port);};
      source.then(release,release);
      try{return await Promise.race([source,new Promise((_,reject)=>{timer=setTimeout(()=>reject(new PortFailure()),this.#timeout);})]);}
      catch(error){
        if(error===guardError||error instanceof PortFailure)throw error;
        let rejected=false;try{rejected=this.#port.isUserRejected(error)===true;}catch{}
        throw new PortFailure(rejected);
      }finally{clearTimeout(timer);}
    }
    #refreshHistory(){
      if(this.#journal){if(typeof this.#journal.load!=='function')throw new Error('Durable public TON history is unavailable.');this.#history=loadTonHistory(this.#journal.load());}
    }
    #ensureClear(){this.#refreshHistory();if(this.pending)throw new Error('A saved TON submission remains unresolved. Do not retry; reconcile its actual chain outcome first.');}
    #writeHistory(next){
      if(!this.#journal||typeof this.#journal.save!=='function'||typeof this.#journal.load!=='function')throw new Error('Durable public TON history is unavailable. No transaction was requested.');
      this.#journal.save(next);
      if(JSON.stringify(this.#journal.load())!==JSON.stringify(next))throw new Error('The public TON reservation did not persist exactly.');
      this.#history=structuredClone(next);this.#unsavedPending=null;
    }
    #saveRecord(record){
      const next=structuredClone(this.#history),index=next.records.findIndex(previous=>previous.id===record.id);
      if(index<0){if(next.records.length>=TON_HISTORY_LIMIT)throw new Error('Public TON history is full. Sending is disabled.');next.records.push(record);}else next.records[index]=record;
      this.#writeHistory(next);
    }
    async #readBalance(revision,account){
      this.#context(revision,account);
      const result=await this.#request(()=>this.#port.readBalance(account.address),()=>this.#context(revision,account));
      this.#context(revision,account);
      const keys=result&&typeof result==='object'?Reflect.ownKeys(result):[];
      const units=Object.getOwnPropertyDescriptor(result??{},'units'),observedAt=Object.getOwnPropertyDescriptor(result??{},'observedAt');
      if(keys.length!==2||!units||!('value' in units)||!observedAt||!('value' in observedAt)||typeof units.value!=='bigint'||units.value<0n||units.value>TON_MAX_NANOTON||!Number.isSafeInteger(observedAt.value)||observedAt.value<0)throw new Error('Invalid public TON balance observation.');
      const now=this.#milliseconds();
      if(observedAt.value>now+5000||now-observedAt.value>60000)throw new Error('TON balance observation is stale or its clock differs.');
      return Object.freeze({units:units.value,observedAt:observedAt.value});
    }
    connect(walletKey){return this.#exclusive(async()=>{
      if(typeof walletKey!=='string'||walletKey.length<1||walletKey.length>200||/[\x00-\x1f\x7f]/.test(walletKey))throw new Error('Select a supported TON wallet.');
      this.#contextChanged();
      const userEpoch=this.#userEpoch;
      const result=await this.#request(()=>this.#port.connect(walletKey));
      if(this.#disposed)throw new Error('The TON session is disposed.');
      // Permission events during approval are expected. An explicit local cancel
      // is a separate fence and must never be treated as another permission event.
      if(userEpoch!==this.#userEpoch)throw new Error('The TON connection was cancelled locally. Connect explicitly again.');
      const approved=parseTonAccount(result),revision=this.#revision;
      this.#account=this.#context(revision,approved);this.#balance=null;this.#emit('connected');return this.#account;
    });}
    readBalance(){return this.#exclusive(async()=>{
      const account=this.#account;if(!account)throw new Error('Connect a TON wallet first.');
      const revision=this.#revision,result=await this.#readBalance(revision,account);
      this.#balance=result;this.#emit('balance');return result;
    });}
    prepare(input){return this.#exclusive(async()=>{
      this.#ensureClear();if(this.#history.records.length>=TON_HISTORY_LIMIT)throw new Error('Public TON history is full. Sending is disabled.');
      const account=this.#account;if(!account)throw new Error('Connect a TON wallet first.');
      if(this.#review)throw new Error('Cancel the existing TON review first.');
      if(!input||typeof input!=='object'||Reflect.ownKeys(input).length!==2||!['recipient','amount'].every(key=>{const descriptor=Object.getOwnPropertyDescriptor(input,key);return descriptor&&'value' in descriptor;}))throw new Error('Only a native TON recipient and amount are supported.');
      const revision=this.#revision;
      const review=prepareTonTransfer({account,recipient:input.recipient,amount:input.amount,nowSeconds:this.#seconds()});
      const balance=await this.#readBalance(revision,account);
      if(BigInt(review.request.messages[0].amount)>=balance.units)throw new Error('Leave a positive TON balance for wallet-reviewed fees. This is not a fee estimate.');
      validateTonReview(review,{account:this.#context(revision,account),nowSeconds:this.#seconds(),expectedIntent:review.intent});
      this.#balance=balance;this.#review=review;this.#emit('review');return review;
    });}
    cancelReview(){this.#userEpoch++;this.#revision++;this.#review=null;this.#emit('review');}
    cancel(){this.cancelReview();}
    send(){return this.#exclusive(async()=>{
      if(!this.#journal||typeof this.#journal.exclusive!=='function')throw new Error('Cross-tab TON transaction locking is unavailable. Sending is disabled.');
      return this.#journal.exclusive(()=>this.#sendReviewed());
    });}
    async #sendReviewed(){
      this.#ensureClear();const review=this.#review,account=this.#account,revision=this.#revision;
      if(!review||!account)throw new Error('Prepare and review a new native TON transfer first.');
      validateTonReview(review,{account:this.#context(revision,account),nowSeconds:this.#seconds(),expectedIntent:review.intent});
      const balance=await this.#readBalance(revision,account);
      if(BigInt(review.request.messages[0].amount)>=balance.units)throw new Error('TON balance changed or no positive fee headroom remains. Prepare a new review.');
      const prepared=validateTonReview(review,{account:this.#context(revision,account),nowSeconds:this.#seconds(),expectedIntent:review.intent});
      if(this.#review!==review)throw new Error('TON review changed.');
      const record={id:crypto.randomUUID(),createdAt:review.createdAt,updatedAt:Math.max(this.#seconds(),review.createdAt),status:'awaiting-wallet',network:prepared.network,owner:prepared.from,recipient:prepared.messages[0].address,amount:prepared.messages[0].amount,validUntil:prepared.validUntil,intent:review.intent,responseBytes:null,messageHash:null,receipt:null};
      // The durable reservation and exact readback MUST precede physical entry.
      this.#saveRecord(record);this.#review=null;this.#emit('submission');
      let observedRecord=record;
      try{
        const result=await this.#request(()=>this.#port.sendTransaction(prepared),()=>{
          this.#context(revision,account);
          validateTonReview(review,{account,nowSeconds:this.#seconds(),expectedIntent:record.intent});
          if(this.pending?.id!==record.id||this.pending?.status!=='awaiting-wallet')throw new Error('TON submission reservation changed.');
        });
        const descriptor=result&&typeof result==='object'?Object.getOwnPropertyDescriptor(result,'boc'):null;
        if(!descriptor||!('value' in descriptor))throw new Error('The TON wallet did not return a supported BOC response.');
        const observed=validateTonBoc(descriptor.value);
        observedRecord={...record,responseBytes:observed.bytes};
        const messageHash=await this.#request(()=>this.#port.messageIdentity(descriptor.value,prepared));
        if(typeof messageHash!=='string'||!/^[0-9a-f]{64}$/.test(messageHash)||this.#history.records.some(previous=>previous.id!==record.id&&previous.messageHash===messageHash))throw new Error('A unique supported TON external-message identity is unavailable.');
        observedRecord={...observedRecord,messageHash};
        const submitted={...observedRecord,status:'submitted-unverified',updatedAt:Math.max(this.#seconds(),record.createdAt)};
        try{this.#saveRecord(submitted);}catch{this.#unsavedPending={...observedRecord,status:'unknown'};throw new Error('The unverified TON response could not be saved.');}
        this.#emit('history');return structuredClone(submitted);
      }catch(error){
        const rejected=error instanceof PortFailure&&error.userRejected===true;
        // Only rejection from the actual send, before any BOC observation, releases.
        const safelyRejected=rejected&&observedRecord.responseBytes===null;
        const unresolved={...observedRecord,status:safelyRejected?'rejected':'unknown',updatedAt:Math.max(this.#seconds(),record.createdAt)};
        let saved=true;try{this.#saveRecord(unresolved);}catch{saved=false;this.#unsavedPending={...observedRecord,status:'unknown'};}
        this.#emit('history');
        throw new Error(safelyRejected&&saved?'Rejected explicitly in the TON wallet. No automatic retry.':'TON submission outcome remains unknown or unverified. It is reserved; do not retry. Check the wallet and chain outcome.');
      }
    }
    reconcile(id){return this.#exclusive(async()=>{
      if(!this.#journal||typeof this.#journal.exclusive!=='function')throw new Error('Cross-tab TON transaction locking is unavailable. Reconciliation is disabled.');
      return this.#journal.exclusive(async()=>{
        if(this.#review)throw new Error('Cancel the open TON review before checking history.');
        this.#refreshHistory();
        const original=id?this.#history.records.find(record=>record.id===id):this.#history.records.find(record=>!TON_TERMINAL.has(record.status));
        if(!original||original.status==='rejected')throw new Error('Select an unresolved or previously observed TON submission.');
        if(!original.messageHash)throw new Error('This unknown TON submission has no verified external-message identity. It remains reserved for manual investigation.');
        if(this.#history.records.some(record=>record.id!==original.id&&record.messageHash===original.messageHash))throw new Error('The TON message identity is already bound to another submission.');
        const revision=this.#revision;
        const result=await this.#request(()=>this.#port.reconcile(structuredClone(original)),()=>this.#same(revision));
        this.#same(revision);
        let receipt,status;
        const observedStatus=result&&typeof result==='object'?Object.getOwnPropertyDescriptor(result,'status'):null;
        if(!observedStatus||!('value' in observedStatus))throw new Error('Unsupported TON reconciliation result. The reservation is retained.');
        if(observedStatus.value===receiptStatus){
          receipt=validateStoredTonReceipt(result,original);status=observed;
        }else if(observedStatus.value==='UNCONFIRMED'){
          const keys=Reflect.ownKeys(result);
          const reason=Object.getOwnPropertyDescriptor(result,'reason');
          if(keys.length!==2||!keys.includes('status')||!reason||!('value' in reason)||typeof reason.value!=='string'||!/^[A-Z0-9_]{1,80}$/.test(reason.value))throw new Error('Invalid TON unconfirmed observation.');
          // Keep any dated historical evidence, but do not present it as fresh proof.
          receipt=original.receipt;status='unknown';
        }else throw new Error('Unsupported TON reconciliation result. The reservation is retained.');
        // Re-read durable metadata after the external observation; never overwrite a
        // changed intent merely because it has the same local ID.
        this.#refreshHistory();
        const current=this.#history.records.find(record=>record.id===original.id);
        if(JSON.stringify(current)!==JSON.stringify(original))throw new Error('Saved TON intent changed while checking. Nothing was released.');
        const updated={...original,status,receipt,updatedAt:Math.max(this.#seconds(),original.createdAt)};
        try{this.#saveRecord(updated);}catch{this.#unsavedPending={...original,status:'unknown'};throw new Error('The observed TON result could not be saved. The submission remains reserved.');}
        this.#emit('history');return structuredClone(updated);
      });
    });}
    async disconnect(){
      if(this.#disposed)return;
      // User privacy/revocation is never blocked by an unresolved transaction.
      this.#userEpoch++;
      this.#contextChanged();
      if(this.#busy||physicalRequests.has(this.#port))throw new Error('Disconnected locally. A TON wallet request is still open; revoke the session in your wallet.');
      return this.#exclusive(async()=>{await this.#request(()=>this.#port.disconnect());this.#emit('disconnected');});
    }
    dispose(){
      if(this.#disposed)return;
      this.#disposed=true;this.#userEpoch++;this.#contextChanged();
      try{this.#unsubscribe?.();}catch{}
      this.#unsubscribe=null;
    }
  }
}
export const TonWalletRepository=repositoryClass(parseTonAccount,prepareTonTransfer,validateTonReview,TON_TEST_JOURNAL);
export const MainnetTonWalletRepository=repositoryClass(parseMainnetTonAccount,prepareMainnetTonTransfer,validateMainnetTonReview,TON_MAIN_JOURNAL);
