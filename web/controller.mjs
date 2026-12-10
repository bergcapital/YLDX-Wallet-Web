// SPDX-License-Identifier: Apache-2.0
import {WalletRepository} from './wallet-repository.mjs';
import {loadHistory,TERMINAL,removeCompleted} from './journal.mjs';
export class WalletController {
  #repository=null; #render; #busy=false; #providers=[]; #journal; #consented=false;
  state={account:null,balance:null,tokens:[],pending:null,history:[],historyRemovalReview:null,message:'',error:false,connected:false,busy:false};
  constructor(render,journal=null){this.#render=render;this.#journal=journal;try{const h=loadHistory(journal?.load());this.state.history=h.records;this.state.pending=h.records.find(r=>!TERMINAL.has(r.status))??null;}catch{this.state.error=true;this.state.message='Saved public history needs manual review. Sending remains disabled.';}this.#render(this.state,this.providers);}
  addProvider(detail){
    const provider=detail?.provider,info=detail?.info;
    if(!provider||typeof provider.request!=='function'||!info||typeof info.uuid!=='string'||info.uuid.length>100||typeof info.name!=='string')return;
    if(this.#providers.length>=10||this.#providers.some(p=>p.uuid===info.uuid))return;
    this.#providers.push({uuid:info.uuid,name:info.name.replace(/[\x00-\x1f\x7f]/g,'').slice(0,40),provider});
    this.#render(this.state,this.providers);
  }
  get providers(){return this.#providers.map(({uuid,name})=>({uuid,name}));}
  setConsent(enabled){this.#consented=enabled===true;if(!this.#consented){this.#repository?.dispose();this.#update({connected:false,balance:null,message:'Public-data consent revoked. Any entered submission remains reserved.'});}else this.#update({message:'Public-data access allowed. Reads and transaction checks remain manual.'});}
  #update(extra={}){this.state={...this.state,account:this.#repository?.account??null,tokens:this.#repository?.tokens??[],pending:this.#repository?this.#repository.pending:this.state.pending,history:this.#repository?this.#repository.history:this.state.history,...extra};this.#render(this.state,this.providers);}
  #makeRepository(uuid){const entry=this.#providers.find(p=>p.uuid===uuid);if(!entry)throw new Error('Select an installed wallet. In a mobile browser, open this site inside your wallet’s browser.');this.#repository?.dispose();this.#repository=new WalletRepository(entry.provider,kind=>this.#update(kind==='context'?{connected:false,balance:null,message:'Wallet context changed. Any submission record remains reserved. Connect again before continuing.'}:kind==='history'?{balance:null,historyRemovalReview:null,message:'Public transaction history updated.'}:{message:'Confirm this Sepolia transfer in your wallet. No automatic retries.'}),this.#journal);return this.#repository;}
  async #run(fn){if(this.#busy)return;if(!this.#consented){this.#update({error:true,message:'Allow public-data access before using your wallet provider.'});return;}this.#busy=true;this.#update({busy:true,error:false,message:''});try{await fn();}catch(error){this.#update({error:true,message:error?.code===4001?'Request rejected in your wallet.':(error?.message||'Wallet request failed.')});}finally{this.#busy=false;this.#update({busy:false,connected:!!this.#repository?.account});}}
  connect(uuid){return this.#run(async()=>{
    if(this.#repository?.pending && ['unknown','awaiting-wallet','submitted'].includes(this.#repository.pending.status)) throw new Error('Check the existing submission before changing wallet.');
    this.#makeRepository(uuid);
    await this.#repository.connect();this.#update({balance:null,message:'Connected to Sepolia. No seed phrase was requested.'});
  });}
  refresh(){return this.#run(async()=>{const balance=await this.#repository?.readBalance();if(balance===undefined)throw new Error('Connect first.');this.#update({balance,message:'Balance read through your wallet provider. Refresh is manual.'});});}
  addToken(input){return this.#run(async()=>{if(!this.#repository)throw new Error('Connect first.');await this.#repository.addToken(input);this.#update({message:'Contract read. Label is your own; it is not a verified LP classification.'});});}
  prepare(input){return this.#run(async()=>{if(!this.#repository)throw new Error('Connect first.');await this.#repository.prepare(input);this.#update({message:'Review every field. Your wallet will request the final signature.'});});}
  send(){return this.#run(async()=>{if(!this.#repository)throw new Error('Connect first.');await this.#repository.send();this.#update({message:'Submitted to your wallet. A transaction hash is not proof of confirmation; check the explorer.'});});}
  reconcile({hash,id,providerUuid}={}){return this.#run(async()=>{
    if(!this.#repository||this.#repository.disposed)this.#makeRepository(providerUuid);
    if(!this.#repository.account)await this.#repository.connectForReconciliation(id);
    const result=await this.#repository.reconcile({hash,id});
    const messages={success:'Finalized token Transfer verified and saved. A new manual transfer can be reviewed.',reverted:'Finalized EVM revert verified and saved. No token transfer succeeded.',mined:'Exact transfer receipt is mined but not finalized. It remains reserved; check again manually.',pending:'Exact transaction found without a receipt. It remains reserved.',unknown:'The outcome remains unresolved. Legacy records without a saved nonce cannot be released automatically.',reorg:'The canonical block changed or disappeared. The transfer remains reserved.'};
    this.#update({balance:null,historyRemovalReview:null,message:messages[result.status]});
  });}
  exportHistory(){try{const content=this.#repository?this.#repository.exportHistory():JSON.stringify(loadHistory(this.#journal?.load()),null,2);return content;}catch{this.#update({error:true,message:'Public history could not be exported.'});return null;}}
  reviewHistoryRemoval(){try{const records=this.#repository?this.#repository.reviewHistoryRemoval():loadHistory(this.#journal?.load()).records.filter(r=>TERMINAL.has(r.status));this.#update({historyRemovalReview:records,message:records.length?'Review the listed completed records before local removal. Nonce safety floors are retained.':'No completed records can be removed.'});}catch{this.#update({error:true,message:'Public history could not be reviewed.'});}}
  cancelHistoryRemoval(){this.#update({historyRemovalReview:null});}
  removeReviewedHistory(){if(this.#busy)return;const reviewed=this.state.historyRemovalReview;if(!reviewed?.length){this.#update({error:true,message:'Review completed history first.'});return;}this.#busy=true;this.#update({busy:true});const operation=this.#repository?this.#repository.removeHistory(reviewed):Promise.resolve().then(()=>{if(typeof this.#journal?.exclusive!=='function')throw new Error('History locking is unavailable.');return this.#journal.exclusive(()=>{const next=removeCompleted(loadHistory(this.#journal.load()),reviewed);this.#journal.save(next);this.state.history=next.records;this.state.pending=next.records.find(r=>!TERMINAL.has(r.status))??null;});});return operation.then(()=>this.#update({historyRemovalReview:null,message:'Reviewed completed records removed locally. Unresolved transfers and account replay protection are retained.'})).catch(()=>this.#update({error:true,message:'History changed or could not be saved. Nothing was silently discarded.'})).finally(()=>{this.#busy=false;this.#update({busy:false});});}
  cancel(){this.#repository?.cancel();this.#update();}
  disconnect(){if(this.#busy)return;if(this.#repository?.pending && !['review','rejected'].includes(this.#repository.pending.status)){this.#update({error:true,message:'Manually reconcile the existing saved submission before disconnecting.'});return;}this.#repository?.dispose();this.#repository=null;this.state={...this.state,account:null,balance:null,tokens:[],pending:null,historyRemovalReview:null,message:'Disconnected locally. Public history is retained. Revoke site permissions in your wallet if desired.',error:false,connected:false,busy:false};this.#render(this.state,this.providers);}
}
