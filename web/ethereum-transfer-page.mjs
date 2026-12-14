// SPDX-License-Identifier: Apache-2.0
// Public page: no password field, recovery-word input or vault decrypt primitive.
import {createEthereumTransferStore} from './ethereum-transfer-store.mjs';
import {createEthereumTransferRpc} from './ethereum-transfer-rpc.mjs';
import {createEthereumTransferController} from './ethereum-transfer-controller.mjs';
import {readTransferLaunch, writeTransferLaunch, openVaultTransferReview, clearTransferLaunch} from './ethereum-transfer-launch.mjs';
import {takeTransferHandoff, clearTransferHandoff} from './ethereum-transfer-handoff.mjs';
import {TRANSFER_COPY, appendTransferReview} from './ethereum-transfer-copy.mjs';
import {exact, strictTransferJson} from './ethereum-transfer-values.mjs';
export function mountEthereumTransferPage({document: doc, window: win, storeFactory = createEthereumTransferStore,
  rpcFactory = createEthereumTransferRpc, controllerFactory = createEthereumTransferController} = {}) {
  const root = doc.getElementById('transfer-root'); let ticket, store, rpc, controller, epoch = 0, closed = false, suspended = false, enabled = null;
  const lifetime=new AbortController();
  async function bounded(promise,signal){if(signal.aborted){void Promise.resolve(promise).catch(()=>{});throw 0;}let abort;try{return await Promise.race([promise,new Promise((_,reject)=>{abort=()=>reject(0);signal.addEventListener('abort',abort,{once:true});})]);}finally{signal.removeEventListener('abort',abort);}}
  let state = {phase:'checking',busy:true,history:[]}; const listeners = [];
  const text = () => TRANSFER_COPY[ticket?.locale] ?? TRANSFER_COPY.en;
  const node = (tag, content, cls) => {const e = doc.createElement(tag); if (content !== undefined) e.textContent = content; if (cls) e.className = cls; return e;};
  function button(label, work, secondary = false, navigation = false) {const e = node('button',label,'vault-action'+(secondary?' secondary':'')), n = epoch; e.type='button'; e.addEventListener('click',()=>{if(!closed&&(!suspended||navigation)&&n===epoch)void work();}); return e;}
  function navigateReview(row) {try {const path = openVaultTransferReview(win,ticket,row.id); controller.suspend(); clearTransferHandoff(win); win.location.assign(path);} catch {suspend();}}
  function render() {
    if(closed)return;epoch++;root.replaceChildren();const copy=text(),wrap=node('div',undefined,'vault-wrap'),head=node('header',undefined,'vault-header'),logo=node('img');logo.src='/wordmark.svg';logo.alt='YLDX Wallet';head.append(logo,node('span',copy.tag,'vault-tag'));wrap.append(head);root.append(wrap);
    const panel=node('section',undefined,'vault-panel');wrap.append(panel,node('p',copy.notice,'vault-footer'));
    const back=button(copy.back,()=>{controller?.suspend();clearTransferLaunch(win);clearTransferHandoff(win);win.location.assign('/miniapp.html');},true,true);wrap.append(back);
    panel.append(node('h1',copy.title,'vault-title'));
    if(!ticket||suspended){panel.append(node('p',copy.session,'vault-note'));return;}
    if(state.busy){panel.setAttribute('aria-busy','true');panel.append(node('p',copy.busy,'vault-note'));return;}
    if(state.error){const error=node('p',state.error.includes('UNKNOWN')?copy.unknown:copy.failed,'vault-error');error.setAttribute('role','alert');panel.append(error);}
    if(enabled!==true)panel.append(node('p',copy.disabled,'transfer-status'));
    const row=state.attempt;
    if(row){
      appendTransferReview(doc,panel,row,copy);
      const status=row.state==='signed'?(state.phase==='signed-ready'?copy.signed:copy.unknown):row.state==='review'?copy.reviewStatus:copy[row.state]??copy.signing;
      panel.append(node('p',status,'transfer-status'));
      if(row.hash)panel.append(node('code',row.hash,'transfer-hash'));
      if(row.state==='review'&&enabled===true)panel.append(button(copy.sign,()=>navigateReview(row)),button(copy.cancel,()=>controller.cancelReview(),true),node('p',copy.review,'vault-note'));
      if(state.phase==='signed-ready'&&enabled===true)panel.append(button(copy.send,()=>controller.broadcast()),button(copy.stop,()=>controller.cancelReview(),true),node('p',copy.keyLoss,'vault-note'));
      if(row.hash&&!['success','reverted'].includes(row.state)&&enabled===true)panel.append(button(copy.check,()=>controller.reconcile(row.id),true));
      if(['success','reverted','cancelled'].includes(row.state))panel.append(button(copy.next,()=>{writeTransferLaunch(win,{...ticket,attemptId:null});void controller.hydrate();},true));
    }else if(!state.receiver){panel.append(node('p',copy.open,'vault-note'),button(copy.open,()=>{try{win.location.assign(openVaultTransferReview(win,ticket,null));}catch{suspend();}}));}
    else if(enabled===true){
      panel.append(node('code',state.receiver.address,'vault-address'));
      const form=node('form',undefined,'vault-form'),recipient=node('label',copy.to,'vault-field'),to=node('input'),amountLabel=node('label',copy.amount,'vault-field'),amount=node('input');
      to.type='text';to.autocomplete='off';to.spellcheck=false;to.maxLength=42;to.required=true;amount.type='text';amount.inputMode='decimal';amount.autocomplete='off';amount.maxLength=99;amount.required=true;recipient.append(to);amountLabel.append(amount);const submit=node('button',copy.prepare,'vault-action');submit.type='submit';form.append(recipient,amountLabel,submit);const n=epoch;
      form.addEventListener('submit',event=>{event.preventDefault();if(!closed&&!suspended&&n===epoch)void controller.prepare({to:to.value,amountEth:amount.value});});panel.append(form);
    }
    if(state.history?.length){const history=node('section',undefined,'transfer-history');history.append(node('h2',copy.history));for(const item of state.history)history.append(button(item.plan.to.slice(0,10)+'… · '+(copy[item.state]??copy.reviewStatus),()=>controller.hydrate(item.id),true));wrap.append(history);}
  }
  async function boot() {
    try {
      if(win.opener!=null||win.isSecureContext!==true)throw 0;
      ticket=readTransferLaunch(win);doc.documentElement.lang=ticket.locale;store=storeFactory(win.indexedDB);rpc=rpcFactory({fetchImpl:win.fetch.bind(win)});
      controller=controllerFactory({store,rpc,profileId:ticket.profileId,stamp:rpc.stamp,onChange:value=>{state=value;render();}});
      const signal=AbortSignal.any([lifetime.signal,AbortSignal.timeout(8000)]),fetchWork=Promise.resolve().then(()=>{signal.throwIfAborted();return win.fetch('/api/ethereum-transfer/capabilities',{method:'GET',credentials:'omit',cache:'no-store',redirect:'error',referrerPolicy:'no-referrer',signal,headers:{Accept:'application/json'}});});
      void fetchWork.then(r=>{if(signal.aborted)try{void r.body?.cancel().catch(()=>{});}catch{}}).catch(()=>{});
      const response=await bounded(fetchWork,signal);
      if(!response.ok||response.redirected||response.headers.get('content-type')?.split(';')[0].trim().toLowerCase()!=='application/json')throw 0;
      const reader=response.body?.getReader();if(!reader)throw 0;let raw='',size=0;const decoder=new TextDecoder('utf-8',{fatal:true});
      try{for(;;){const part=await bounded(reader.read(),signal);if(closed||suspended||signal.aborted)throw 0;if(part.done)break;size+=part.value.byteLength;if(size>1024)throw 0;raw+=decoder.decode(part.value,{stream:true});}raw+=decoder.decode();}finally{try{void reader.cancel().catch(()=>{});reader.releaseLock();}catch{}}
      const capabilities=exact(strictTransferJson(raw,1024),['schema','chainId','asset','sendEnabled']);
      if(capabilities.schema!=='yldx.ethereum-transfer-capabilities.v1'||capabilities.chainId!==1||capabilities.asset!=='ETH'||typeof capabilities.sendEnabled!=='boolean')throw 0;
      if(closed||suspended)return;enabled=capabilities.sendEnabled;await controller.hydrate(ticket.attemptId);
      if(closed||suspended)return;const row=controller.snapshot().attempt;
      if(row?.state==='signed'){let key='';try{key=takeTransferHandoff(win,row,Date.now());}catch{}await controller.acceptHandoff(row.id,key);key='';}
    }catch{clearTransferHandoff(win);controller?.suspend();if(!closed){state={phase:'unavailable',busy:false,history:[],error:'TRANSFER_SESSION'};suspended=true;render();}}
  }
  function suspend(){if(closed)return;suspended=true;lifetime.abort();controller?.suspend();clearTransferHandoff(win);render();}
  const listen=(target,type,fn)=>{target?.addEventListener?.(type,fn);listeners.push(()=>target?.removeEventListener?.(type,fn));};
  listen(doc,'visibilitychange',()=>{if(doc.visibilityState==='hidden')suspend();});listen(win,'pagehide',suspend);listen(win,'blur',suspend);
  render();void boot();
  return Object.freeze({snapshot:()=>controller?.snapshot()??state,dispose(){if(closed)return;suspend();closed=true;epoch++;controller?.dispose();for(const off of listeners)off();void store?.close();root.replaceChildren();}});
}
if(typeof document!=='undefined'&&typeof window!=='undefined')mountEthereumTransferPage({document,window});
