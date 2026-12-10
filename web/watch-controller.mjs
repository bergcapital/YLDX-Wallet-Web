// SPDX-License-Identifier: Apache-2.0
import {WatchRepository} from './watch-repository.mjs';
import {network,publicAddress} from './watch-domain.mjs';
const empty=()=>({busy:false,error:null,owner:null,network:'base',observedAt:null,balance:null,balanceError:null,tokens:[],transactions:[],tokenNext:null,transactionNext:null,tokenPages:0,transactionPages:0,tokenError:null,transactionError:null,omitted:0,inspecting:null,yields:{}});
export class WatchController{
  constructor(listener,repository=new WatchRepository()){this.listener=listener;this.repository=repository;this.state=empty();this.revision=0;this.abort=null;this.disposed=false;this.emit();}
  emit(){if(!this.disposed)this.listener({...this.state,tokens:[...this.state.tokens],transactions:[...this.state.transactions],yields:{...this.state.yields}});}
  cancel(){this.abort?.abort();this.abort=null;this.revision++;this.state={...empty(),network:this.state.network};this.emit();}
  dispose(){this.abort?.abort();this.disposed=true;this.revision++;}
  active(revision){return !this.disposed&&revision===this.revision;}
  async search({owner,key,consent}){
    this.cancel();try{network(key);owner=publicAddress(owner.trim());if(consent!==true)throw new Error('Allow these public data requests before searching.');}catch(e){this.state.error=e.message;this.emit();return;}
    const revision=this.revision,abort=new AbortController();this.abort=abort;this.state={...empty(),network:key,owner,busy:true};this.emit();
    const tasks=[['balance','balanceError',()=>this.repository.balance(key,owner,abort.signal)],['tokens','tokenError',()=>this.repository.page(key,owner,'tokens',null,abort.signal)],['transactions','transactionError',()=>this.repository.page(key,owner,'transactions',null,abort.signal)]];
    await Promise.all(tasks.map(async([field,errorField,run])=>{try{const result=await run();if(!this.active(revision))return;if(field==='balance')this.state.balance=result;else{this.state[field]=result.rows;this.state[field==='tokens'?'tokenNext':'transactionNext']=result.next;this.state[field==='tokens'?'tokenPages':'transactionPages']=1;this.state.omitted+=result.omitted;} }catch(e){if(this.active(revision))this.state[errorField]=e.message;}if(this.active(revision))this.emit();}));
    if(this.active(revision)){this.state.busy=false;this.state.observedAt=new Date().toISOString();this.emit();}
  }
  async more(kind){
    if(this.state.busy||this.state.inspecting||!this.state.owner||!['tokens','transactions'].includes(kind))return;
    const prefix=kind==='tokens'?'token':'transaction',cursor=this.state[prefix+'Next'];if(!cursor||this.state[prefix+'Pages']>=3)return;
    const revision=this.revision;this.state.busy=true;this.emit();
    try{const page=await this.repository.page(this.state.network,this.state.owner,kind,cursor,this.abort.signal);if(!this.active(revision))return;const seen=new Set(this.state[kind].map(r=>kind==='tokens'?r.contract:r.hash));this.state[kind].push(...page.rows.filter(r=>!seen.has(kind==='tokens'?r.contract:r.hash)));this.state[prefix+'Next']=page.next;this.state[prefix+'Pages']++;this.state.omitted+=page.omitted;this.state[prefix+'Error']=null;}catch(e){if(this.active(revision))this.state[prefix+'Error']=e.message;}if(this.active(revision)){this.state.busy=false;this.emit();}
  }
  async inspect(contract){
    if(this.state.busy||this.state.inspecting||!this.state.owner)return;const revision=this.revision;
    try{contract=publicAddress(contract.trim());}catch(e){this.state.error=e.message;this.emit();return;}
    this.state.error=null;this.state.inspecting=contract;this.emit();
    try{const row=await this.repository.inspect(this.state.network,this.state.owner,contract,this.abort.signal);if(!this.active(revision))return;const index=this.state.tokens.findIndex(t=>t.contract===contract);if(index<0){if(this.state.tokens.length>=150)throw new Error('Inspect up to 150 contracts per search.');this.state.tokens.push(row);}else this.state.tokens[index]={...row,name:this.state.tokens[index].name,symbol:this.state.tokens[index].symbol};}catch(e){if(this.active(revision))this.state.error=e.message;}if(this.active(revision)){this.state.inspecting=null;this.emit();}
  }
  async yield(contract){
    if(this.state.busy||this.state.inspecting)return;const token=this.state.tokens.find(t=>t.contract===contract);if(!token?.lp?.verified)return;const revision=this.revision;this.state.inspecting=contract;this.emit();
    try{const value=await this.repository.yield(this.state.network,token.lp,this.abort.signal);if(this.active(revision))this.state.yields[contract]=value;}catch(e){if(this.active(revision))this.state.yields[contract]={apy:null,reason:e.message};}if(this.active(revision)){this.state.inspecting=null;this.emit();}
  }
}
