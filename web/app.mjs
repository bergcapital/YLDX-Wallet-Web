// SPDX-License-Identifier: Apache-2.0
import {WalletController} from './controller.mjs';
import {formatUnits} from './domain.mjs';
import {publicJournal} from './journal.mjs';
const byId=id=>document.getElementById(id);
const text=(tag,content,className)=>{const node=document.createElement(tag);node.textContent=content;if(className)node.className=className;return node;};
const dialog=byId('review-dialog');
let currentProviders='',currentTokens='',lastState;
const controller=new WalletController((state,providers)=>{
  lastState=state;
  const providerKey=JSON.stringify(providers);
  if(providerKey!==currentProviders){const selected=byId('provider').value;byId('provider').replaceChildren(...(providers.length?providers.map(p=>new Option(p.name,p.uuid)):[new Option('No wallet detected','')]));if(providers.some(p=>p.uuid===selected))byId('provider').value=selected;currentProviders=providerKey;}
  byId('account').textContent=state.account??'No account connected';
  byId('eth-balance').textContent=state.balance===null?'—':formatUnits(state.balance,18);
  byId('balance-caption').textContent=state.connected?'Test ETH · no monetary value. Balances refresh only on request.':'Connect your wallet to read your testnet balance.';
  for(const id of ['refresh','read-token','review-button'])byId(id).disabled=!state.connected||state.busy||!!state.pending;
  byId('disconnect').disabled=!state.connected||state.busy;
  byId('connect').disabled=state.busy||!byId('consent').checked||!providers.length;
  byId('connect-top').disabled=state.busy;
  byId('status').hidden=!state.message;
  byId('status').className=state.error?'error':'';
  byId('status').replaceChildren(text('span',state.message));
  if(state.pending?.status==='rejected'){const clear=text('button','Dismiss rejected request','button ghost');clear.type='button';clear.addEventListener('click',()=>controller.cancel());byId('status').append(clear);}
  if(state.pending?.hash){const link=text('a',' View transaction ↗');link.href='https://sepolia.etherscan.io/tx/'+state.pending.hash;link.target='_blank';link.rel='noopener noreferrer';byId('status').append(link);}
  const statuses={unknown:'Unresolved · reserved',submitted:'Submitted · not confirmed',pending:'Transaction found · receipt pending',mined:'Mined · finality pending',reorg:'Canonical block changed · reserved',success:'Finalized Transfer verified',reverted:'Finalized EVM revert',rejected:'Rejected by wallet', 'awaiting-wallet':'Awaiting wallet response'};
  byId('transactions').replaceChildren(...(state.history.length?state.history.slice().reverse().map(r=>{
    const row=text('article','','token-row'),info=text('div',r.label+' · '+r.amount);info.append(text('small',r.contract),text('small','To '+r.recipient),text('small',statuses[r.status]??'Reserved'),text('small',r.legacy?'Legacy reservation: no saved nonce; automatic release disabled.':'Account nonce '+r.nonce));
    if(r.hash){const link=text('a',r.hash.slice(0,14)+'… ↗');link.href='https://sepolia.etherscan.io/tx/'+r.hash;link.target='_blank';link.rel='noopener noreferrer';info.append(link);}
    const check=text('button','Check transaction','button ghost');check.type='button';check.disabled=state.busy||!byId('consent').checked||!providers.length||r.status==='rejected'||state.pending?.status==='review';check.addEventListener('click',()=>controller.reconcile({id:r.id,hash:byId('reconcile-hash').value.trim()||undefined,providerUuid:byId('provider').value}));row.append(info,check);return row;
  }):[text('p','No saved transfers.')]));
  for(const id of ['export-history','review-history-removal','cancel-history-removal','confirm-history-removal'])byId(id).disabled=state.busy;
  byId('history-removal').hidden=!state.historyRemovalReview?.length;
  byId('history-removal-list').replaceChildren(...(state.historyRemovalReview??[]).map(r=>text('li',r.label+' · '+r.amount+' · '+r.status+' · '+r.recipient+' · '+r.id)));
  const tokenKey=JSON.stringify(state.tokens,(_,v)=>typeof v==='bigint'?v.toString():v);
  if(tokenKey!==currentTokens){
    if(state.tokens.length){byId('tokens').replaceChildren(...state.tokens.map(t=>{const row=text('div','','token-row'),name=text('div',t.label);name.append(text('small',t.contract));row.append(name,text('span',formatUnits(t.units,t.decimals)),text('span','ERC-20','tag'));return row;}));}
    else if(currentTokens)byId('tokens').replaceChildren(text('div','No token contracts added for this account.','empty'));
    byId('send-token').replaceChildren(...(state.tokens.length?state.tokens.map(t=>new Option(t.label+' · '+t.contract.slice(0,8)+'…',t.contract)):[new Option('Add a token first','')]));
    currentTokens=tokenKey;
  }
  if(state.pending?.status==='review'){
    const p=state.pending;
    const fields=[['Network','Sepolia · 11155111'],['From',p.owner],['Token contract',p.contract],['Your token label',p.label+' (unverified)'],['Recipient',p.recipient],['Exact amount',formatUnits(p.units,p.decimals)],['Token decimals',String(p.decimals)],['Account nonce',p.nonce.toString()],['Approved gas limit',p.gas.toString()],['Approved gas price',p.gasPrice.toString()+' wei'],['Maximum network fee',formatUnits(p.estimatedFee,18)+' test ETH'],['Operation','ERC-20 transfer only · native value 0 ETH']];
    byId('review-fields').replaceChildren(...fields.flatMap(([key,value])=>[text('dt',key),text('dd',value)]));
    byId('confirm-send').disabled=state.busy;
    byId('cancel-review').disabled=state.busy;
    if(!dialog.open)dialog.showModal();
  }else if(dialog.open)dialog.close();
},publicJournal(()=>window.localStorage));
byId('consent').addEventListener('change',()=>{controller.setConsent(byId('consent').checked);byId('connect').disabled=!byId('consent').checked||!controller.providers.length||lastState?.busy;});
byId('connect').addEventListener('click',()=>{if(byId('consent').checked)controller.connect(byId('provider').value);});
byId('connect-top').addEventListener('click',()=>{byId('provider').scrollIntoView({block:'center',behavior:'smooth'});byId('provider').focus();});
byId('disconnect').addEventListener('click',()=>controller.disconnect());
byId('refresh').addEventListener('click',()=>controller.refresh());
byId('add-token').addEventListener('submit',event=>{event.preventDefault();controller.addToken({contract:byId('token-address').value.trim(),label:byId('token-label').value.trim()});});
byId('transfer').addEventListener('submit',event=>{event.preventDefault();controller.prepare({contract:byId('send-token').value,recipient:byId('recipient').value.trim(),amount:byId('amount').value.trim()});});
byId('cancel-review').addEventListener('click',()=>controller.cancel());
dialog.addEventListener('cancel',event=>{event.preventDefault();if(!lastState?.busy)controller.cancel();});
byId('confirm-send').addEventListener('click',()=>controller.send());
byId('review-history-removal').addEventListener('click',()=>controller.reviewHistoryRemoval());
byId('cancel-history-removal').addEventListener('click',()=>controller.cancelHistoryRemoval());
byId('confirm-history-removal').addEventListener('click',()=>controller.removeReviewedHistory());
byId('export-history').addEventListener('click',()=>{const content=controller.exportHistory();if(content===null)return;const url=URL.createObjectURL(new Blob([content],{type:'application/json'})),link=document.createElement('a');link.href=url;link.download='YLDX-Sepolia-public-history.json';link.click();setTimeout(()=>URL.revokeObjectURL(url),0);});
window.addEventListener('beforeunload',event=>{if(lastState?.pending && !['review','rejected'].includes(lastState.pending.status)){event.preventDefault();event.returnValue='';}});
// Names are shown as text. Provider-supplied icons/SVG are never inserted.
window.addEventListener('eip6963:announceProvider',event=>controller.addProvider(event.detail));
window.dispatchEvent(new Event('eip6963:requestProvider'));
if(window.ethereum)controller.addProvider({info:{uuid:'legacy-injected-provider',name:'Installed browser wallet'},provider:window.ethereum});
byId('connect').disabled=true;
