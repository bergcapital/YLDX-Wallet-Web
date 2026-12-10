// SPDX-License-Identifier: Apache-2.0
import {loadTonSdk,TonConnectPort} from './ton-connect-port.mjs';
import {TonWalletRepository} from './ton-wallet-repository.mjs';
import {tonPublicJournal,loadTonHistory} from './ton-journal.mjs';
import {formatNanoTon} from './ton-domain.mjs';

const statuses={
  'awaiting-wallet':'Ожидает ответа кошелька',unknown:'Результат неизвестен · повтор заблокирован',
  'submitted-unverified':'Ответ кошелька получен · получение не подтверждено',rejected:'Отклонено в кошельке',
  'observed-testnet-receipt':'Найдены связанные testnet-транзакции отправителя и получателя',
};

export function mountTonWallet({document:doc,window:win,makePort,journal}={}){
  const byId=id=>doc.getElementById(id);
  const node=(tag,value,className)=>{const e=doc.createElement(tag);e.textContent=value;if(className)e.className=className;return e;};
  const store=journal??tonPublicJournal(()=>win.localStorage,()=>win.navigator?.locks);
  const dialog=byId('ton-review-dialog'),bindings=[];
  let repo=null,port=null,working=false,disposed=false,rows=[],initialHistory=[],storageError=false,message='',error=false,consentEpoch=0;
  const listen=(target,type,fn)=>{target.addEventListener(type,fn);bindings.push(()=>target.removeEventListener(type,fn));};
  try{initialHistory=loadTonHistory(store.load()).records;}catch{storageError=true;message='Локальная история недоступна или требует проверки. Отправка отключена; сохранённые записи не удалены.';error=true;}
  const setStatus=(value,isError=false)=>{message=value;error=isError;render();};
  const factory=makePort??(async onLink=>new TonConnectPort(await loadTonSdk(doc,win),{origin:win.location.origin,onLink}));
  function onLink(value){const a=byId('ton-open-wallet');a.hidden=!value;if(value){a.href=value.url;a.textContent='Продолжить в '+value.name;}else a.removeAttribute('href');}
  function render(){
    if(disposed)return;
    const account=repo?.account,balance=repo?.balance,busy=working||repo?.busy,pending=repo?.pending;
    const allowed=byId('ton-consent').checked;
    byId('ton-status').textContent=message||'Подключение начинается только по вашему действию.';
    byId('ton-status').className=error?'watch-status watch-warning':'watch-status';
    byId('ton-connection-state').textContent=account?'Подключён · testnet':'Не подключён';
    byId('ton-address').textContent=account?.friendly??'Кошелёк не подключён';
    byId('ton-balance').textContent=balance?formatNanoTon(balance.units):'—';
    byId('ton-balance-context').textContent=balance?'Публичное наблюдение · '+new Date(balance.observedAt).toLocaleTimeString():'Обновляется по вашему запросу.';
    byId('ton-load-wallets').disabled=!allowed||busy||storageError||!!account;
    byId('ton-connect').disabled=!allowed||busy||!!account||!rows.find(r=>r.key===byId('ton-wallet-choice').value)?.available;
    byId('ton-disconnect').disabled=!port;
    byId('ton-refresh').disabled=!allowed||!account||busy;
    byId('ton-copy').disabled=!account;
    byId('ton-review').disabled=!allowed||!account||busy||!!pending||storageError;
    for(const id of ['ton-recipient','ton-amount'])byId(id).disabled=!account||busy||!!pending;
    byId('ton-export-history').disabled=busy;
    const history=repo?.history??initialHistory;
    byId('ton-history').replaceChildren(...(history.length?history.slice().reverse().map(record=>{
      const article=node('article','','token-row'),info=node('div',formatNanoTon(BigInt(record.amount))+' test TON');
      info.append(node('small','Получатель '+record.recipient),node('small',statuses[record.status]??'Требуется проверка'));
      if(record.messageHash)info.append(node('small','Внешнее сообщение '+record.messageHash));
      if(record.receipt?.transactionHash)info.append(node('small','Наблюдение TonAPI · '+new Date(record.receipt.fetchedAt).toLocaleString()),node('small','Транзакция отправителя '+record.receipt.transactionHash),node('small','Транзакция получателя '+record.receipt.recipientTransactionHash));
      article.append(info);
      if(record.messageHash&&record.status!=='rejected'){
        const check=node('button','Сверить получение','button ghost');check.type='button';check.disabled=busy||!allowed||!account;
        check.addEventListener('click',()=>run(()=>repo.reconcile(record.id),'Сверка завершена. Проверьте состояние записи.'));article.append(check);
      }
      return article;
    }):[node('p','Переводов пока нет.','watch-empty')]));
    if(pending&&!message){byId('ton-status').textContent='Есть незавершённый запрос. Повторная отправка заблокирована до точной сверки.';}
    const review=repo?.review;
    if(review){
      const request=review.request,fields=[['Сеть','TON testnet · −3'],['Отправитель',request.from],['Получатель',request.messages[0].address],['Сумма',formatNanoTon(BigInt(request.messages[0].amount))+' test TON'],['Точная сумма',request.messages[0].amount+' nanoTON'],['Действительно до',new Date(request.validUntil*1000).toLocaleTimeString()],['Комиссия','Отдельно в выбранном кошельке'],['Действие','Один простой перевод TON; без payload и stateInit']];
      byId('ton-review-fields').replaceChildren(...fields.flatMap(([label,value])=>[node('dt',label),node('dd',value)]));
      byId('ton-confirm-send').disabled=busy||!allowed;byId('ton-cancel-review').disabled=busy;
      if(!dialog.open)dialog.showModal();
    }else if(dialog.open)dialog.close();
  }
  async function run(operation,success){
    if(disposed||working)return;
    working=true;message='Выполняется запрос…';error=false;render();
    try{await operation();if(success){message=success;error=false;}}
    catch(e){message=e instanceof Error?e.message:'Действие не завершено. Проверьте кошелёк перед повтором.';error=true;}
    finally{working=false;render();}
  }
  listen(byId('ton-load-wallets'),'click',()=>run(async()=>{
    if(!byId('ton-consent').checked)throw new Error('Сначала подтвердите условия подключения.');
    const epoch=consentEpoch;
    if(!port){port=await factory(onLink);if(disposed||epoch!==consentEpoch||!byId('ton-consent').checked){port.dispose();port=null;throw new Error('Подключение отменено.');}repo=new TonWalletRepository(port,render,store,{timeoutMs:100000});}
    const available=await port.listWallets();if(disposed||epoch!==consentEpoch||!byId('ton-consent').checked)throw new Error('Подключение отменено.');
    rows=available;
    byId('ton-wallet-choice').replaceChildren(...rows.map(row=>{const option=node('option',row.name+(row.available?'':' · недоступен здесь'));option.value=row.key;option.disabled=!row.available;return option;}));
    const selected=rows.find(row=>row.available);byId('ton-wallet-choice').value=selected?.key??'';
    byId('ton-wallet-choice-note').textContent='Полный официальный реестр. Доступность зависит от возможностей и установленного приложения.';
    byId('ton-wallet-picker').hidden=false;
  },'Выберите кошелёк. На стороне кошелька должна быть включена TON testnet.'));
  listen(byId('ton-wallet-choice'),'change',()=>{byId('ton-wallet-choice-note').textContent=rows.find(r=>r.key===byId('ton-wallet-choice').value)?.reason||'Подключение — только с вашим подтверждением.';render();});
  listen(byId('ton-connect'),'click',()=>run(async()=>{if(!byId('ton-consent').checked)throw new Error('Согласие отозвано.');await repo.connect(byId('ton-wallet-choice').value);},'Кошелёк подключён к TON testnet. Баланс можно обновить отдельно.'));
  listen(byId('ton-disconnect'),'click',()=>{
    consentEpoch++;
    if(!repo)return;void repo.disconnect().then(()=>setStatus('Кошелёк отключён. Незавершённые операции сохранены для сверки.'),()=>setStatus('Локальное подключение закрыто. Проверьте незавершённый запрос и разрешения в приложении кошелька.',true));
  });
  listen(byId('ton-refresh'),'click',()=>run(()=>repo.readBalance(),'Баланс обновлён.'));
  listen(byId('ton-copy'),'click',()=>run(async()=>{
    const address=repo?.account?.friendly;if(!address)throw new Error('Кошелёк не подключён.');
    if(!win.navigator?.clipboard?.writeText)throw new Error('Автоматическое копирование недоступно. Адрес можно выделить вручную.');
    await win.navigator.clipboard.writeText(address);
  },'Testnet-адрес скопирован.'));
  listen(byId('ton-transfer'),'submit',event=>{event.preventDefault();void run(()=>{
    if(!byId('ton-consent').checked)throw new Error('Согласие отозвано.');
    return repo.prepare({recipient:byId('ton-recipient').value.trim(),amount:byId('ton-amount').value.trim()});
  },'Проверьте адрес, сумму, сеть и срок перед подтверждением.');});
  for(const id of ['ton-recipient','ton-amount'])listen(byId(id),'input',()=>{repo?.cancelReview();render();});
  listen(byId('ton-cancel-review'),'click',()=>{repo?.cancelReview();render();});
  listen(dialog,'cancel',event=>{event.preventDefault();if(!repo?.busy){repo?.cancelReview();render();}});
  listen(byId('ton-confirm-send'),'click',()=>run(async()=>{if(!byId('ton-consent').checked)throw new Error('Согласие отозвано.');const result=await repo.send();message=result?.status==='rejected'?'Запрос отклонён в кошельке.':'Ответ кошелька получен. Получение ещё не подтверждено — выполните отдельную сверку.';}));
  listen(byId('ton-consent'),'change',()=>{
    consentEpoch++;
    if(!byId('ton-consent').checked){repo?.cancelReview();if(repo)void repo.disconnect().catch(()=>{});onLink(null);message='Согласие отозвано. Уже отправленный запрос требует проверки в кошельке и по сохранённой записи.';}
    render();
  });
  listen(byId('ton-export-history'),'click',()=>{
    const history=repo?.history??initialHistory,blob=new win.Blob([JSON.stringify({schema:'yldx.ton-public-history-export.v1',network:'-3',records:history},null,2)],{type:'application/json'});
    const url=win.URL.createObjectURL(blob),a=doc.createElement('a');a.href=url;a.download='YLDX-TON-testnet-public-history.json';a.click();win.setTimeout(()=>win.URL.revokeObjectURL(url),0);
  });
  listen(win,'pagehide',event=>{repo?.cancelReview();if(!event?.persisted)dispose();});
  function dispose(){if(disposed)return;disposed=true;consentEpoch++;for(const remove of bindings.splice(0))remove();repo?.dispose();port?.dispose();}
  render();return dispose;
}

if(typeof window!=='undefined'&&typeof document!=='undefined')mountTonWallet({document,window});
