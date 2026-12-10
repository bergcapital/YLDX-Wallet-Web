// SPDX-License-Identifier: Apache-2.0
import {createAppProfileStore,DEFAULT_APP_PREFERENCES} from './app-profile-domain.mjs';
import {mountAppProfile} from './app-profile-view.mjs';
import {createAppWallet} from './app-wallet-view.mjs';
import {mountAppServices} from './app-services-view.mjs';
import {formatNanoTon} from './ton-domain.mjs';

const COPY={ru:{home:'Кошелёк',services:'Сервисы',activity:'История',profile:'Профиль',greeting:'ВАШЕ ПРОСТРАНСТВО',balance:'Баланс TON',connect:'Подключить кошелёк ↗',connectNote:'Кошелёк не подключён. Подключите его, чтобы увидеть баланс.',observed:'Наблюдение баланса',unknown:'Баланс пока неизвестен. Обновите по запросу.',receive:'Пополнить',send:'Отправить',exchange:'Обменять',explore:'Обзор адреса',cards:'Карты',details:'Подробнее ↗',cardTitle:'Ваша карта. Ваш стиль.',cardStatus:'Дизайн и предзаказ · YLDX Cards',tools:'Сервисы',all:'Все сервисы ↗',assets:'Активы',portfolio:'Портфель ↗',watchTitle:'Посмотреть любой адрес',watchCopy:'Токены и состав LP в Ethereum, Base и Sepolia.',disclosure:'Ключи остаются во внешнем кошельке. Здесь нет ввода seed-фразы. Переводы доступны только в TON testnet; коммерческие сервисы ещё не подключены.',privacy:'Конфиденциальность',hide:'Скрыть баланс',show:'Показать баланс',refresh:'Обновить баланс',close:'Закрыть',storedError:'Локальные настройки недоступны. Кошелёк продолжает работать; журнал переводов не изменён.',empty:'Пока нет переводов',emptyCopy:'Здесь появятся локальные записи ваших TON testnet переводов. Это журнал этого браузера, а не полная история блокчейна.',openHistory:'Открыть журнал и сверку',historyCopy:'Статус отправки не равен исполнению. Сверка доступна для подходящих записей; неподтверждённый результат остаётся неизвестным.',watchAddress:'Публичный адрес',watchNote:'Это запись для наблюдения, а не подключённый кошелёк. Скопируйте её и откройте обзор; запрос данных требует отдельного согласия.',copy:'Копировать адрес',copied:'Адрес скопирован',clipboard:'Не удалось скопировать. Выделите публичный адрес вручную.',notAuthority:'Только наблюдение · без подписи',ton:'TON · тестовая сеть',esim:'eSIM',stars:'Stars и Premium',play:'Play',steam:'Steam',bank:'Переводы',referral:'Приглашения',toolNames:{cards:'Карты',sbp:'СБП',esim:'eSIM',stars:'Stars','bank-withdraw':'На карту',play:'Play',steam:'Steam',referrals:'Друзья',onchain:'В блокчейн',promo:'Промокод'},promotions:'Возможности YLDX',playTitle:'Время для Play',playCopy:'Найдите все пары',installTitle:'Всегда под рукой',installCopy:'На главном экране',steamTitle:'Ваш игровой мир',steamCopy:'Знакомство со Steam',homeHistoryOpen:'Весь журнал ↗',homeHistoryNote:'Локальные записи TON testnet, не полная история блокчейна.',secondary:'Активы, карты и обзор адресов',historyMore:count=>'Локальных записей: '+count,historyStatuses:{'awaiting-wallet':'Ожидает ответа кошелька',unknown:'Исход неизвестен','submitted-unverified':'Получение не подтверждено',rejected:'Отклонено в кошельке','observed-testnet-receipt':'Наблюдались testnet-транзакции'},installHeading:'Кошелёк на главном экране',installIntro:'Откройте YLDX Wallet в Telegram, затем меню Mini App (⋯). Если клиент поддерживает ярлыки, выберите «Добавить на главный экран».',installBrowser:'В обычном браузере можно добавить эту страницу в закладки или использовать доступную команду добавления на главный экран.',installLimit:'Доступность зависит от Telegram, браузера и устройства. Это ярлык страницы, а не установка из App Store или Google Play. Нативные приложения пока не опубликованы.',installAdd:'Добавить на главный экран',installPrompted:'Запрос передан Telegram. Подтвердите добавление в нём. Наличие ярлыка здесь не проверяется.',installFailed:'Не удалось открыть запрос Telegram. Используйте инструкцию выше.',understood:'Понятно',exchangeHeading:'Обмен',exchangeLimit:'Обмен пока не подключён. В этой версии нет действующих котировок и обменного поставщика. Суммы, комиссии и результат обмена не рассчитываются; отправка не запрашивается.'},en:{home:'Wallet',services:'Services',activity:'Activity',profile:'Profile',greeting:'YOUR SPACE',balance:'TON balance',connect:'Connect wallet ↗',connectNote:'No wallet connected. Connect it to see the balance.',observed:'Balance observed',unknown:'Balance is unknown. Refresh on request.',receive:'Top up',send:'Send',exchange:'Exchange',explore:'Explore address',cards:'Cards',details:'Details ↗',cardTitle:'Your card. Your style.',cardStatus:'Design & preorder · YLDX Cards',tools:'Services',all:'All services ↗',assets:'Assets',portfolio:'Portfolio ↗',watchTitle:'Explore any public address',watchCopy:'Tokens and LP composition on Ethereum, Base and Sepolia.',disclosure:'Keys stay in your external wallet. No recovery phrase entry here. Transfers use TON testnet only; commercial providers are not connected.',privacy:'Privacy',hide:'Hide balance',show:'Show balance',refresh:'Refresh balance',close:'Close',storedError:'Local settings are unavailable. Wallet remains available; transfer journals were not changed.',empty:'No transfers yet',emptyCopy:'Your local TON testnet transfer records will appear here. This browser journal is not a complete blockchain history.',openHistory:'Open journal and reconciliation',historyCopy:'Submission is not execution. Eligible records can be reconciled; unconfirmed outcomes remain unknown.',watchAddress:'Public address',watchNote:'This watch-only record is not a connected wallet. Copy it and open the explorer; a data request requires separate consent.',copy:'Copy address',copied:'Address copied',clipboard:'Could not copy. Select the public address manually.',notAuthority:'Watch only · no signing',ton:'TON · testnet',esim:'eSIM',stars:'Stars & Premium',play:'Play',steam:'Steam',bank:'Transfers',referral:'Invitations',toolNames:{cards:'Cards',sbp:'SBP',esim:'eSIM',stars:'Stars','bank-withdraw':'To card',play:'Play',steam:'Steam',referrals:'Friends',onchain:'Onchain',promo:'Promo'},promotions:'Explore YLDX',playTitle:'Time for Play',playCopy:'Find every pair',installTitle:'Always within reach',installCopy:'On your home screen',steamTitle:'Your gaming world',steamCopy:'Explore Steam',homeHistoryOpen:'Full journal ↗',homeHistoryNote:'Local TON testnet records, not a complete blockchain history.',secondary:'Assets, cards and public addresses',historyMore:count=>'Local records: '+count,historyStatuses:{'awaiting-wallet':'Awaiting wallet response',unknown:'Unknown outcome','submitted-unverified':'Receipt unconfirmed',rejected:'Rejected in wallet','observed-testnet-receipt':'Testnet transactions observed'},installHeading:'Wallet on your home screen',installIntro:'Open YLDX Wallet in Telegram, then the Mini App menu (⋯). If your client supports shortcuts, choose Add to Home Screen.',installBrowser:'In an ordinary browser, bookmark this page or use its available Add to Home Screen command.',installLimit:'Availability depends on Telegram, browser and device. This is a page shortcut, not an App Store or Google Play installation. Native apps have not been published.',installAdd:'Add to Home Screen',installPrompted:'Request sent to Telegram. Confirm it there. This page does not verify that a shortcut was added.',installFailed:'The Telegram request could not be opened. Use the instructions above.',understood:'Got it',exchangeHeading:'Exchange',exchangeLimit:'Exchange is not connected. This version has no live quotes or exchange provider. It does not calculate amounts, fees or an exchange outcome and does not request a transfer.'}};
const TAB_IDS=['home','services','activity','profile'];
const TOOLS=[['cards','▰'],['sbp','↗'],['esim','◎'],['stars','✦'],['bank-withdraw','↙'],['play','▦'],['steam','◉'],['referrals','∞'],['onchain','⇄'],['promo','⌁']];

/** A local UI shell. All financial authority remains in the existing wallet repository. */
export function mountMiniApp({document:doc,window:win,profileStore,walletFactory=createAppWallet,servicesFactory=mountAppServices,profileMount=mountAppProfile,welcome=false}={}){
  const by=id=>doc.getElementById(id),root=doc.documentElement;
  let disposed=false,tab='home',hiddenBalance=false,prefs={...DEFAULT_APP_PREFERENCES},wallet,services,profileStop=null,sheetClose=null;
  const cleanup=[];const listen=(target,type,fn)=>{target?.addEventListener(type,fn);cleanup.push(()=>target?.removeEventListener(type,fn));};
  const c=()=>COPY[prefs.locale]||COPY.ru;
  function status(message){if(disposed)return;const node=by('app-status');node.textContent=message;node.hidden=!message;}
  let store=profileStore,profileError=false;
  try{store??=createAppProfileStore(win.localStorage);}catch{store=null;profileError=true;}
  if(store)try{prefs=store.readPreferences();}catch{profileError=true;}
  function node(tag,text,className){const el=doc.createElement(tag);if(text!==undefined)el.textContent=text;if(className)el.className=className;return el;}
  function showSheet({title,description='',render,onClose}={}){
    sheetClose?.();if(disposed)return ()=>{};
    const dialog=by('app-sheet'),content=by('app-sheet-content'),previous=doc.activeElement;
    by('app-sheet-title').textContent=title;by('app-sheet-description').textContent=description;by('app-sheet-description').hidden=!description;content.replaceChildren();content.className='';content.removeAttribute('aria-busy');content.removeAttribute('data-service-screen');
    let closed=false;
    const finish=()=>{if(closed)return;closed=true;dialog.removeEventListener('close',nativeClose);dialog.removeEventListener('cancel',cancel);if(dialog.open)dialog.close();if(sheetClose===finish)sheetClose=null;content.replaceChildren();content.className='';content.removeAttribute('aria-busy');content.removeAttribute('data-service-screen');onClose?.();if(!disposed&&previous?.isConnected)previous.focus?.();};
    const cancel=event=>{event.preventDefault();finish();};
    const nativeClose=()=>{if(!dialog.open)finish();};
    sheetClose=finish;dialog.addEventListener('close',nativeClose);dialog.addEventListener('cancel',cancel);
    try{render?.(content);dialog.showModal();by('app-sheet-close').focus();}catch(error){finish();throw error;}
    return finish;
  }
  listen(by('app-sheet-close'),'click',()=>sheetClose?.());
  function snapshot(){return wallet?.snapshot()??{account:null,balance:null,history:[],busy:false};}
  function updateWallet(){
    if(disposed)return;const state=snapshot(),connected=!!state.account;
    // A disconnected zero is only the empty UI, never an observed account balance.
    // Connected data that is absent or malformed stays unavailable, including
    // when an old observation remains in an injected/tearing-down view snapshot.
    let balanceState=connected?'unavailable':'disconnected',displayedAmount=connected?'—':'0';
    if(connected&&typeof state.balance?.units==='bigint'&&Number.isSafeInteger(state.balance.observedAt)&&state.balance.observedAt>=0){
      try{displayedAmount=formatNanoTon(state.balance.units);balanceState='observed';}catch{}
    }
    const amount=hiddenBalance?'••••':displayedAmount;
    for(const id of ['app-balance-value','app-asset-amount','app-context-balance'])by(id)?.setAttribute('data-balance-state',balanceState);
    by('app-balance-value').textContent=amount;by('app-asset-amount').textContent=amount+(hiddenBalance?'':' TON');
    by('app-account').textContent=connected?state.account.friendly.slice(0,6)+'…'+state.account.friendly.slice(-6):c().connect;
    by('app-account').setAttribute('aria-label',connected?c().ton+' · '+state.account.friendly:c().connect);
    by('app-balance-context').textContent=!connected?c().connectNote:balanceState==='observed'?c().observed+' · '+new Date(state.balance.observedAt).toLocaleTimeString(prefs.locale==='ru'?'ru-RU':'en-GB',{hour:'2-digit',minute:'2-digit'}):c().unknown;
    by('app-refresh').disabled=!connected||state.busy;
    if(by('app-context-balance'))by('app-context-balance').textContent=amount+(hiddenBalance?'':' TON');
    if(by('app-context-history'))by('app-context-history').textContent=String(Array.isArray(state.history)?state.history.length:state.history?.records?.length??0);
    renderHomeHistory(state);if(tab==='activity')renderActivity();
  }
  function applyPreferences(next){
    prefs={...next};root.lang=prefs.locale;root.dataset.theme=prefs.theme;root.dataset.motion=prefs.reducedMotion;
    const text=c(),texts={'app-greeting':text.greeting,'app-home-title':text.home+'.','app-watch-ton':prefs.locale==='en'?'TON balance by address ↗':'Баланс TON по адресу ↗','app-balance-label':text.balance,'app-receive-label':text.receive,'app-send-label':text.send,'app-exchange-label':text.exchange,'app-services-label':text.services,'app-cards-title':text.cards,'app-card-details':text.details,'app-card-title':text.cardTitle,'app-card-status':text.cardStatus,'app-tools-title':text.tools,'app-all-services':text.all,'app-assets-title':text.assets,'app-portfolio-link':text.portfolio,'app-watch-title':text.watchTitle,'app-watch-copy':text.watchCopy,'app-home-disclosure':text.disclosure,'app-privacy-link':text.privacy,'app-services-title':text.services+'.','app-activity-title':text.activity+'.','app-profile-title':text.profile+'.'};
    for(const [id,value]of Object.entries(texts))by(id).textContent=value;
    for(const key of TAB_IDS){const el=doc.querySelector('[data-nav-label="'+key+'"]');if(el)el.textContent=text[key];}
    by('app-profile-shortcut').setAttribute('aria-label',text.profile);by('app-sheet-close').setAttribute('aria-label',text.close);by('app-refresh').setAttribute('aria-label',text.refresh);
    by('app-hide-balance').setAttribute('aria-label',hiddenBalance?text.show:text.hide);
    by('app-profile-shortcut').textContent=prefs.alias?Array.from(prefs.alias)[0].toLocaleUpperCase():'Y';
    for(const id of TAB_IDS){const label=by('app-rail-'+id);if(label)label.textContent=text[id];}
    const en=prefs.locale==='en';
    const terminalText={'app-rail-label':en?'WORKSPACE':'ПРОСТРАНСТВО','app-rail-explore':text.explore+' ↗','app-rail-note':en?'Your keys. Your external wallet.':'Ваши ключи. Ваш внешний кошелёк.','app-prototype-label':en?'Explore the prototype':'Посмотреть прототип','app-prototype-hint':en?'Open YLDX Mini App':'Открыть YLDX Mini App','app-welcome-title':en?'Your Web3 space.':'Ваше пространство Web3.','app-welcome-description':en?'Wallet, cards and services. One space, under your control.':'Кошелёк, карты и сервисы. Под вашим контролем, в одном пространстве.','app-welcome-start':en?'Open wallet ↗':'Открыть кошелёк ↗','app-welcome-note':en?'Transfers · TON testnet. Keys stay in your external wallet.':'Переводы · TON testnet. Ключи остаются во внешнем кошельке.','app-context-network-label':en?'TRANSFER NETWORK':'СЕТЬ ПЕРЕВОДОВ','app-context-custody-label':en?'Signing':'Подпись','app-context-custody':en?'External wallet':'Внешний кошелёк','app-context-balance-label':text.balance,'app-context-history-label':en?'Local records':'Локальные записи','app-context-cards-title':en?'Cards in your ecosystem.':'Карты в вашей экосистеме.','app-context-cards-note':en?'Our DeFiGuru card module. Current terms appear on the service page.':'Наш модуль оформления на DeFiGuru. Актуальные условия — на странице сервиса.','app-context-trust-title':en?'A transparent foundation.':'Прозрачная основа.','app-context-trust-note':en?'Public source code. No recovery phrase entry on this page. Independent audit remains open.':'Исходный код открыт. Seed-фразы не вводятся на этой странице. Независимый аудит ещё не завершён.'};
    for(const [id,value]of Object.entries(terminalText)){const el=by(id);if(el)el.textContent=value;}
    const ecosystemText={'app-ecosystem-title':en?'YLDX ECOSYSTEM':'ЭКОСИСТЕМА YLDX','app-ecosystem-hint':en?'Swipe to explore →':'Листайте →','app-ecosystem-alpha-copy':en?'Explore the Alpha ecosystem.':'Откройте экосистему Alpha.','app-ecosystem-whitelabel-copy':en?'Your platform. Your brand.':'Ваша платформа. Ваш бренд.','app-ecosystem-trading-copy':en?'The strategy terminal.':'Терминал стратегий.','app-ecosystem-prediction-copy':en?'Explore event markets.':'Рынки событий.','app-ecosystem-terrasim-copy':en?'The world of real assets.':'Мир реальных активов.'};
    for(const [id,value]of Object.entries(ecosystemText)){const el=by(id);if(el)el.textContent=value;}
    const ecosystemTrack=by('app-ecosystem-track');if(ecosystemTrack)ecosystemTrack.setAttribute('aria-label',en?'YLDX ecosystem projects':'Проекты экосистемы YLDX');
    // These are fixed public navigation links: no identity, launch data,
    // wallet action, advertising SDK, automatic navigation or tracking request.
    for(const id of ['alpha','whitelabel','trading','prediction','terrasim']){const el=by('app-ecosystem-'+id+'-open');if(el)el.textContent=en?'Explore':'Открыть';}
    for(const [id,value]of Object.entries({'app-promo-play-title':text.playTitle,'app-promo-play-copy':text.playCopy,'app-promo-install-title':text.installTitle,'app-promo-install-copy':text.installCopy,'app-promo-steam-title':text.steamTitle,'app-promo-steam-copy':text.steamCopy,'app-home-history-title':text.activity,'app-home-history-open':text.homeHistoryOpen,'app-home-history-note':text.homeHistoryNote,'app-secondary-summary':text.secondary}))by(id).textContent=value;
    by('app-promotions').setAttribute('aria-label',text.promotions);
    renderTools();updateWallet();
    if(tab==='services')renderServices();
  }
  function renderTools(){const host=by('app-tools');host.replaceChildren();for(const [id,icon]of TOOLS){const b=node('button',undefined,'app-tool');b.type='button';b.setAttribute('data-service-id',id);const symbol=node('span',icon,'app-tool-icon');symbol.setAttribute('aria-hidden','true');b.append(symbol,node('strong',c().toolNames[id]));b.addEventListener('click',()=>openService(id));host.append(b);}}
  function renderHomeHistory(state){
    const host=by('app-home-history-content'),history=Array.isArray(state.history)?state.history:Array.isArray(state.history?.records)?state.history.records:[];host.replaceChildren();
    if(!history.length){const empty=node('div',undefined,'app-home-history-empty'),icon=node('span','↔');icon.setAttribute('aria-hidden','true');empty.append(icon,node('p',c().empty));host.append(empty);return;}
    host.append(node('p',c().historyMore(history.length),'app-home-history-count'));
    for(const record of history.slice(-3).reverse()){
      const status=Object.hasOwn(c().historyStatuses,record?.status)?record.status:'unknown',row=node('article',undefined,'app-home-history-row');row.setAttribute('data-record-status',status);row.append(node('span','↗','app-home-history-icon'),node('strong',c().historyStatuses[status]));
      if(Number.isSafeInteger(record?.createdAt)&&record.createdAt>=0&&record.createdAt<=8640000000000){const date=new Date(record.createdAt*1000),time=node('time',date.toLocaleString(prefs.locale==='ru'?'ru-RU':'en-GB',{day:'2-digit',month:'short',hour:'2-digit',minute:'2-digit'}),'app-home-history-time');time.setAttribute('datetime',date.toISOString());row.append(time);}
      host.append(row);
    }
  }
  function showInstall(){
    let close,alive=true,addShortcut=null;
    // Capability detection is limited to this explicitly opened instruction
    // sheet. It never requests identity, initData, storage or install status.
    try{const api=win.Telegram?.WebApp;if(typeof api?.isVersionAtLeast==='function'&&api.isVersionAtLeast('8.0')===true){const add=api.addToHomeScreen;if(typeof add==='function')addShortcut=()=>add.call(api);}}catch{}
    close=showSheet({title:c().installHeading,onClose:()=>{alive=false;},render:host=>{
      host.append(node('p',c().installIntro),node('p',c().installBrowser),node('p',c().installLimit,'app-muted'));
      if(addShortcut){const add=node('button',c().installAdd,'button');add.type='button';add.setAttribute('data-install-action','add-shortcut');const result=node('p','','app-muted');result.setAttribute('role','status');result.setAttribute('aria-live','polite');
        add.addEventListener('click',()=>{if(!alive||disposed||add.disabled)return;add.disabled=true;try{addShortcut();result.textContent=c().installPrompted;}catch{result.textContent=c().installFailed;}});host.append(add,result);}
      const button=node('button',c().understood,'button ghost');button.type='button';button.addEventListener('click',()=>close?.());host.append(button);
    }});
  }

  function showExchange(){showSheet({title:c().exchangeHeading,render:host=>{host.append(node('p',c().exchangeLimit,'app-muted'));const button=node('button',c().all,'button');button.type='button';button.addEventListener('click',()=>navigate('services'));host.append(button);}});}

  function renderServices(){services?.dispose();services=servicesFactory({document:doc,window:win,container:by('app-services-content'),getLocale:()=>prefs.locale,showSheet,onWalletAction:action=>walletAction(action)});}
  function openService(id){if(!services)renderServices();services.open(({bank:'sbp',referral:'referrals'})[id]||id);}
  function renderActivity(){
    const host=by('app-activity-content'),state=snapshot(),history=Array.isArray(state.history)?state.history:state.history?.records??[];host.replaceChildren();
    const panel=node('article',undefined,'app-empty');panel.append(node('span','↔','app-empty-icon'),node('h2',history.length?String(history.length)+' · '+c().activity:c().empty),node('p',history.length?c().historyCopy:c().emptyCopy));
    const b=node('button',c().openHistory,'button primary');b.type='button';b.addEventListener('click',()=>wallet.openHistory());panel.append(b);host.append(panel);
    // The full journal uses the repository view, including its exact statuses and reconciliation guards.
  }
  function watchAddress(item){showSheet({title:c().watchAddress,description:c().watchNote,render:host=>{host.append(node('p',item.network,'app-network'),node('code',item.displayAddress,'app-public-address'));const b=node('button',c().copy,'button');b.type='button';b.addEventListener('click',async()=>{try{await win.navigator.clipboard.writeText(item.displayAddress);if(!disposed)status(c().copied);}catch{status(c().clipboard);}});host.append(b);if(item.network!=='ton-testnet'){const a=node('a',c().portfolio,'button ghost');a.href='./portfolio.html';host.append(a);}host.append(node('p',c().notAuthority,'app-muted'));}});}
  function renderProfile(){profileStop?.();by('app-profile-content').replaceChildren();if(!store){by('app-profile-content').append(node('p',c().storedError,'app-alert'));return;}profileStop=profileMount({document:doc,window:win,container:by('app-profile-content'),store,onPreferences:applyPreferences,onWatchAddress:watchAddress});}
  function navigate(next){if(!TAB_IDS.includes(next)||disposed)return;sheetClose?.();tab=next;for(const id of TAB_IDS){by('app-'+id).hidden=id!==tab;const button=doc.querySelector('[data-tab="'+id+'"]');if(id===tab)button.setAttribute('aria-current','page');else button.removeAttribute('aria-current');}for(const button of by('app-desktop-nav')?.querySelectorAll('[data-jump]')??[]){if(button.dataset.jump===tab)button.setAttribute('aria-current','page');else button.removeAttribute('aria-current');}if(tab==='services')renderServices();if(tab==='profile')renderProfile();if(tab==='activity')renderActivity();win.scrollTo?.({top:0,behavior:'instant'});}
  function walletAction(action){if(disposed)return;if(action==='receive')wallet.openReceive();else if(action==='send')wallet.openSend();else if(action==='exchange')showExchange();else if(action==='services')navigate('services');else if(action==='history')navigate('activity');}
  wallet=walletFactory({document:doc,window:win,showSheet,onChange:updateWallet,getLocale:()=>prefs.locale});
  for(const button of by('app-desktop-nav')?.querySelectorAll('[data-jump]')??[])listen(button,'click',()=>navigate(button.dataset.jump));
  for(const id of TAB_IDS)listen(doc.querySelector('[data-tab="'+id+'"]'),'click',()=>navigate(id));
  for(const button of by('app-quick-actions').querySelectorAll('[data-action]'))listen(button,'click',()=>walletAction(button.dataset.action));
  listen(by('app-profile-shortcut'),'click',()=>navigate('profile'));
  listen(by('app-account'),'click',()=>wallet.openConnect());
  listen(by('app-watch-ton'),'click',()=>wallet.openMainnetBalance?.());
  listen(by('app-refresh'),'click',()=>Promise.resolve(wallet.refreshBalance()).catch(()=>status(c().unknown)));
  listen(by('app-hide-balance'),'click',()=>{hiddenBalance=!hiddenBalance;by('app-hide-balance').setAttribute('aria-pressed',String(hiddenBalance));by('app-hide-balance').setAttribute('aria-label',hiddenBalance?c().show:c().hide);updateWallet();});
  for(const id of ['app-card-offer','app-card-details','app-context-open-cards'])listen(by(id),'click',()=>openService('cards'));
  listen(by('app-all-services'),'click',()=>navigate('services'));
  listen(by('app-home-history-open'),'click',()=>wallet.openHistory());
  listen(by('app-promo-play'),'click',()=>openService('play'));listen(by('app-promo-steam'),'click',()=>openService('steam'));listen(by('app-promo-install'),'click',showInstall);
  const welcomeDialog=by('app-welcome');
  const closeWelcome=()=>{if(welcomeDialog?.open)welcomeDialog.close();if(!disposed){by('app-account').focus?.({preventScroll:true});win.scrollTo?.({top:0,behavior:'instant'});}};
  listen(by('app-welcome-start'),'click',closeWelcome);
  listen(welcomeDialog,'cancel',event=>{event.preventDefault();closeWelcome();});
  const dispose=()=>{if(disposed)return;disposed=true;if(welcomeDialog?.open)welcomeDialog.close();sheetClose?.();wallet?.dispose();services?.dispose();profileStop?.();for(const off of cleanup.splice(0))off();};
  listen(win,'pagehide',event=>{if(!event.persisted)dispose();});applyPreferences(prefs);if(profileError)status(c().storedError);
  if(welcome&&welcomeDialog?.showModal)welcomeDialog.showModal();
  return Object.freeze({navigate,showSheet,dispose,snapshot});
}
if(typeof document!=='undefined'&&typeof window!=='undefined')mountMiniApp({document,window,welcome:document.body?.dataset.entry==='miniapp'});
