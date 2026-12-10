// SPDX-License-Identifier: Apache-2.0
import {CHAIN, address, quantity, uintWord, decimals, parseUnits, balanceOf, transferData, tokenLabel, txHash,verifyTransaction,verifyReceipt} from './domain.mjs';
import {loadHistory,emptyHistory,HISTORY_LIMIT,TERMINAL,removeCompleted} from './journal.mjs';
const physicalRequests=new WeakMap();
export class WalletRepository {
  #provider; #revision=0; #account=null; #busy=false; #pending=null; #tokens=[]; #disposed=false; #notify; #journal; #history=emptyHistory();
  constructor(provider, notify=()=>{}, journal=null) {
    if (!provider || typeof provider.request !== 'function' || typeof provider.on !== 'function' || typeof provider.removeListener !== 'function') throw new Error('This wallet does not support the required provider API.');
    this.#provider=provider; this.#notify=notify; this.#journal=journal;
    this.#history=loadHistory(journal?.load());this.#pending=this.#unresolved();
    for (const event of ['accountsChanged','chainChanged','disconnect']) provider.on(event,this.invalidate);
  }
  invalidate=()=>{this.#revision++; this.#account=null; this.#tokens=[]; if(this.#pending?.status==='review')this.#pending=null; this.#notify('context');};
  dispose(){this.#disposed=true; this.invalidate(); for(const event of ['accountsChanged','chainChanged','disconnect']) this.#provider.removeListener(event,this.invalidate);}
  get account(){return this.#account;}
  get disposed(){return this.#disposed;}
  get tokens(){return this.#tokens.map(t=>({...t}));}
  get pending(){return this.#pending ? {...this.#pending} : null;}
  get history(){return structuredClone(this.#history.records);}
  #unresolved(){const r=this.#history.records.find(r=>!TERMINAL.has(r.status));return r?display(r):null;}
  #refreshHistory(){if(this.#journal)this.#history=loadHistory(this.#journal.load());}
  #ensureJournalClear(){this.#refreshHistory();const unresolved=this.#unresolved();if(unresolved){this.#pending=unresolved;throw new Error('A saved submission needs manual reconciliation before another transfer.');}}
  #writeHistory(next){this.#journal?.save(next);this.#history=structuredClone(next);}
  #save(p){const record=stored(p),next=structuredClone(this.#history),index=next.records.findIndex(r=>r.id===record.id);if(index<0){if(next.records.length>=HISTORY_LIMIT)throw new Error('History is full. Review and remove completed records first.');next.records.push(record);}else next.records[index]=record;this.#writeHistory(next);}
  #withJournal(operation){if(this.#journal){if(typeof this.#journal.exclusive!=='function')throw new Error('Cross-tab transaction locking is unavailable. Sending is disabled.');return this.#journal.exclusive(operation);}return operation();}
  async #request(method, params=[], beforeDispatch=()=>{}) {
    if(this.#disposed) throw new Error('Wallet disconnected.');
    if(physicalRequests.has(this.#provider))throw new Error('A previous wallet request is still pending. Resolve it in your wallet first.');
    let timer,guardError;
    const source=Promise.resolve().then(()=>{try{if(this.#disposed)throw new Error('Wallet disconnected.');beforeDispatch();}catch(error){guardError=error;throw error;}return this.#provider.request({method,params});});
    physicalRequests.set(this.#provider,source);
    const release=()=>{if(physicalRequests.get(this.#provider)===source)physicalRequests.delete(this.#provider);};
    source.then(release,release);
    try {return await Promise.race([source,new Promise((_,reject)=>{timer=setTimeout(()=>reject(new Error('Wallet request timed out. Check the wallet before any new attempt.')),20000);})]);}
    catch(error){if(guardError===error)throw error;const safe=new Error(error?.code===4001?'Request rejected in the wallet.':'The wallet provider did not complete this request. Check its network and permissions.');if(error?.code===4001)safe.code=4001;throw safe;}
    finally {clearTimeout(timer);}
  }
  async #exclusive(operation) {if(this.#busy) throw new Error('A wallet request is already open.'); this.#busy=true; try{return await operation();} finally {this.#busy=false;}}
  #same(revision){if(this.#disposed || revision!==this.#revision) throw new Error('Wallet context changed. Reconnect and review again.');}
  async #context(revision, expected) {
    const chain=await this.#request('eth_chainId',[],()=>this.#same(revision)); this.#same(revision);
    if (chain !== CHAIN.id) {this.invalidate(); throw new Error('Switch to Sepolia in your wallet, then connect again. Mainnet is disabled in this review build.');}
    const accounts=await this.#request('eth_accounts',[],()=>this.#same(revision)); this.#same(revision);
    if(!Array.isArray(accounts) || !accounts.length || accounts.length>100) throw new Error('No wallet account is available.');
    const account=address(String(accounts[0]).toLowerCase());
    if(expected && account!==expected) {this.invalidate(); throw new Error('Account changed. Reconnect and review again.');}
    return account;
  }
  connect(){return this.#exclusive(async()=>{
    this.#ensureJournalClear();
    if(this.#pending && this.#pending.status!=='rejected')throw new Error('A saved submission needs review in your wallet before a new session.');
    this.invalidate();
    const accounts=await this.#request('eth_requestAccounts');
    // Initial permission grants commonly emit accountsChanged before request resolves.
    // Re-establish the full context after permission, never carry a prior review across it.
    if(this.#disposed)throw new Error('Wallet disconnected.');
    if(!Array.isArray(accounts)||!accounts.length) throw new Error('Connection was not approved.');
    const expected=address(String(accounts[0]).toLowerCase());
    this.#account=await this.#context(this.#revision,expected); return this.#account;
  });}
  connectForReconciliation(id){return this.#exclusive(async()=>{
    this.#refreshHistory();const r=id?this.#history.records.find(r=>r.id===id):this.#history.records.find(r=>!TERMINAL.has(r.status));if(!r)throw new Error('Select a saved transfer.');
    this.invalidate();const accounts=await this.#request('eth_requestAccounts');if(this.#disposed||!Array.isArray(accounts)||!accounts.length||address(String(accounts[0]).toLowerCase())!==r.owner)throw new Error('Select the saved transfer account in your wallet.');
    this.#account=await this.#context(this.#revision,r.owner);return this.#account;
  });}
  readBalance(){return this.#exclusive(async()=>{
    const owner=this.#account; if(!owner) throw new Error('Connect your wallet first.');
    const revision=this.#revision; await this.#context(revision,owner);
    const balance=quantity(await this.#request('eth_getBalance',[owner,'latest']));
    await this.#context(revision,owner); return balance;
  });}
  addToken({contract,label}) {return this.#exclusive(async()=>{
    if(this.#pending)throw new Error('Resolve or cancel the existing transfer first.');
    const owner=this.#account; if(!owner) throw new Error('Connect your wallet first.');
    address(contract);tokenLabel(label); if(contract===owner) throw new Error('Enter a token contract, not your wallet address.');
    if(this.#tokens.length>=30) throw new Error('Up to 30 tokens per session.');
    const revision=this.#revision; await this.#context(revision,owner);
    const code=await this.#request('eth_getCode',[contract,'latest']);
    if(typeof code!=='string'||code.length>100000||!/^0x[0-9a-fA-F]+$/.test(code)||code==='0x0') throw new Error('No supported contract found.');
    const precision=decimals(Number(uintWord(await this.#request('eth_call',[{to:contract,data:'0x313ce567'},'latest']))));
    const units=uintWord(await this.#request('eth_call',[{to:contract,data:balanceOf(owner)},'latest']));
    await this.#context(revision,owner);
    const token=Object.freeze({contract,label,decimals:precision,units,chain:CHAIN.id});
    this.#tokens=this.#tokens.filter(t=>t.contract!==contract).concat(token); return {...token};
  });}
  prepare({contract,recipient,amount}) {return this.#exclusive(async()=>{
    this.#ensureJournalClear();if(this.#history.records.length>=HISTORY_LIMIT)throw new Error('History is full. Review and remove completed records first.');
    if(this.#pending) throw new Error('Resolve or cancel the existing transfer first.');
    const owner=this.#account; if(!owner) throw new Error('Connect your wallet first.');
    if(!(owner in this.#history.nonceFloors)&&Object.keys(this.#history.nonceFloors).length>=HISTORY_LIMIT)throw new Error('The account safety-floor limit is reached. Export history for manual support.');
    const token=this.#tokens.find(t=>t.contract===contract); if(!token) throw new Error('Read the token contract first.');
    address(recipient); if(recipient===contract) throw new Error('Recipient must not be the token contract.');
    const units=parseUnits(amount,token.decimals), revision=this.#revision;
    await this.#context(revision,owner);
    const precision=decimals(Number(uintWord(await this.#request('eth_call',[{to:contract,data:'0x313ce567'},'latest']))));
    if(precision!==token.decimals) throw new Error('Token precision changed; remove the token and review again.');
    const available=uintWord(await this.#request('eth_call',[{to:contract,data:balanceOf(owner)},'latest']));
    if(units>available) throw new Error('Insufficient token balance.');
    const tx=Object.freeze({from:owner,to:contract,value:'0x0',data:transferData(recipient,units),chainId:CHAIN.id});
    if(uintWord(await this.#request('eth_call',[{...tx},'latest']))!==1n)throw new Error('Token transfer simulation did not return true.');
    const nonce=quantity(await this.#request('eth_getTransactionCount',[owner,'pending']));if(nonce>((1n<<64n)-1n)||nonce<BigInt(this.#history.nonceFloors[owner]??'0'))throw new Error('The provider returned an unsafe account nonce.');
    const preparedBlock=quantity(await this.#request('eth_blockNumber'));
    const gas=quantity(await this.#request('eth_estimateGas',[{...tx}]));
    if(gas<21000n||gas>3000000n) throw new Error('Token gas estimate exceeds this preview’s limits.');
    const gasPrice=quantity(await this.#request('eth_gasPrice'));
    if(gasPrice===0n) throw new Error('Invalid fee estimate.');
    const eth=quantity(await this.#request('eth_getBalance',[owner,'latest']));
    if(gas*gasPrice>eth) throw new Error('Not enough test ETH for the estimated fee.');
    await this.#context(revision,owner);
    this.#pending={id:crypto.randomUUID(),legacy:false,status:'review',revision,contract,recipient,units,decimals:precision,label:token.label,owner,gas,gasPrice,nonce,preparedBlock,estimatedFee:gas*gasPrice,createdAt:Date.now(),tx};
    return this.pending;
  });}
  cancel(){if(['review','rejected'].includes(this.#pending?.status))this.#pending=null;}
  send(){return this.#exclusive(async()=>{
    return this.#withJournal(()=>this.#sendReviewed());
  });}
  async #sendReviewed(){
    this.#ensureJournalClear();
    const p=this.#pending; if(!p||p.status!=='review') throw new Error('Create and review a new transfer first.');
    if(p.revision!==this.#revision) throw new Error('Review expired.');
    if(this.#pending!==p) throw new Error('Review changed.');
    await this.#context(p.revision,p.owner);
    if(Date.now()-p.createdAt>60000 || Date.now()<p.createdAt){this.#pending=null;throw new Error('Review expired. Prepare a fresh transfer.');}
    const precision=decimals(Number(uintWord(await this.#request('eth_call',[{to:p.contract,data:'0x313ce567'},'latest']))));
    const available=uintWord(await this.#request('eth_call',[{to:p.contract,data:balanceOf(p.owner)},'latest']));
    if(uintWord(await this.#request('eth_call',[{...p.tx},'latest']))!==1n)throw new Error('Token transfer simulation did not return true.');
    const nonce=quantity(await this.#request('eth_getTransactionCount',[p.owner,'pending']));
    const gas=quantity(await this.#request('eth_estimateGas',[{...p.tx}]));
    const gasPrice=quantity(await this.#request('eth_gasPrice'));
    const eth=quantity(await this.#request('eth_getBalance',[p.owner,'latest']));
    await this.#context(p.revision,p.owner);
    if(precision!==p.decimals||available<p.units||nonce!==p.nonce||nonce<BigInt(this.#history.nonceFloors[p.owner]??'0')||gas!==p.gas||gasPrice!==p.gasPrice||eth<gas*gasPrice){this.#pending=null;throw new Error('Token balance, precision, nonce or fee changed. Prepare and review a fresh transfer.');}
    if(Date.now()-p.createdAt>60000 || Date.now()<p.createdAt){this.#pending=null;throw new Error('Review expired. Prepare a fresh transfer.');}
    if(this.#pending!==p)throw new Error('Review expired.');
    // One-use review. Once the provider is invoked an unknown result MUST NOT auto-resend.
    p.status='awaiting-wallet';
    try{this.#save(p);}catch{p.status='review';throw new Error('Public transfer journal is unavailable. No transaction was requested.');}
    this.#notify('submission');
    try {
      const hash=txHash(await this.#request('eth_sendTransaction',[{...p.tx,gas:'0x'+p.gas.toString(16),gasPrice:'0x'+p.gasPrice.toString(16),nonce:'0x'+p.nonce.toString(16)}],()=>{
        this.#same(p.revision);
        if(this.#pending!==p||p.status!=='awaiting-wallet'||Date.now()-p.createdAt>60000||Date.now()<p.createdAt)throw new Error('Review expired before wallet entry.');
      }));
      p.status='submitted';p.hash=hash;try{this.#save(p);}catch{p.journalWarning=true;}return {...p};
    } catch(error) {
      if(error?.code===4001) {p.status='rejected';try{this.#save(p);}catch{}throw new Error('Rejected in the wallet. No automatic retry.');}
      p.status='unknown';try{this.#save(p);}catch{}throw new Error('Submission outcome unknown. Check your wallet and explorer before another transfer. No automatic retry.');
    }
  }
  reconcile({hash,id}={}){return this.#exclusive(()=>this.#withJournal(async()=>{
    if(this.#pending?.status==='review')throw new Error('Cancel the open transfer review before checking history.');
    this.#refreshHistory();const original=id?this.#history.records.find(r=>r.id===id):this.#history.records.find(r=>!TERMINAL.has(r.status));if(!original||original.status==='rejected')throw new Error('Select an unresolved or previously confirmed transfer.');
    const selected=hash?txHash(hash):original.hash;if(!selected)throw new Error('Enter the transaction hash from your wallet.');if(original.hash&&selected!==original.hash)throw new Error('The supplied hash differs from the saved submission.');
    const revision=this.#revision;await this.#context(revision,original.owner);
    const read=async(method,params=[])=>{const value=await this.#request(method,params,()=>this.#same(revision));this.#same(revision);return value;};
    const tx=await read('eth_getTransactionByHash',[selected]);let patch;
    if(tx===null)patch={status:original.blockHash?'reorg':'unknown'};
    else{
      verifyTransaction(original,selected,tx);
      const receipt=await read('eth_getTransactionReceipt',[selected]);
      if(receipt===null)patch={hash:selected,status:original.blockHash?'reorg':original.legacy?'unknown':'pending'};
      else{
        const blockNumber='0x'+quantity(receipt.blockNumber).toString(16);
        const block=await read('eth_getBlockByNumber',[blockNumber,false]);
        const finalized=await read('eth_getBlockByNumber',['finalized',false]);
        if(finalized!==null){const anchor=await read('eth_getBlockByNumber',['0x'+quantity(finalized.number).toString(16),false]);if(!anchor||txHash(anchor.hash)!==txHash(finalized.hash)||quantity(anchor.number)!==quantity(finalized.number))throw new Error('The finalized block is not canonical.');}
        patch=verifyReceipt(original,selected,tx,receipt,block,finalized);
        const again=await read('eth_getBlockByNumber',[blockNumber,false]);const repeated=await read('eth_getTransactionReceipt',[selected]);
        if(!repeated||!again||!block||txHash(again.hash)!==txHash(block.hash))patch={status:'reorg'};
        else{const check=verifyReceipt(original,selected,tx,repeated,again,finalized);if(JSON.stringify(check)!==JSON.stringify(patch))throw new Error('The receipt changed while checking. Review it again.');}
        patch.hash=selected;
      }
    }
    await this.#context(revision,original.owner);this.#same(revision);
    const next=structuredClone(this.#history),index=next.records.findIndex(r=>r.id===original.id);if(index<0||JSON.stringify(next.records[index])!==JSON.stringify(original))throw new Error('Saved transfer changed.');
    const updated={...original,...patch};next.records[index]=updated;
    if(['success','reverted'].includes(updated.status)){const floor=BigInt(updated.nonce)+1n;if(floor>BigInt(next.nonceFloors[updated.owner]??'0'))next.nonceFloors[updated.owner]=floor.toString();}
    try{this.#writeHistory(next);}catch{this.#pending=display({...original,status:'unknown'});throw new Error('Verified result could not be saved. The transfer remains reserved.');}
    this.#pending=this.#unresolved();this.#notify('history');return structuredClone(updated);
  }));}
  reviewHistoryRemoval(){this.#refreshHistory();return structuredClone(this.#history.records.filter(r=>TERMINAL.has(r.status)));}
  removeHistory(reviewed){return this.#exclusive(()=>this.#withJournal(async()=>{
    this.#refreshHistory();this.#writeHistory(removeCompleted(this.#history,reviewed));this.#pending=this.#pending?.status==='review'?this.#pending:this.#unresolved();this.#notify('history');
  }));}
  exportHistory(){this.#refreshHistory();return JSON.stringify(this.#history,null,2);}
}
function formatAmount(units,precision){const s=units.toString().padStart(precision+1,'0');return precision?`${s.slice(0,-precision)}.${s.slice(-precision)}`:s;}
function stored(p){return {id:p.id,createdAt:p.createdAt,legacy:p.legacy===true,status:p.status,chain:CHAIN.id,owner:p.owner,contract:p.contract,recipient:p.recipient,label:p.label,decimals:p.decimals,amount:p.amount??formatAmount(p.units,p.decimals),hash:p.hash??null,nonce:p.nonce?.toString()??null,gas:p.gas?.toString()??null,gasPrice:p.gasPrice?.toString()??null,preparedBlock:p.preparedBlock?.toString()??null,blockNumber:p.blockNumber??null,blockHash:p.blockHash??null,feeWei:p.feeWei??null};}
function display(record){return {...record,units:parseUnits(record.amount,record.decimals),restored:true};}
