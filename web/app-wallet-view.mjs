// SPDX-License-Identifier: Apache-2.0
// Presentation only: one existing TON repository/journal, external signer only.
import {loadTonSdk,TonConnectPort} from './ton-connect-port.mjs';
import {TonWalletRepository} from './ton-wallet-repository.mjs';
import {tonPublicJournal,loadTonHistory} from './ton-journal.mjs';
import {formatNanoTon,parseTonAddress,TON_MAX_NANOTON} from './ton-domain.mjs';

const words={
  ru:{mainnet:'Баланс TON',mainnetNetwork:'TON mainnet · только просмотр',mainnetNote:'Публичный адрес передаётся через YLDX провайдеру Toncenter. Это просмотр баланса, без подключения, ключей и права перевода.',mainnetAddress:'Публичный TON-адрес',mainnetConsent:'Разрешаю запросить публичный баланс этого адреса в TON mainnet.',mainnetRead:'Посмотреть баланс',mainnetUnknown:'Баланс недоступен. Это не нулевой баланс. Попробуйте позже.',mainnetInvalid:'Укажите полный TON mainnet адрес с правильной контрольной суммой или basechain raw-адрес.',mainnetObserved:'Публичное наблюдение Toncenter',connect:'Подключить кошелёк',receive:'Получить test TON',send:'Отправить test TON',history:'История TON',testnet:'Только TON testnet · −3',
    scope:'Ключи и подпись остаются в выбранном внешнем кошельке. Seed-фразу сюда вводить не нужно.',
    consent:'Разрешаю загрузить официальный TON Connect SDK с unpkg и список кошельков с GitHub. Выбранный bridge получит данные соединения; аналитика SDK отключена. После отдельного запроса публичный адрес и хэши проходят через YLDX к Toncenter/TonAPI для проверки. Ключи соединения хранятся в памяти страницы, публичная история переводов — в этом браузере.',
    load:'Показать кошельки',choose:'Выберите кошелёк',picker:'Полный официальный реестр. Доступность зависит от функций и установленного приложения.',
    unavailable:'недоступен здесь',approve:'Запросить подключение',continue:'Продолжить в кошельке',waiting:'Проверьте выбранный кошелёк. Подключение подтверждается в нём.',
    connected:'Подключён к TON testnet. Баланс обновляется отдельно по вашему запросу.',disconnect:'Отключить',disconnected:'Локальное подключение закрыто. Незавершённые переводы сохранены; проверьте разрешения в приложении кошелька.',
    notConnected:'Кошелёк не подключён.',refresh:'Обновить баланс',balance:'Баланс',unknown:'Нет свежего наблюдения',observed:'Время публичного наблюдения',copy:'Скопировать адрес',copied:'Testnet-адрес скопирован.',
    clipboard:'Копирование недоступно. Адрес можно выделить вручную.',address:'Ваш адрес получения',receiveNote:'Используйте только TON testnet. Не отправляйте реальные активы на этот адрес.',
    recipient:'Адрес получателя',recipientHelp:'Полный non-bounceable адрес TON testnet. Проверьте сеть и весь адрес.',amount:'Сумма, test TON',amountHelp:'До 9 знаков после точки. Оставьте TON на комиссию, которую покажет внешний кошелёк.',
    review:'Проверить перевод',reviewTitle:'Проверьте перевод',from:'Отправитель',to:'Получатель',exact:'Точная сумма',expiry:'Действительно до',fee:'Комиссия',feeValue:'Покажет внешний кошелёк; здесь нет оценки комиссии.',plain:'Один простой перевод TON. Без payload и stateInit.',confirm:'Подтвердить во внешнем кошельке',cancel:'Отменить проверку',
    unconfirmed:'Ответ кошелька получен. Получение ещё не подтверждено; выполните отдельную сверку в истории.',
    reserved:'Есть незавершённый запрос. Новая отправка заблокирована до точной сверки. Отключение или истечение срока не разрешают повтор.',
    empty:'В этом браузере нет сохранённых переводов.',reconcile:'Сверить получение',checked:'Сверка завершена. Проверьте состояние записи.',
    awaiting:'Ожидает ответа кошелька',uncertain:'Результат неизвестен · повтор заблокирован',submitted:'Ответ получен · получение не подтверждено',rejected:'Отклонено в кошельке',receipt:'Найдены связанные testnet-транзакции отправителя и получателя',
    evidence:'Наблюдение TonAPI не является гарантией finality или бухгалтерского зачисления.',messageHash:'Внешнее сообщение',senderHash:'Транзакция отправителя',recipientHash:'Транзакция получателя',
    copyHistory:'Скопировать публичную историю',historyCopied:'Публичная история скопирована. В ней есть адреса, суммы и хэши; делитесь осознанно.',historyNote:'Записи в этом браузере могут содержать публичные адреса, суммы и хэши. Подписанные BOC и ключи не сохраняются.',
    advanced:'Расширенный TON workspace',busy:'Выполняется запрос…',storage:'Локальная история недоступна или требует проверки. Отправка отключена; сохранённые записи не удалены.',
    error:'Действие не завершено. Проверьте кошелёк и сохранённую историю перед повтором.',badAddress:'Проверьте полный testnet-only non-bounceable адрес другого получателя и его контрольную сумму.',badAmount:'Укажите положительную сумму TON, не более 9 знаков после точки.',fees:'Недостаточно доступного TON с остатком на комиссию. Проверьте баланс и подготовьте новую проверку.',expired:'Адрес, сеть или срок проверки изменились. Подготовьте перевод заново.',
    rejectedError:'Запрос отклонён в кошельке. Автоматического повтора нет.',unknownError:'Результат отправки неизвестен. Запрос сохранён; не повторяйте перевод до сверки.',consentRevoked:'Согласие отозвано. Проверьте уже открытый запрос и разрешения в выбранном кошельке.',
  },
  en:{mainnet:'TON balance',mainnetNetwork:'TON mainnet · read only',mainnetNote:'This public address is sent through YLDX to Toncenter. This only reads a balance, without connection, keys or transfer authority.',mainnetAddress:'Public TON address',mainnetConsent:'Allow a public balance lookup for this address on TON mainnet.',mainnetRead:'View balance',mainnetUnknown:'Balance unavailable. This is not a zero balance. Try again later.',mainnetInvalid:'Enter a complete checksummed TON mainnet address or a basechain raw address.',mainnetObserved:'Public Toncenter observation',connect:'Connect wallet',receive:'Receive test TON',send:'Send test TON',history:'TON history',testnet:'TON testnet only · −3',
    scope:'Keys and signing stay in your chosen external wallet. Do not enter a recovery phrase here.',
    consent:'Allow the official TON Connect SDK from unpkg and wallet registry from GitHub. The selected bridge receives connection data; SDK analytics is off. On a separate request, public addresses and hashes pass through YLDX to Toncenter/TonAPI for checks. Connection keys stay in page memory; public transfer history is stored in this browser.',
    load:'Show wallets',choose:'Choose wallet',picker:'The complete official registry. Availability depends on features and installed apps.',unavailable:'unavailable here',approve:'Request connection',continue:'Continue in wallet',waiting:'Check the selected wallet. Approve the connection there.',
    connected:'Connected to TON testnet. Refresh the balance separately when needed.',disconnect:'Disconnect',disconnected:'Disconnected locally. Unresolved transfers remain saved; check session permissions in your wallet.',
    notConnected:'No wallet connected.',refresh:'Refresh balance',balance:'Balance',unknown:'No recent observation',observed:'Public observation time',copy:'Copy address',copied:'Testnet address copied.',clipboard:'Copy is unavailable. You can select the address manually.',address:'Your receiving address',receiveNote:'Use TON testnet only. Do not send real assets to this address.',
    recipient:'Recipient address',recipientHelp:'A full non-bounceable TON testnet address. Check the network and complete address.',amount:'Amount, test TON',amountHelp:'Up to 9 decimal places. Leave TON for the fee shown by your external wallet.',
    review:'Review transfer',reviewTitle:'Review the transfer',from:'Sender',to:'Recipient',exact:'Exact amount',expiry:'Valid until',fee:'Fee',feeValue:'Shown by the external wallet; this page does not estimate it.',plain:'One plain TON transfer. No payload or stateInit.',confirm:'Confirm in external wallet',cancel:'Cancel review',
    unconfirmed:'Wallet response received. Receipt is not confirmed; run a separate check in history.',reserved:'An unresolved request blocks new sending until exact reconciliation. Disconnecting or expiry never permits a retry.',
    empty:'No saved transfers in this browser.',reconcile:'Check receipt',checked:'Check completed. Inspect the record status.',awaiting:'Awaiting wallet response',uncertain:'Unknown outcome · retry blocked',submitted:'Response received · receipt unconfirmed',rejected:'Rejected in wallet',receipt:'Linked sender and recipient testnet transactions observed',
    evidence:'A TonAPI observation is not a guarantee of finality or accounting credit.',messageHash:'External message',senderHash:'Sender transaction',recipientHash:'Recipient transaction',copyHistory:'Copy public history',historyCopied:'Public history copied. It contains addresses, amounts and hashes; share carefully.',historyNote:'Browser records may contain public addresses, amounts and hashes. Signed BOCs and keys are not stored.',
    advanced:'Advanced TON workspace',busy:'Request in progress…',storage:'Local history is unavailable or needs review. Sending is disabled; saved records were not deleted.',error:'The action did not complete. Check your wallet and saved history before retrying.',badAddress:'Check the complete testnet-only non-bounceable address of a different recipient and its checksum.',badAmount:'Enter a positive TON amount with at most 9 decimal places.',fees:'Insufficient available TON with positive fee headroom. Check the balance and prepare a new review.',expired:'The address, network or review expiry changed. Prepare the transfer again.',rejectedError:'Rejected explicitly in the wallet. No automatic retry.',unknownError:'The submission outcome is unknown. Its reservation is saved; do not retry before reconciliation.',consentRevoked:'Consent revoked. Check any open request and session permissions in your chosen wallet.',
  },
};

/** No SDK, connection, balance or remote read is started by construction. */
export function createAppWallet({document:doc,window:win,showSheet,onChange=()=>{},createPort,journal,now=()=>Date.now(),getLocale=()=> 'ru'}={}){
  if(!doc||!win||typeof showSheet!=='function')throw new Error('Wallet view requires a document, window and sheet host.');
  const store=journal??tonPublicJournal(()=>win.localStorage,()=>win.navigator?.locks);
  let repo=null,port=null,active=null,working=false,disposed=false,consented=false,initialHistory=[],storageError=false;
  const t=key=>(words[getLocale()==='en'?'en':'ru'][key]??key);
  const factory=createPort??(async(onLink,allowed)=>{
    const sdk=await loadTonSdk(doc,win);
    if(!allowed())throw new Error('The TON connection was cancelled locally.');
    return new TonConnectPort(sdk,{origin:win.location.origin,onLink,now});
  });
  try{initialHistory=loadTonHistory(store.load()).records;}catch{storageError=true;}
  const node=(tag,text='',className='')=>{const el=doc.createElement(tag);el.textContent=text;if(className)el.className=className;return el;};
  function snapshot(){return {account:repo?.account?{...repo.account}:null,balance:repo?.balance?{...repo.balance}:null,history:repo?.history??structuredClone(initialHistory),busy:working||!!repo?.busy};}
  const current=context=>!!context&&!disposed&&active===context&&!context.closed;
  const permitted=(context,revision)=>current(context)&&context.revision===revision&&context.consent&&consented;
  function emit(){if(disposed)return;try{onChange(snapshot());}catch{}if(active)paint(active);}
  function errorKey(error){
    const text=error instanceof Error?error.message:'';
    if(/outcome remains unknown|Do not retry|submission remains unresolved|still open/i.test(text))return 'unknownError';
    if(/Rejected explicitly/i.test(text))return 'rejectedError';
    if(/fee headroom|positive TON balance|balance changed/i.test(text))return 'fees';
    if(/amount|quantity/i.test(text))return 'badAmount';
    if(/address|recipient|basechain|checksum|bounceable/i.test(text))return 'badAddress';
    if(/review expired|context changed|account changed|network changed|intent changed/i.test(text))return 'expired';
    return 'error';
  }
  async function run(context,operation,success){
    if(disposed||working||repo?.busy||(context&&!current(context)))return;
    const revision=context?.revision;
    working=true;if(context){context.status='busy';context.error=false;}emit();
    try{const result=await operation();if(current(context)&&context.revision===revision){context.status=typeof success==='function'?success(result):success??'';context.error=false;}return result;}
    catch(error){if(current(context)&&context.revision===revision){context.status=errorKey(error);context.error=true;}}
    finally{working=false;emit();}
  }
  function closeActive(){
    const previous=active;if(!previous)return;
    previous.close?.();
    if(active===previous)closed(previous);
  }
  function closed(context){
    if(context.closed)return;context.closed=true;context.revision++;context.watchController?.abort();context.watchResult=null;context.watchAddress='';
    if(active===context)active=null;
    if(context.kind==='send')repo?.cancelReview();
    if(context.kind==='connect'&&context.connecting){
      // Invalidates the repository's user epoch even while approval is pending.
      void repo?.disconnect().catch(()=>{});
    }
  }
  function open(kind){
    if(disposed)return;closeActive();
    const context={kind,closed:false,revision:0,container:null,close:null,status:kind==='mainnet'?'':storageError?'storage':'',error:kind==='mainnet'?false:storageError,rows:[],selection:'',link:null,consent:consented,recipient:'',amount:'',connecting:false};
    active=context;
    context.close=showSheet({title:t(kind),description:t(kind==='mainnet'?'mainnetNetwork':'testnet'),render(container){context.container=container;paint(context);},onClose(){closed(context);}});
    return context;
  }
  function button(label,action,handler,disabled=false){const el=node('button',t(label),'button app-wallet-button');el.type='button';el.disabled=disabled;el.setAttribute('data-wallet-action',action);el.addEventListener('click',handler);return el;}
  function paragraph(key,className=''){return node('p',t(key),className||'app-wallet-note');}
  function advanced(container){const a=node('a',t('advanced'),'app-wallet-advanced');a.href='/ton-wallet.html';container.append(a);}
  function requireConnection(container){container.append(paragraph('notConnected'),button('connect','open-connect',()=>openConnect()));advanced(container);}
  function onLink(value){const context=active;if(context?.kind==='connect'&&current(context)&&context.connecting&&consented){context.link=value?{url:value.url,name:value.name}:null;if(value)context.status='waiting';paint(context);}}
  function paint(context){
    if(!current(context)||!context.container)return;
    const container=context.container,state=snapshot(),busy=state.busy;
    container.replaceChildren();container.className='app-wallet-panel app-wallet-'+context.kind;
    if(context.kind==='connect')renderConnect(context,container,state);
    if(context.kind==='receive')renderReceive(context,container,state);
    if(context.kind==='send')renderSend(context,container,state);
    if(context.kind==='history')renderHistory(context,container,state);
    if(context.kind==='mainnet')renderMainnet(context,container);
    if(storageError&&context.status!=='storage'){const warning=paragraph('storage','app-wallet-status');warning.setAttribute('role','alert');container.append(warning);}
    if(context.status){const status=paragraph(context.status,'app-wallet-status');status.setAttribute('role',context.error?'alert':'status');container.append(status);}
    if(busy)container.setAttribute('aria-busy','true');else container.removeAttribute('aria-busy');
  }
  function renderMainnet(context,container){
    const presentation=(context.watchPresentation??0)+1;context.watchPresentation=presentation;
    container.append(paragraph('mainnetNote'));
    const form=node('form'),label=node('label',t('mainnetAddress')),input=node('input');
    input.type='text';input.value=context.watchAddress??'';input.maxLength=80;input.autocomplete='off';input.spellcheck=false;input.setAttribute('autocapitalize','off');input.setAttribute('data-wallet-action','watch-address');label.append(input);form.append(label);
    const consentLabel=node('label','','app-wallet-consent'),check=node('input');check.type='checkbox';check.checked=context.watchConsent===true;check.setAttribute('data-wallet-action','watch-consent');consentLabel.append(check,node('span',t('mainnetConsent')));form.append(consentLabel);
    const result=node('div','','app-mainnet-observation'),message=node('p','','app-wallet-note');
    const submit=button('mainnetRead','watch-balance',load,!check.checked||context.watchBusy);form.append(submit);container.append(form,result,message);
    function draw(){result.replaceChildren(node('strong',context.watchResult?formatNanoTon(context.watchResult.units)+' TON':'—','app-wallet-balance'));if(context.watchResult)result.append(node('p',t('mainnetObserved')+' · '+new Date(context.watchResult.observedAt).toISOString(),'app-wallet-note'));message.textContent=context.watchMessage?t(context.watchMessage):'';}
    function invalidate(){context.revision++;context.watchController?.abort();context.watchController=null;context.watchResult=null;context.watchMessage='';context.watchBusy=false;submit.disabled=!context.watchConsent;draw();}
    input.addEventListener('input',()=>{if(!current(context)||context.watchPresentation!==presentation)return;context.watchAddress=input.value;invalidate();});
    check.addEventListener('change',()=>{if(!current(context)||context.watchPresentation!==presentation)return;context.watchConsent=check.checked===true;invalidate();});
    form.addEventListener('submit',event=>{event.preventDefault();void load();});
    async function load(){
      if(!current(context)||context.watchPresentation!==presentation||context.watchBusy||context.watchConsent!==true)return;
      context.watchAddress=input.value;context.watchResult=null;context.watchMessage='';let address;
      try{const parsed=parseTonAddress(input.value.trim(),{allowRaw:true});if(parsed.testOnly===true)throw Error();address=parsed.raw;}catch{context.watchMessage='mainnetInvalid';draw();return;}
      if(typeof win.fetch!=='function'){context.watchMessage='mainnetUnknown';draw();return;}
      const revision=++context.revision,controller=new AbortController();context.watchController=controller;context.watchBusy=true;submit.disabled=true;message.textContent=t('busy');
      const timer=setTimeout(()=>controller.abort(),8000);
      try{
        const url=new URL('/api/ton/mainnet/balance',win.location.origin);url.searchParams.set('address',address);
        const response=await win.fetch(url,{method:'GET',headers:{Accept:'application/json'},credentials:'omit',redirect:'error',signal:controller.signal});
        if(!response.ok||response.headers.get('content-type')?.split(';')[0].trim().toLowerCase()!=='application/json')throw Error();
        const length=response.headers.get('content-length');if(length&&(!/^\d+$/.test(length)||Number(length)>4096))throw Error();
        const reader=response.body?.getReader();if(!reader)throw Error();const decoder=new TextDecoder('utf-8',{fatal:true});let text='',bytes=0;
        try{for(;;){const item=await reader.read();if(item.done)break;bytes+=item.value.byteLength;if(bytes>4096)throw Error();text+=decoder.decode(item.value,{stream:true});}text+=decoder.decode();}catch(error){await reader.cancel().catch(()=>{});throw error;}
        const data=JSON.parse(text);if(!data||typeof data!=='object'||Array.isArray(data)||Object.keys(data).sort().join(',')!=='address,nanoTon,network'||data.network!=='-239'||data.address!==address||typeof data.nanoTon!=='string'||!/^(?:0|[1-9][0-9]{0,19})$/.test(data.nanoTon)||BigInt(data.nanoTon)>TON_MAX_NANOTON)throw Error();
        if(current(context)&&context.revision===revision&&!controller.signal.aborted)context.watchResult={units:BigInt(data.nanoTon),observedAt:now()};
      }catch{if(current(context)&&context.revision===revision){context.watchResult=null;context.watchMessage='mainnetUnknown';}}
      finally{clearTimeout(timer);if(current(context)&&context.revision===revision){context.watchBusy=false;context.watchController=null;paint(context);}}
    }
    draw();
  }
  function openMainnetBalance(){return open('mainnet');}
  function renderConnect(context,container,state){
    container.append(paragraph('scope'));
    const label=node('label','','app-wallet-consent'),check=node('input');check.type='checkbox';check.checked=context.consent;check.setAttribute('data-wallet-action','consent');
    check.addEventListener('change',()=>{
      context.revision++;context.consent=check.checked;consented=check.checked;
      if(!check.checked){context.link=null;context.rows=[];context.status='consentRevoked';context.error=false;repo?.cancelReview();if(repo)void repo.disconnect().catch(()=>{});}
      emit();
    });label.append(check,node('span',t('consent')));container.append(label);
    if(state.account){container.append(node('p',state.account.friendly,'app-wallet-address'),paragraph('connected'),button('disconnect','disconnect',()=>disconnect()));advanced(container);return;}
    container.append(button('load','load',()=>run(context,async()=>{
      if(!current(context)||!context.consent||storageError)return;
      consented=true;const revision=context.revision;
      if(!port){
        const candidate=await factory(onLink,()=>permitted(context,revision));
        if(!permitted(context,revision)){candidate?.dispose?.();return;}
        try{repo=new TonWalletRepository(candidate,emit,store,{now,timeoutMs:100000});port=candidate;}catch(error){candidate?.dispose?.();throw error;}
      }
      const rows=await port.listWallets();
      if(!permitted(context,revision))return;
      context.rows=rows;context.selection=rows.find(row=>row.available)?.key??'';
    }),!context.consent||state.busy||storageError));
    if(context.rows.length){
      const label=node('label',t('choose'),'app-wallet-field'),select=node('select');select.setAttribute('data-wallet-action','wallet-choice');
      for(const row of context.rows){const option=node('option',row.name+(row.available?'':' · '+t('unavailable')));option.value=row.key;option.disabled=!row.available;select.append(option);}
      select.value=context.selection;select.disabled=state.busy;
      select.addEventListener('change',()=>{context.selection=select.value;paint(context);});label.append(select);container.append(label,paragraph('picker'));
      const selected=context.rows.find(row=>row.key===context.selection);
      container.append(button('approve','connect',()=>run(context,async()=>{
        if(!current(context)||!context.consent||!consented||!selected?.available)return;
        const revision=context.revision;context.connecting=true;
        try{await repo.connect(context.selection);}
        finally{
          context.connecting=false;context.link=null;
          // A closed/revoked UI must not leave a late permission as a live account.
          if(!permitted(context,revision))await repo.disconnect().catch(()=>{});
        }
      },'connected'),state.busy||!context.consent||!selected?.available));
    }
    if(context.link&&context.connecting&&context.consent){
      // No automatic window.open or navigation. This link requires a second click.
      const a=node('a',t('continue')+' · '+context.link.name,'button app-wallet-approval');a.href=context.link.url;a.target='_blank';a.rel='noopener noreferrer';a.setAttribute('data-wallet-action','approval-link');container.append(a);
    }
    advanced(container);
  }
  function renderReceive(context,container,state){
    if(!state.account){requireConnection(container);return;}
    container.append(paragraph('receiveNote'),node('h3',t('address')),node('p',state.account.friendly,'app-wallet-address'));
    container.append(button('copy','copy-address',()=>run(context,async()=>{
      const address=repo?.account?.friendly;if(!address)return;
      if(typeof win.navigator?.clipboard?.writeText!=='function'){context.status='clipboard';return;}
      await win.navigator.clipboard.writeText(address);
    },()=>context.status==='clipboard'?'clipboard':'copied'),state.busy));
    const value=state.balance?formatNanoTon(state.balance.units)+' test TON':'—';container.append(node('p',t('balance')+': '+value,'app-wallet-balance'));
    container.append(state.balance?node('p',t('observed')+': '+new Date(state.balance.observedAt).toISOString(),'app-wallet-note'):paragraph('unknown'));
    container.append(button('refresh','refresh',()=>refreshBalance(),state.busy||!consented));advanced(container);
  }
  function renderSend(context,container,state){
    if(!state.account){requireConnection(container);return;}
    if(storageError){container.append(paragraph('storage'));return;}
    const pending=repo.pending;
    if(pending){container.append(paragraph('reserved'),button('history','open-history',()=>openHistory()));advanced(container);return;}
    const review=repo.review;
    if(review){
      container.append(node('h3',t('reviewTitle')));
      const fields=node('dl','','app-wallet-review'),request=review.request;
      for(const [label,value] of [['testnet',t('testnet')],['from',request.from],['to',request.messages[0].address],['amount',formatNanoTon(BigInt(request.messages[0].amount))+' test TON'],['exact',request.messages[0].amount+' nanoTON'],['expiry',new Date(request.validUntil*1000).toISOString()],['fee',t('feeValue')]])fields.append(node('dt',t(label)),node('dd',value));
      container.append(fields,paragraph('plain'),button('confirm','confirm-send',()=>run(context,async()=>{
        if(!current(context)||!consented)return;
        return repo.send();
      },'unconfirmed'),state.busy||!consented),button('cancel','cancel-review',()=>{repo.cancelReview();context.status='';paint(context);},state.busy));return;
    }
    const form=node('form','','app-wallet-form');
    const recipientLabel=node('label',t('recipient'),'app-wallet-field'),recipient=node('input');recipient.type='text';recipient.value=context.recipient;recipient.maxLength=64;recipient.autocomplete='off';recipient.spellcheck=false;recipient.required=true;recipient.disabled=state.busy;recipient.setAttribute('data-wallet-action','recipient');recipientLabel.append(recipient);
    const amountLabel=node('label',t('amount'),'app-wallet-field'),amount=node('input');amount.type='text';amount.inputMode='decimal';amount.value=context.amount;amount.maxLength=30;amount.autocomplete='off';amount.required=true;amount.disabled=state.busy;amount.setAttribute('data-wallet-action','amount');amountLabel.append(amount);
    recipient.addEventListener('input',()=>{context.recipient=recipient.value;if(repo.review)repo.cancelReview();});amount.addEventListener('input',()=>{context.amount=amount.value;if(repo.review)repo.cancelReview();});
    form.append(recipientLabel,paragraph('recipientHelp'),amountLabel,paragraph('amountHelp'));
    const reviewButton=button('review','review',()=>{},state.busy||!consented);reviewButton.type='submit';form.append(reviewButton);
    form.addEventListener('submit',event=>{event.preventDefault();return run(context,async()=>{if(!current(context)||!consented)return;context.recipient=recipient.value;context.amount=amount.value;return repo.prepare({recipient:context.recipient.trim(),amount:context.amount.trim()});});});
    form.setAttribute('data-wallet-action','transfer-form');container.append(form);advanced(container);
  }
  function renderHistory(context,container,state){
    container.append(paragraph('historyNote'));
    if(!state.history.length)container.append(paragraph('empty'));
    for(const record of state.history.slice().reverse()){
      const card=node('article','','app-wallet-history-record');
      card.append(node('h3',formatNanoTon(BigInt(record.amount))+' test TON'),node('p',record.recipient,'app-wallet-address'));
      const labels={'awaiting-wallet':'awaiting',unknown:'uncertain','submitted-unverified':'submitted',rejected:'rejected','observed-testnet-receipt':'receipt'};
      card.append(paragraph(labels[record.status]??'uncertain'));
      if(record.messageHash)card.append(node('p',t('messageHash')+': '+record.messageHash,'app-wallet-hash'));
      if(record.receipt){card.append(node('p',t('observed')+': '+record.receipt.fetchedAt,'app-wallet-note'),node('p',t('senderHash')+': '+record.receipt.transactionHash,'app-wallet-hash'),node('p',t('recipientHash')+': '+record.receipt.recipientTransactionHash,'app-wallet-hash'),paragraph('evidence'));}
      if(record.messageHash&&record.status!=='rejected')card.append(button('reconcile','reconcile-'+record.id,()=>run(context,()=>repo.reconcile(record.id),'checked'),state.busy||!state.account||!consented));
      container.append(card);
    }
    container.append(button('copyHistory','copy-history',()=>run(context,async()=>{
      if(typeof win.navigator?.clipboard?.writeText!=='function'){context.status='clipboard';return;}
      await win.navigator.clipboard.writeText(JSON.stringify({schema:'yldx.ton-public-history-export.v1',network:'-3',records:snapshot().history},null,2));
    },()=>context.status==='clipboard'?'clipboard':'historyCopied'),state.busy||storageError));advanced(container);
  }
  function openConnect(){return open('connect');}
  function openReceive(){return open('receive');}
  function openSend(){return open('send');}
  function openHistory(){return open('history');}
  async function refreshBalance(){
    if(disposed||!repo?.account||!consented)return;
    return run(active,()=>repo.readBalance());
  }
  async function disconnect(){
    if(disposed)return;
    consented=false;
    if(active){active.consent=false;active.link=null;active.rows=[];active.status='disconnected';active.error=false;}
    try{await repo?.disconnect();}catch{}emit();
  }
  function pagehide(event){repo?.cancelReview();if(!event?.persisted)dispose();}
  win.addEventListener('pagehide',pagehide);
  function dispose(){if(disposed)return;disposed=true;closeActive();win.removeEventListener('pagehide',pagehide);repo?.dispose();port?.dispose();repo=null;port=null;}
  emit();
  return {snapshot,openConnect,openReceive,openSend,openHistory,openMainnetBalance,refreshBalance,disconnect,dispose};
}
