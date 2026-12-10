// SPDX-License-Identifier: Apache-2.0
// Local service exploration. Missing providers cannot create quotes, payments,
// orders, card accounts, referral entitlements or product-delivery observations.
import {serviceAvailability} from './service-domain.mjs';

const freeze=value=>{
  if(value&&typeof value==='object'){for(const child of Object.values(value))freeze(child);Object.freeze(value);}
  return value;
};
const text=(ru,en)=>({ru,en});
export const APP_SERVICE_SCREENS=freeze([
  {id:'cards',category:'payments',icon:'▰',family:'cards',title:text('Карты','Cards'),detail:text('Коллекция YLDX','YLDX collection')},
  {id:'sbp',category:'payments',icon:'↗',family:'fiat',title:text('СБП','SBP'),detail:text('Банковские переводы','Bank transfers')},
  {id:'bank-topup',category:'payments',icon:'＋',family:'fiat',title:text('Пополнить','Top up'),detail:text('Способы пополнения','Top-up methods')},
  {id:'qr',category:'payments',icon:'▦',family:'fiat',title:text('Оплатить QR','Pay with QR'),detail:text('Платёжные маршруты','Payment routes')},
  {id:'bank-withdraw',category:'payments',icon:'↙',family:'fiat',title:text('Вывести в банк','To a bank'),detail:text('На карту или счёт','To a card or account')},
  {id:'esim',category:'travel',icon:'◉',family:'esim',title:text('eSIM','eSIM'),detail:text('Выберите направление','Choose a destination')},
  {id:'stars',category:'digital',icon:'✦',family:'digital_goods',title:text('Telegram Stars','Telegram Stars'),detail:text('Для себя или в подарок','For yourself or as a gift')},
  {id:'premium',category:'digital',icon:'◇',family:'digital_goods',title:text('Telegram Premium','Telegram Premium'),detail:text('Выберите срок','Choose a duration')},
  {id:'steam',category:'digital',icon:'⌘',family:'digital_goods',title:text('Steam','Steam'),detail:text('Игровой аккаунт','Gaming account')},
  {id:'referrals',category:'extras',icon:'◎',family:null,title:text('Приглашения','Invitations'),detail:text('Поделиться приложением','Share the app')},
  {id:'promo',category:'extras',icon:'⌁',family:null,title:text('Промокод','Promo code'),detail:text('Правила и проверка','Terms and validation')},
  {id:'play',category:'extras',icon:'◈',family:null,title:text('YLDX Play','YLDX Play'),detail:text('Игра на память','A memory game')},
  {id:'onchain',category:'payments',icon:'⇄',family:null,title:text('Криптоперевод','Crypto transfer'),detail:text('TON testnet','TON testnet')},
]);

// An offline navigation list, not a supplier catalogue or coverage assertion.
const COUNTRIES=freeze([
  ['AE','asia','ОАЭ','United Arab Emirates'],['AM','asia','Армения','Armenia'],
  ['AT','europe','Австрия','Austria'],['AZ','asia','Азербайджан','Azerbaijan'],
  ['BR','americas','Бразилия','Brazil'],['CA','americas','Канада','Canada'],
  ['CH','europe','Швейцария','Switzerland'],['CN','asia','Китай','China'],
  ['CY','europe','Кипр','Cyprus'],['DE','europe','Германия','Germany'],
  ['EG','africa','Египет','Egypt'],['ES','europe','Испания','Spain'],
  ['FR','europe','Франция','France'],['GB','europe','Великобритания','United Kingdom'],
  ['GE','asia','Грузия','Georgia'],['GR','europe','Греция','Greece'],
  ['ID','asia','Индонезия','Indonesia'],['IL','asia','Израиль','Israel'],
  ['IN','asia','Индия','India'],['IT','europe','Италия','Italy'],
  ['JP','asia','Япония','Japan'],['KZ','asia','Казахстан','Kazakhstan'],
  ['MX','americas','Мексика','Mexico'],['PT','europe','Португалия','Portugal'],
  ['RU','europe','Россия','Russia'],['SG','asia','Сингапур','Singapore'],
  ['TH','asia','Таиланд','Thailand'],['TR','asia','Турция','Türkiye','Turkey'],
  ['US','americas','США','United States'],['VN','asia','Вьетнам','Vietnam'],
]);
const normalized=value=>value.normalize('NFKC').toLocaleLowerCase('en').replace(/ё/g,'е').trim();
export function searchESimCountries({query='',region='all',locale='ru'}={}){
  if(typeof query!=='string'||query.length>100)throw new Error('INVALID_COUNTRY_QUERY');
  if(!['all','europe','asia','americas','africa'].includes(region))throw new Error('INVALID_COUNTRY_REGION');
  if(!['ru','en'].includes(locale))throw new Error('INVALID_LOCALE');
  const search=normalized(query),terms=search.split(/\s+/).filter(Boolean);
  const exactCode=/^[a-z]{2}$/.test(search)&&COUNTRIES.some(row=>row[0].toLowerCase()===search);
  return freeze(COUNTRIES.filter(row=>(region==='all'||row[1]===region)&&(exactCode?row[0].toLowerCase()===search:terms.every(term=>normalized([row[0],...row.slice(2)].join(' ')).includes(term))))
    .map(([code,area,ru,en])=>({code,region:area,name:locale==='en'?en:ru,coverage:'UNCONFIRMED'})));
}

/** Local, non-financial memory toy. No score/reward/referral or storage binding. */
export function createLocalMemoryGame(random=Math.random){
  if(typeof random!=='function')throw new Error('INVALID_GAME_RANDOM');
  let deck=[],flipped=[],matched=new Set(),moves=0;
  const snapshot=()=>freeze({moves,matchedPairs:matched.size/2,complete:matched.size===8,busy:flipped.length===2,
    cards:deck.map((symbol,index)=>({index,symbol:flipped.includes(index)||matched.has(index)?symbol:null,revealed:flipped.includes(index),matched:matched.has(index)}))});
  function reset(){
    deck=['◆','○','✦','△','◆','○','✦','△'];
    for(let i=deck.length-1;i>0;i--){const value=random();if(!Number.isFinite(value)||value<0||value>=1)throw new Error('INVALID_GAME_RANDOM');const j=Math.floor(value*(i+1));[deck[i],deck[j]]=[deck[j],deck[i]];}
    flipped=[];matched=new Set();moves=0;return snapshot();
  }
  function flip(index){
    if(!Number.isInteger(index)||index<0||index>=8)throw new Error('INVALID_GAME_CARD');
    if(flipped.length===2||matched.has(index)||flipped.includes(index))return snapshot();
    flipped.push(index);
    if(flipped.length===2){moves++;if(deck[flipped[0]]===deck[flipped[1]]){for(const card of flipped)matched.add(card);flipped=[];}}
    return snapshot();
  }
  reset();return Object.freeze({snapshot,reset,flip,hideMismatch(){if(flipped.length===2)flipped=[];return snapshot();}});
}

const COPY=freeze({
  ru:{title:'Сервисы',intro:'Платежи, путешествия, цифровые сервисы и полезные инструменты.',all:'Все',payments:'Платежи',travel:'Поездки',digital:'Цифровые',extras:'Ещё',search:'Найти сервис',empty:'Ничего не найдено. Попробуйте другое название.',notConnected:'Поставщик не подключён',notReady:'Покупка пока недоступна',preview:'Обзор возможностей',providerNote:'Здесь можно выбрать сценарий. Для оплаты нужны поставщик, действующие условия и подтверждённая доставка. Сейчас заказы и списания не создаются.',back:'Назад',select:'Выбрать',selected:'Выбрано',local:'Только на этом экране',noCheckout:'Оплата недоступна',requirements:'До оформления',cardsIntro:'Пять вариантов из нашего модуля YLDX Cards. Выбор здесь — только визуальное превью, а не выпущенная карта; актуальная доступность предложений здесь не проверена.',cardVisual:'Превью оформления',cardRequired:['Подключённый эмитент и список доступных стран.','Тариф, комиссии, лимиты и правила возвратов.','Условия проверки клиента и защиты его данных.'],cardNote:'Окончательный дизайн и условия выберите в модуле YLDX Cards. Визуальный выбор здесь не открывает счёт и не подаёт заявку. Номер карты, платёжная сеть и преимущества не присвоены.',cardAction:'Выпуск внутри Mini App недоступен',cardModule:'Выбрать свою карту',cardModuleNote:'Оформление на сайте DeFiGuru. Доступность, цена и условия проверяются там; этот Mini App не принимает платёж и не подтверждает выпуск карты.',cardModuleBrief:'Предзаказ оформляется на DeFiGuru. Цена и условия выпуска — на странице сервиса.',cardLocalStatus:'Выпуск внутри Mini App не подключён',quoteRequired:'Точная сумма, валюта, комиссия, получатель и срок предложения будут показаны до подтверждения.',fiatRequired:'Нужны банковский партнёр, доступный маршрут и сверка платежей. Банковские и персональные данные здесь не запрашиваются.',sbpIntro:'Перевод по номеру телефона или банковскому маршруту станет доступен после подключения платёжного партнёра.',topupIntro:'Выберите способ пополнения. Банковские способы ещё не подключены; получение TON testnet открывает существующий кошелёк.',qrIntro:'Здесь появится оплата поддерживаемых QR. Камера и платёжные QR не запрашиваются, пока нет проверенного маршрута и получателя.',withdrawIntro:'Вывод на банковскую карту или счёт требует отдельного платёжного партнёра. Onchain-перевод не является банковским зачислением.',bankCard:'Банковская карта',bankAccount:'Банковский счёт',phone:'По телефону · СБП',receiveTon:'Получить TON testnet',sendTon:'Отправить TON testnet',onchainIntro:'Подключите внешний TON-кошелёк. Подпись выполняется в нём; YLDX не запрашивает вашу сид-фразу. Сейчас доступны только нативные переводы в testnet, без покупки товаров.',countrySearch:'Найти страну',countryList:'Направления',countriesNote:'Список стран для навигации. Покрытие, тарифы и доступность ещё не подтверждены поставщиком.',countryEmpty:'Страна не найдена. Измените поиск или регион.',europe:'Европа',asia:'Азия',americas:'Америка',africa:'Африка',coverage:'Покрытие не подтверждено',esimRequired:['Совместимое устройство без операторской блокировки.','Подтверждённые покрытие, объём данных, срок и цена.','Проверяемая выдача eSIM, активация и правила возврата.'],esimAction:'Тарифы не подключены',telegramNote:'Цифровые товары внутри Telegram оформляются по правилам Telegram Stars. Крипто- и банковская оплата вместо Stars здесь не включены.',recipient:'Для кого',myself:'Для себя',gift:'В подарок',quantity:'Количество Stars',duration:'Срок Premium',months:value=>`${value} мес.`,selectionDraft:'Черновик выбора',starsIntro:'Выберите количество для будущего предложения. Здесь нет текущей цены и покупки Stars.',premiumIntro:'Выберите срок и вариант подарка. Проверка получателя и действующие условия появятся после подключения поставщика.',recipientNote:'Имя пользователя или другие данные получателя сейчас не нужны. Они будут запрошены только при действующем предложении.',steamIntro:'Выберите регион для изучения сценария. Это не проверка доступности и не пополнение аккаунта.',region:'Регион аккаунта',otherRegion:'Другой регион',steamRequired:['Проверка поддерживаемого региона и валюты аккаунта.','Конечное зачисление, комиссия и допустимый способ оплаты.','Подтверждение доставки, поддержка ошибок и возвратов.'],steamNote:'Логин Steam, пароль и платёжные данные здесь не запрашиваются.',referralIntro:'Поделитесь приложением. Это обычная ссылка YLDX, без реферального кода и обещания награды.',programInactive:'Реферальная программа не запущена',referralNote:'Уровни, начисления и кешбэк появятся только после утверждения правил, оператора и источника наград. Поделиться приложением можно уже сейчас.',copyApp:'Скопировать ссылку',copied:'Ссылка скопирована.',copyUnavailable:'Не удалось скопировать. Откройте ссылку ниже.',appLink:'Открыть YLDX Wallet',promoIntro:'Проверьте формат кода локально. Проверка права на скидку и применение промокода не подключены.',promoLabel:'Промокод',promoCheck:'Проверить формат',promoInvalid:'Используйте от 3 до 32 латинских букв, цифр, дефис или подчёркивание.',promoValid:'Формат кода допустим. Активность, условия и право на бонус не проверены; код не применён.',promoPrivacy:'Не вводите пароли, сид-фразы или коды подтверждения. Код не отправляется и не сохраняется.',playIntro:'Найдите четыре пары символов. Бесплатная игра на память без денег, ставок, призов и начислений.',startOver:'Новая игра',moves:'Ходы',pairs:'Пары',playComplete:'Все пары найдены. Можно начать снова.',playMatch:'Найдена пара.',playMismatch:'Разные символы. Запомните их.',playChoose:'Откройте два символа.',hiddenCard:index=>`Закрытый символ ${index+1}`,visibleCard:(symbol,index)=>`Символ ${index+1}: ${symbol}`,playLocal:'Результат существует только до закрытия этого экрана и не влияет на баланс.'},
  en:{title:'Services',intro:'Payments, travel, digital services and useful tools.',all:'All',payments:'Payments',travel:'Travel',digital:'Digital',extras:'More',search:'Find a service',empty:'Nothing found. Try a different name.',notConnected:'Provider not connected',notReady:'Purchases unavailable',preview:'Explore',providerNote:'Choose a scenario here. Payments require a provider, live terms and verified delivery. No orders or charges are created now.',back:'Back',select:'Select',selected:'Selected',local:'On this screen only',noCheckout:'Checkout unavailable',requirements:'Before applying',cardsIntro:'Five finishes from our existing YLDX Cards module. Selection here is a visual preview, not an issued card; current offer availability has not been verified here.',cardVisual:'Design preview',cardRequired:['A connected issuer and supported-country list.','Pricing, fees, limits and refund terms.','Customer-verification and data-protection terms.'],cardNote:'Choose the final design and terms in the YLDX Cards module. Choosing a preview here does not open an account or submit an application. No card number, payment network or benefits have been assigned.',cardAction:'Issuance in this Mini App unavailable',cardModule:'Choose your card',cardModuleNote:'Card ordering takes place on the DeFiGuru website. Availability, price and terms must be checked there; this Mini App does not accept payment or confirm card issuance.',cardModuleBrief:'Preorders are placed on DeFiGuru. Pricing and issuance terms are on the service page.',cardLocalStatus:'Issuance in this Mini App not connected',quoteRequired:'The exact amount, currency, fee, recipient and quote expiry must be shown before confirmation.',fiatRequired:'A banking partner, available route and payment reconciliation are required. No banking or personal details are requested here.',sbpIntro:'Phone-number or bank-route transfers need a connected payment partner.',topupIntro:'Choose a top-up method. Bank methods are not connected; receiving TON testnet opens the existing wallet.',qrIntro:'Supported QR payments will be shown here. No camera access or payment QR is requested without a verified route and recipient.',withdrawIntro:'Payouts to a bank card or account need a separate payment partner. An onchain transfer is not a bank credit.',bankCard:'Bank card',bankAccount:'Bank account',phone:'Phone number · SBP',receiveTon:'Receive TON testnet',sendTon:'Send TON testnet',onchainIntro:'Connect an external TON wallet. It signs transactions; YLDX does not request your recovery phrase. Only native testnet transfers are available, without purchasing goods.',countrySearch:'Find a country',countryList:'Destinations',countriesNote:'A country navigation list. Coverage, plans and availability have not been confirmed by a supplier.',countryEmpty:'Country not found. Change your search or region.',europe:'Europe',asia:'Asia',americas:'Americas',africa:'Africa',coverage:'Coverage unconfirmed',esimRequired:['A compatible device without a carrier lock.','Confirmed coverage, data allowance, validity and price.','Traceable eSIM delivery, activation and refund terms.'],esimAction:'Plans not connected',telegramNote:'Digital goods inside Telegram follow Telegram Stars rules. Crypto and bank-payment substitutes for Stars are not enabled here.',recipient:'For whom',myself:'For myself',gift:'As a gift',quantity:'Stars quantity',duration:'Premium duration',months:value=>`${value} months`,selectionDraft:'Selection draft',starsIntro:'Choose a quantity for a future offer. No live price or Stars purchase is available here.',premiumIntro:'Choose a duration and gift option. Recipient verification and live terms require a connected supplier.',recipientNote:'No username or other recipient details are needed now. They will only be requested for a live offer.',steamIntro:'Choose an account region to explore the scenario. This does not verify availability or credit an account.',region:'Account region',otherRegion:'Other region',steamRequired:['Supported account region and currency checked.','Final credit amount, fee and permitted payment method.','Verified delivery, error support and refunds.'],steamNote:'No Steam login, password or payment details are requested here.',referralIntro:'Share the app. This is an ordinary YLDX link, without a referral code or reward promise.',programInactive:'Referral programme not live',referralNote:'Levels, accruals and cashback require approved terms, an operator and reward funding. You can already share the app.',copyApp:'Copy app link',copied:'Link copied.',copyUnavailable:'Could not copy. Open the link below.',appLink:'Open YLDX Wallet',promoIntro:'Check a code’s format locally. Discount eligibility and code application are not connected.',promoLabel:'Promo code',promoCheck:'Check format',promoInvalid:'Use 3 to 32 Latin letters, digits, a hyphen or an underscore.',promoValid:'The code format is valid. Activity, terms and bonus eligibility are unverified; the code has not been applied.',promoPrivacy:'Do not enter passwords, recovery phrases or verification codes. The code is not sent or saved.',playIntro:'Find four pairs of symbols. A free memory game without money, stakes, prizes or accruals.',startOver:'New game',moves:'Moves',pairs:'Pairs',playComplete:'All pairs found. You can play again.',playMatch:'A pair found.',playMismatch:'Different symbols. Remember them.',playChoose:'Reveal two symbols.',hiddenCard:index=>`Hidden symbol ${index+1}`,visibleCard:(symbol,index)=>`Symbol ${index+1}: ${symbol}`,playLocal:'The result only lasts until this screen is closed and does not affect the balance.'},
});

const SERVICE_ALIASES=freeze({fiat:'sbp','telegram-goods':'stars'});
const PUBLIC_APP_URL='https://wallet.yldx.ai/miniapp.html';
// Preserved from the existing Flutter card-preorder module; the fixed link is
// source continuity, not evidence of live issuer/provider or checkout acceptance.
const YLDX_CARDS_MODULE_URL='https://defiguru.ai/services/wallet?brand=yldx#wallet-card-design';
const YLDX_CARD_FINISHES=freeze(['Obsidian','Aurora','Ice','Gold','Lilac']);

/** The shell owns dialog focus/navigation. This view owns its local DOM/timers. */
export function mountAppServices({document:doc,window:scope,container,getLocale=()=> 'ru',showSheet,onWalletAction=()=>{},gameRandom=Math.random}={}){
  if(!doc?.createElement||!container?.replaceChildren||typeof showSheet!=='function')return Object.freeze({dispose(){},open(){return false;}});
  let disposed=false,category='all',query='',active=null;
  const cleanups=[];
  const lang=()=>getLocale()==='en'?'en':'ru';
  const copy=()=>COPY[lang()];
  function el(tag,className,content){const node=doc.createElement(tag);if(className)node.className=className;if(content!==undefined)node.textContent=String(content);return node;}
  function listen(node,type,fn,list=cleanups){node.addEventListener(type,fn);list.push(()=>node.removeEventListener(type,fn));}
  function button(label,fn,{className='app-services-choice',list=cleanups,id,disabled=false}={}){
    const node=el('button',className,label);node.type='button';node.disabled=disabled;
    if(id)node.setAttribute('data-service-action',id);
    if(fn)listen(node,'click',fn,list);return node;
  }
  function closeActive(){if(!active)return;const previous=active;active=null;previous.cleanup();previous.close?.();}
  function open(rawId){
    if(disposed)return false;
    const id=Object.hasOwn(SERVICE_ALIASES,rawId)?SERVICE_ALIASES[rawId]:rawId;
    const entry=APP_SERVICE_SCREENS.find(item=>item.id===id);if(!entry)return false;
    closeActive();
    const sheet={closed:false,events:[],timers:new Set(),close:null,host:null,cleanup(){
      if(this.closed)return;this.closed=true;
      for(const token of this.timers)cancelTimer(token);this.timers.clear();
      for(const off of this.events.splice(0))off();
    }};
    active=sheet;
    const c=copy(),locale=lang();
    const alive=()=>!disposed&&!sheet.closed&&active===sheet;
    const node=(tag,className,value)=>el(tag,className,value);
    const note=(host,value)=>host.append(node('p','app-services-note',value));
    const heading=(host,value)=>host.append(node('h3','app-services-section-title',value));
    const action=(host,label,fn,options={})=>{const b=button(label,()=>{if(alive())fn?.();},{...options,list:sheet.events});host.append(b);return b;};
    const disabled=(host,label)=>action(host,label,null,{className:'app-services-primary',disabled:true,id:'checkout-unavailable'});
    const list=(host,values)=>{const ul=node('ul','app-services-checklist');for(const value of values)ul.append(node('li','',value));host.append(ul);};
    function status(host,label=c.notConnected){const value=node('p','app-services-status',label);value.setAttribute('data-service-state',entry.family?serviceAvailability(null,{family:entry.family}).reason:'RULES_NOT_CONFIGURED');host.append(value);}
    function chooser(host,label,options,selected,onSelect){
      heading(host,label);const group=node('div','app-services-tabs');group.setAttribute('role','group');group.setAttribute('aria-label',label);
      for(const option of options){const b=action(group,option.label,()=>onSelect(option.value),{id:'choice-'+option.value});b.setAttribute('aria-pressed',String(option.value===selected));}
      host.append(group);
    }
    function walletAction(actionName){closeActive();if(!disposed)onWalletAction(actionName);}
    function resetBody(){for(const off of sheet.events.splice(0))off();sheet.host.replaceChildren();}
    function renderCards(selected='obsidian'){
      resetBody();const host=sheet.host;
      const showcase=node('div','app-services-card-showcase'),face=node('div','app-services-card-face');face.setAttribute('role','group');
      const logo=node('img','app-services-card-logo');logo.src='./mark.svg';logo.width=32;logo.height=32;logo.alt='YLDX';
      const brand=node('span','app-services-card-brand','YLDX Cards'),finishName=node('strong','app-services-card-finish');
      const brain=node('img','app-services-brain');brain.src='./defiguru-brain.webp';brain.width=240;brain.height=240;brain.alt='';brain.setAttribute('aria-hidden','true');
      face.append(logo,brand,brain,finishName,node('span','app-services-card-caption',c.cardVisual));showcase.append(face);host.append(showcase);
      const options=node('div','app-services-finish-options');options.setAttribute('role','group');options.setAttribute('aria-label',locale==='en'?'Card finish':'Вариант оформления');
      const finishButtons=[];
      for(const finish of YLDX_CARD_FINISHES){
        const key=finish.toLowerCase();
        const choice=action(options,finish,()=>chooseFinish(key),{className:'app-services-finish-choice cards-'+key,id:'card-'+key});
        choice.setAttribute('aria-label','YLDX Cards · '+finish);choice.setAttribute('data-finish',key);finishButtons.push([key,choice]);
      }
      function chooseFinish(key){
        const finish=YLDX_CARD_FINISHES.find(name=>name.toLowerCase()===key);if(!finish)return;
        face.setAttribute('data-finish',key);face.setAttribute('aria-label','YLDX Cards · '+finish+' · '+c.cardVisual);finishName.textContent=finish;
        for(const [value,choice] of finishButtons)choice.setAttribute('aria-pressed',String(value===key));
      }
      chooseFinish(selected);host.append(options);
      const moduleLink=node('a','app-services-primary',c.cardModule);moduleLink.href=YLDX_CARDS_MODULE_URL;moduleLink.target='_blank';moduleLink.setAttribute('rel','noopener noreferrer');moduleLink.setAttribute('data-service-action','open-cards-module');host.append(moduleLink);
      note(host,c.cardModuleBrief);
      const conditions=node('details','app-services-card-conditions'),summary=node('summary','',locale==='en'?'Terms & limitations':'Условия и ограничения');conditions.append(summary);
      note(conditions,c.cardsIntro);note(conditions,c.cardModuleNote);status(conditions,c.cardLocalStatus);heading(conditions,c.requirements);list(conditions,c.cardRequired);note(conditions,c.cardNote);disabled(conditions,c.cardAction);host.append(conditions);
    }
    function renderFiat(selected=id){
      resetBody();const host=sheet.host;
      const intros={sbp:c.sbpIntro,'bank-topup':c.topupIntro,qr:c.qrIntro,'bank-withdraw':c.withdrawIntro};
      note(host,intros[selected]);
      chooser(host,c.preview,['sbp','bank-topup','qr','bank-withdraw'].map(value=>({value,label:APP_SERVICE_SCREENS.find(item=>item.id===value).title[locale]})),selected,renderFiat);
      status(host);note(host,c.quoteRequired);note(host,c.fiatRequired);disabled(host,c.noCheckout);
      if(selected==='bank-topup')action(host,c.receiveTon,()=>walletAction('receive'),{className:'app-services-primary',id:'receive'});
      if(selected==='bank-withdraw')action(host,c.sendTon,()=>walletAction('send'),{id:'send'});
    }
    function renderESim(){
      resetBody();const host=sheet.host;let region='all';
      note(host,c.countriesNote);
      const label=node('label','app-services-label',c.countrySearch),input=node('input','app-services-search');input.type='search';input.maxLength=100;input.placeholder=c.countrySearch;input.setAttribute('aria-label',c.countrySearch);label.append(input);host.append(label);
      const filters=node('div','app-services-tabs');filters.setAttribute('role','group');filters.setAttribute('aria-label',c.countryList);
      const buttons=[];
      for(const value of ['all','europe','asia','americas','africa'])buttons.push([value,action(filters,c[value],()=>{region=value;renderResults();},{id:'region-'+value})]);
      host.append(filters);
      const results=node('div','app-services-country-list'),count=node('p','app-services-note');count.setAttribute('role','status');host.append(count,results);let resultListeners=[];
      sheet.events.push(()=>{for(const off of resultListeners.splice(0))off();});
      function renderResults(){
        const rows=searchESimCountries({query:input.value.slice(0,100),region,locale});
        for(const [value,b] of buttons)b.setAttribute('aria-pressed',String(value===region));
        for(const off of resultListeners.splice(0))off();
        results.replaceChildren();count.textContent=rows.length?`${c.countryList} · ${rows.length}`:c.countryEmpty;
        for(const country of rows){const b=button('',()=>{if(alive())renderCountry(country);},{list:resultListeners,id:'country-'+country.code});results.append(b);b.append(node('span','app-services-country-code',country.code),node('span','',country.name),node('span','app-services-chevron','›'));}
      }
      listen(input,'input',renderResults,sheet.events);renderResults();
    }
    function renderCountry(country){
      resetBody();const host=sheet.host;action(host,'‹ '+c.back,renderESim,{id:'countries-back'});
      heading(host,country.name);status(host,c.coverage);heading(host,c.requirements);list(host,c.esimRequired);disabled(host,c.esimAction);
    }
    function renderTelegram({product=id,recipient='self',quantity=100,duration=3}={}){
      resetBody();const host=sheet.host;note(host,product==='premium'?c.premiumIntro:c.starsIntro);
      chooser(host,c.preview,[{value:'stars',label:'Stars'},{value:'premium',label:'Premium'}],product,value=>renderTelegram({product:value,recipient,quantity,duration}));
      chooser(host,c.recipient,[{value:'self',label:c.myself},{value:'gift',label:c.gift}],recipient,value=>renderTelegram({product,recipient:value,quantity,duration}));
      if(product==='stars')chooser(host,c.quantity,[50,100,250,500,1000].map(value=>({value,label:String(value)+' ★'})),quantity,value=>renderTelegram({product,recipient,quantity:value,duration}));
      else chooser(host,c.duration,[3,6,12].map(value=>({value,label:c.months(value)})),duration,value=>renderTelegram({product,recipient,quantity,duration:value}));
      const selected=node('p','app-services-selection',`${c.selectionDraft}: ${product==='stars'?quantity+' Stars':'Premium · '+c.months(duration)} · ${recipient==='gift'?c.gift:c.myself}`);selected.setAttribute('role','status');host.append(selected);
      note(host,c.recipientNote);status(host);note(host,c.telegramNote);disabled(host,c.noCheckout);
    }
    function renderSteam(selected='other'){
      resetBody();const host=sheet.host;note(host,c.steamIntro);
      chooser(host,c.region,[{value:'RU',label:locale==='ru'?'Россия':'Russia'},{value:'KZ',label:locale==='ru'?'Казахстан':'Kazakhstan'},{value:'other',label:c.otherRegion}],selected,renderSteam);
      status(host);heading(host,c.requirements);list(host,c.steamRequired);note(host,c.steamNote);note(host,c.telegramNote);disabled(host,c.noCheckout);
    }
    function renderReferrals(){
      resetBody();const host=sheet.host;note(host,c.referralIntro);status(host,c.programInactive);note(host,c.referralNote);
      const result=node('p','app-services-note');result.setAttribute('role','status');
      const b=action(host,c.copyApp,async()=>{
        b.disabled=true;
        try{if(typeof scope?.navigator?.clipboard?.writeText!=='function')throw new Error('CLIPBOARD_UNAVAILABLE');await scope.navigator.clipboard.writeText(PUBLIC_APP_URL);if(alive())result.textContent=c.copied;}
        catch{if(alive())result.textContent=c.copyUnavailable;}
        finally{if(alive())b.disabled=false;}
      },{className:'app-services-primary',id:'copy-app'});
      host.append(result);const link=node('a','app-services-link',c.appLink);link.href=PUBLIC_APP_URL;link.setAttribute('rel','noopener noreferrer');host.append(link);
    }
    function renderPromo(){
      resetBody();const host=sheet.host;note(host,c.promoIntro);
      const label=node('label','app-services-label',c.promoLabel),input=node('input','app-services-search');input.type='text';input.maxLength=32;input.autocomplete='off';input.spellcheck=false;input.setAttribute('aria-label',c.promoLabel);label.append(input);host.append(label);
      const output=node('p','app-services-note');output.setAttribute('role','status');
      action(host,c.promoCheck,()=>{output.textContent=/^[A-Za-z0-9_-]{3,32}$/.test(input.value)?c.promoValid:c.promoInvalid;},{id:'check-promo'});
      host.append(output);note(host,c.promoPrivacy);status(host,c.programInactive);disabled(host,c.noCheckout);
    }
    function renderOnchain(){resetBody();const host=sheet.host;note(host,c.onchainIntro);action(host,c.receiveTon,()=>walletAction('receive'),{className:'app-services-primary',id:'receive'});action(host,c.sendTon,()=>walletAction('send'),{id:'send'});}
    function renderPlay(){
      resetBody();const host=sheet.host,game=createLocalMemoryGame(gameRandom);let timer=null;
      note(host,c.playIntro);const score=node('p','app-services-game-score'),grid=node('div','app-services-game-grid'),state=node('p','app-services-note');state.setAttribute('role','status');grid.setAttribute('role','group');grid.setAttribute('aria-label','YLDX Play');
      const tiles=[];
      for(let index=0;index<8;index++)tiles.push(action(grid,'',()=>{
        const before=game.snapshot();if(before.busy||before.cards[index].matched||before.cards[index].revealed)return;
        const after=game.flip(index);state.textContent=after.complete?c.playComplete:after.busy?c.playMismatch:after.matchedPairs>before.matchedPairs?c.playMatch:c.playChoose;draw();
        if(after.busy){timer=setTimer(()=>{sheet.timers.delete(timer);timer=null;if(alive()){game.hideMismatch();state.textContent=c.playChoose;draw();}},850);sheet.timers.add(timer);}
      },{className:'app-services-game-tile',id:'game-'+index}));
      function draw(){const snapshot=game.snapshot();score.textContent=`${c.moves}: ${snapshot.moves} · ${c.pairs}: ${snapshot.matchedPairs}/4`;for(const card of snapshot.cards){const tile=tiles[card.index];tile.textContent=card.symbol??'·';tile.disabled=snapshot.busy||card.matched;tile.setAttribute('aria-label',card.symbol?c.visibleCard(card.symbol,card.index):c.hiddenCard(card.index));tile.setAttribute('aria-pressed',String(card.symbol!==null));tile.setAttribute('data-matched',String(card.matched));}}
      host.append(score,grid,state);state.textContent=c.playChoose;
      action(host,c.startOver,()=>{if(timer!==null){cancelTimer(timer);sheet.timers.delete(timer);timer=null;}game.reset();state.textContent=c.playChoose;draw();},{id:'restart-game'});note(host,c.playLocal);draw();
    }
    function render(host){
      if(!alive())return;sheet.host=host;host.className=(host.className?host.className+' ':'')+'app-services-stack';host.setAttribute('data-service-screen',id);
      if(id==='cards')renderCards();else if(['sbp','bank-topup','qr','bank-withdraw'].includes(id))renderFiat();else if(id==='esim')renderESim();else if(id==='stars'||id==='premium')renderTelegram();else if(id==='steam')renderSteam();else if(id==='referrals')renderReferrals();else if(id==='promo')renderPromo();else if(id==='play')renderPlay();else renderOnchain();
    }
    const returned=showSheet({title:entry.title[locale],render,onClose(){sheet.cleanup();if(active===sheet)active=null;}});
    sheet.close=typeof returned==='function'?returned:null;
    return true;
  }
  const setTimer=(fn,ms)=>typeof scope?.setTimeout==='function'?scope.setTimeout(fn,ms):globalThis.setTimeout(fn,ms);
  const cancelTimer=token=>typeof scope?.clearTimeout==='function'?scope.clearTimeout(token):globalThis.clearTimeout(token);
  function render(){
    if(disposed)return;
    for(const off of cleanups.splice(0))off();
    container.replaceChildren();if(!container.className.split(/\s+/).includes('app-services'))container.className=(container.className?container.className+' ':'')+'app-services';
    const c=copy(),locale=lang();container.append(el('h2','app-services-title',c.title),el('p','app-services-note',c.intro));
    const input=el('input','app-services-search');input.type='search';input.maxLength=100;input.placeholder=c.search;input.value=query;input.setAttribute('aria-label',c.search);container.append(input);
    const filters=el('div','app-services-tabs');filters.setAttribute('role','group');filters.setAttribute('aria-label',c.title);
    const filterButtons=[];
    for(const value of ['all','payments','travel','digital','extras'])filterButtons.push([value,button(c[value],()=>{category=value;renderResults();},{id:'filter-'+value})]);
    filters.append(...filterButtons.map(([,b])=>b));container.append(filters);
    const grid=el('div','app-services-grid'),empty=el('p','app-services-note',c.empty);empty.setAttribute('role','status');container.append(grid,empty);
    const tiles=APP_SERVICE_SCREENS.map(entry=>{
      const b=button('',()=>open(entry.id),{className:'app-services-card',id:'open-'+entry.id});b.setAttribute('data-service-id',entry.id);b.setAttribute('aria-label',entry.title[locale]);
      const icon=el('span','app-services-icon',entry.icon);icon.setAttribute('aria-hidden','true');b.append(icon,el('strong','app-services-card-title',entry.title[locale]),el('span','app-services-card-detail',entry.detail[locale]));grid.append(b);return [entry,b];
    });
    function renderResults(){
      const terms=normalized(query).split(/\s+/).filter(Boolean);let visible=0;
      for(const [entry,b] of tiles){const haystack=normalized([entry.id,entry.title.ru,entry.title.en,entry.detail.ru,entry.detail.en].join(' '));const shown=(category==='all'||entry.category===category)&&terms.every(term=>haystack.includes(term));b.hidden=!shown;if(shown)visible++;}
      for(const [value,b] of filterButtons)b.setAttribute('aria-pressed',String(value===category));empty.hidden=visible!==0;
    }
    listen(input,'input',()=>{query=input.value.slice(0,100);renderResults();});renderResults();
  }
  render();
  return Object.freeze({open,refresh:render,dispose(){if(disposed)return;disposed=true;closeActive();for(const off of cleanups.splice(0))off();container.replaceChildren();}});
}
