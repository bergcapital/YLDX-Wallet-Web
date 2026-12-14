// SPDX-License-Identifier: Apache-2.0
// Local service exploration. Missing providers cannot create quotes, payments,
// orders, card accounts, referral entitlements or product-delivery observations.
import {mountAppCardPreorder} from './app-card-preorder-view.mjs';
import {mountAppIcon} from './app-icon-view.mjs';
import {mountAppEsimCatalogue} from './app-esim-catalogue-view.mjs';
import {serviceAvailability} from './service-domain.mjs';
import {mountDefiSchool} from './app-defi-school-view.mjs';
import {mountAppPostRewards} from './app-post-rewards-view.mjs';
import {mountAppCardsPublic} from './app-cards-public-view.mjs';
import {mountAppCustomerStatus} from './app-customer-status-view.mjs';
import {prepareServiceIntent,reviewServiceIntent,cancelServiceIntent,serviceIntentReadiness,createServiceIntentStore,createUnavailableServiceProvider} from './app-service-intents.mjs';

const freeze=value=>{
  if(value&&typeof value==='object'){for(const child of Object.values(value))freeze(child);Object.freeze(value);}
  return value;
};
const LOCALES=freeze(['en','it','es','ru']);
const localeOf=value=>LOCALES.includes(value)?value:'en';
const text=(ru,en,it,es)=>({en,it,es,ru});
export const APP_SERVICE_SCREENS=freeze([
  {id:'cards',category:'payments',icon:'▰',family:'cards',title:text("Карты","Cards","Carte","Tarjetas"),detail:text("Коллекция YLDX","YLDX collection","Collezione YLDX","Colección YLDX")},
  {id:'sbp',category:'payments',icon:'↗',family:'fiat',title:text("СБП","SBP","SBP","SBP"),detail:text("Банковские переводы","Bank transfers","Bonifici bancari","Transferencias bancarias")},
  {id:'bank-topup',category:'payments',icon:'＋',family:'fiat',title:text("Пополнить","Top up","Ricarica","Recargar"),detail:text("Способы пополнения","Top-up methods","Metodi di ricarica","Métodos de recarga")},
  {id:'qr',category:'payments',icon:'▦',family:'fiat',title:text("Оплатить QR","Pay with QR","Paga con QR","Pagar con QR"),detail:text("Платёжные маршруты","Payment routes","Canali di pagamento","Rutas de pago")},
  {id:'bank-withdraw',category:'payments',icon:'↙',family:'fiat',title:text("Вывести в банк","To a bank","Verso una banca","A un banco"),detail:text("На карту или счёт","To a card or account","Su carta o conto","A tarjeta o cuenta")},
  {id:'esim',category:'travel',icon:'◉',family:'esim',title:text("eSIM","eSIM","eSIM","eSIM"),detail:text("Выберите направление","Choose a destination","Scegli una destinazione","Elige un destino")},
  {id:'stars',category:'digital',icon:'✦',family:'digital_goods',title:text("Telegram Stars","Telegram Stars","Telegram Stars","Telegram Stars"),detail:text("Для себя или в подарок","For yourself or as a gift","Per te o da regalare","Para ti o para regalar")},
  {id:'premium',category:'digital',icon:'◇',family:'digital_goods',title:text("Telegram Premium","Telegram Premium","Telegram Premium","Telegram Premium"),detail:text("Выберите срок","Choose a duration","Scegli la durata","Elige la duración")},
  {id:'steam',category:'digital',icon:'⌘',family:'digital_goods',title:text("Steam","Steam","Steam","Steam"),detail:text("Игровой аккаунт","Gaming account","Account di gioco","Cuenta de juegos")},
  {id:'referrals',category:'extras',icon:'◎',family:null,title:text("Приглашения","Invitations","Inviti","Invitaciones"),detail:text("Поделиться приложением","Share the app","Condividi l’app","Compartir la app")},
  {id:'promo',category:'extras',icon:'⌁',family:null,title:text("Промокод","Promo code","Codice promozionale","Código promocional"),detail:text("Правила и проверка","Terms and validation","Regole e verifica","Condiciones y validación")},
  {id:'play',category:'extras',icon:'◈',family:null,title:text("DeFi School","DeFi School","DeFi School","DeFi School"),detail:text("30 уровней о DeFi","30 DeFi learning levels","30 livelli per imparare DeFi","30 niveles para aprender DeFi")},
  {id:'post-rewards',category:'extras',icon:'✧',family:null,title:text('Задания за посты','Post tasks','Attività per i post','Tareas por publicaciones'),detail:text('Кампании и проверка','Campaigns and verification','Campagne e verifica','Campañas y verificación')},
  {id:'onchain',category:'payments',icon:'⇄',family:null,title:text("Криптоперевод","Crypto transfer","Trasferimento crypto","Transferencia cripto"),detail:text("TON testnet","TON testnet","TON testnet","TON testnet")},
  {id:'vpn',category:'extras',icon:'▣',family:null,title:text('VPN','VPN','VPN','VPN'),detail:text('Приватный доступ','Private access','Accesso privato','Acceso privado')},

]);

// An offline navigation list, not a supplier catalogue or coverage assertion.
const COUNTRIES=freeze([
  ["AE","asia","ОАЭ","United Arab Emirates","Emirati Arabi Uniti","Emiratos Árabes Unidos"],["AM","asia","Армения","Armenia","Armenia","Armenia"],
  ["AT","europe","Австрия","Austria","Austria","Austria"],["AZ","asia","Азербайджан","Azerbaijan","Azerbaigian","Azerbaiyán"],
  ["BR","americas","Бразилия","Brazil","Brasile","Brasil"],["CA","americas","Канада","Canada","Canada","Canadá"],
  ["CH","europe","Швейцария","Switzerland","Svizzera","Suiza"],["CN","asia","Китай","China","Cina","China"],
  ["CY","europe","Кипр","Cyprus","Cipro","Chipre"],["DE","europe","Германия","Germany","Germania","Alemania"],
  ["EG","africa","Египет","Egypt","Egitto","Egipto"],["ES","europe","Испания","Spain","Spagna","España"],
  ["FR","europe","Франция","France","Francia","Francia"],["GB","europe","Великобритания","United Kingdom","Regno Unito","Reino Unido"],
  ["GE","asia","Грузия","Georgia","Georgia","Georgia"],["GR","europe","Греция","Greece","Grecia","Grecia"],
  ["ID","asia","Индонезия","Indonesia","Indonesia","Indonesia"],["IL","asia","Израиль","Israel","Israele","Israel"],
  ["IN","asia","Индия","India","India","India"],["IT","europe","Италия","Italy","Italia","Italia"],
  ["JP","asia","Япония","Japan","Giappone","Japón"],["KZ","asia","Казахстан","Kazakhstan","Kazakistan","Kazajistán"],
  ["MX","americas","Мексика","Mexico","Messico","México"],["PT","europe","Португалия","Portugal","Portogallo","Portugal"],
  ["RU","europe","Россия","Russia","Russia","Rusia"],["SG","asia","Сингапур","Singapore","Singapore","Singapur"],
  ["TH","asia","Таиланд","Thailand","Thailandia","Tailandia"],["TR","asia","Турция","Türkiye","Turchia","Turquía","Turkey"],
  ["US","americas","США","United States","Stati Uniti","Estados Unidos"],["VN","asia","Вьетнам","Vietnam","Vietnam","Vietnam"],
]);
// Fixed launch catalogue destinations only; neither residence eligibility nor
// confirmed coverage. Prices and coverage still require an explicit live read.
export const APP_ESIM_CATALOGUE_DESTINATIONS=freeze(['AE','CN','DE','ES','FR','GB','IT','JP','TR','US']);
const catalogueDestinations=new Set(APP_ESIM_CATALOGUE_DESTINATIONS);
const normalized=value=>value.normalize('NFKC').toLocaleLowerCase('en').replace(/ё/g,'е').trim();
export function searchESimCountries({query='',region='all',locale='en'}={}){
  if(typeof query!=='string'||query.length>100)throw new Error('INVALID_COUNTRY_QUERY');
  if(!['all','europe','asia','americas','africa'].includes(region))throw new Error('INVALID_COUNTRY_REGION');
  if(!LOCALES.includes(locale))throw new Error('INVALID_LOCALE');
  const search=normalized(query),terms=search.split(/\s+/).filter(Boolean);
  const exactCode=/^[a-z]{2}$/.test(search)&&COUNTRIES.some(row=>row[0].toLowerCase()===search);
  return freeze(COUNTRIES.filter(row=>(region==='all'||row[1]===region)&&(exactCode?row[0].toLowerCase()===search:terms.every(term=>normalized([row[0],...row.slice(2)].join(' ')).includes(term))))
    .map(row=>({code:row[0],region:row[1],name:row[{ru:2,en:3,it:4,es:5}[locale]],coverage:'UNCONFIRMED'})));
}

export function searchESimCatalogueDestinations(options){
  return freeze(searchESimCountries(options).filter(row=>catalogueDestinations.has(row.code)));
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
  ru:{"vpnIntro":"\u0418\u0437\u0443\u0447\u0438\u0442\u0435 DeFiGuru VPN \u0432\u043d\u0443\u0442\u0440\u0438 Wallet. \u0415\u0433\u043e \u0430\u0432\u0442\u043e\u0440\u0438\u0437\u043e\u0432\u0430\u043d\u043d\u044b\u0439 API \u0437\u0434\u0435\u0441\u044c \u043d\u0435 \u043f\u043e\u0434\u043a\u043b\u044e\u0447\u0451\u043d. \u041f\u0435\u0440\u0435\u0445\u043e\u0434 \u043d\u0430 \u0434\u0440\u0443\u0433\u043e\u0439 \u0441\u0435\u0440\u0432\u0438\u0441, \u043f\u043e\u0434\u043f\u0438\u0441\u043a\u0430 \u0438\u043b\u0438 VPN-\u043f\u043e\u0434\u043a\u043b\u044e\u0447\u0435\u043d\u0438\u0435 \u043d\u0435 \u0441\u043e\u0437\u0434\u0430\u044e\u0442\u0441\u044f.","vpnNote":"\u0414\u0435\u0439\u0441\u0442\u0432\u0443\u044e\u0449\u0438\u0435 \u0442\u0430\u0440\u0438\u0444\u044b, \u043b\u043e\u043a\u0430\u0446\u0438\u0438 \u0438 \u043f\u0440\u043e\u0442\u043e\u043a\u043e\u043b\u044b \u0442\u0440\u0435\u0431\u0443\u044e\u0442 \u043f\u0440\u043e\u0432\u0435\u0440\u0435\u043d\u043d\u043e\u0433\u043e \u043a\u0430\u0442\u0430\u043b\u043e\u0433\u0430. \u041e\u0442\u0441\u0443\u0442\u0441\u0442\u0432\u0438\u0435 API \u0432 Wallet \u043d\u0435 \u043e\u0437\u043d\u0430\u0447\u0430\u0435\u0442 \u043d\u0435\u0434\u043e\u0441\u0442\u0443\u043f\u043d\u043e\u0441\u0442\u044c \u0441\u0443\u0449\u0435\u0441\u0442\u0432\u0443\u044e\u0449\u0435\u0433\u043e VPN-\u0441\u0435\u0440\u0432\u0438\u0441\u0430.","vpnStatus":"\u0412\u0441\u0442\u0440\u043e\u0435\u043d\u043d\u044b\u0439 API VPN \u043d\u0435 \u043d\u0430\u0441\u0442\u0440\u043e\u0435\u043d. \u041b\u043e\u043a\u0430\u043b\u044c\u043d\u0430\u044f \u043f\u0440\u043e\u0432\u0435\u0440\u043a\u0430 \u043d\u0435 \u043e\u0442\u043f\u0440\u0430\u0432\u043b\u044f\u043b\u0430 \u0437\u0430\u043f\u0440\u043e\u0441 \u0441\u0435\u0440\u0432\u0438\u0441\u0443.","cardFinish":"Вариант оформления","cardTerms":"Условия и ограничения",title:'Сервисы',intro:'Платежи, путешествия, цифровые сервисы и полезные инструменты.',all:'Все',payments:'Платежи',travel:'Поездки',digital:'Цифровые',extras:'Ещё',search:'Найти сервис',empty:'Ничего не найдено. Попробуйте другое название.',notConnected:'Поставщик не подключён',notReady:'Покупка пока недоступна',preview:'Обзор возможностей',providerNote:'Здесь можно выбрать сценарий. Для оплаты нужны поставщик, действующие условия и подтверждённая доставка. Сейчас заказы и списания не создаются.',back:'Назад',select:'Выбрать',selected:'Выбрано',local:'Только на этом экране',noCheckout:'Оплата недоступна',requirements:'До оформления',cardsIntro:'Пять вариантов из нашего модуля YLDX Cards. Выбор здесь — только визуальное превью, а не выпущенная карта; актуальная доступность предложений здесь не проверена.',cardVisual:'Превью оформления',cardRequired:['Подключённый эмитент и список доступных стран.','Тариф, комиссии, лимиты и правила возвратов.','Условия проверки клиента и защиты его данных.'],cardNote:'Окончательный дизайн и условия выберите в модуле YLDX Cards. Визуальный выбор здесь не открывает счёт и не подаёт заявку. Номер карты, платёжная сеть и преимущества не присвоены.',cardAction:'Выпуск внутри Mini App недоступен',cardModule:'Предзаказ на DeFiGuru ↗',cardModuleNote:'Оформление на сайте DeFiGuru. Доступность, цена и условия проверяются там; этот Mini App не принимает платёж и не подтверждает выпуск карты.',cardModuleBrief:'Предзаказ оформляется на DeFiGuru. Цена и условия выпуска — на странице сервиса.',cardLocalStatus:'Выпуск внутри Mini App не подключён',quoteRequired:'Точная сумма, валюта, комиссия, получатель и срок предложения будут показаны до подтверждения.',fiatRequired:'Нужны банковский партнёр, доступный маршрут и сверка платежей. Банковские и персональные данные здесь не запрашиваются.',sbpIntro:'Перевод по номеру телефона или банковскому маршруту станет доступен после подключения платёжного партнёра.',topupIntro:'Выберите способ пополнения. Банковские способы ещё не подключены; получение TON testnet открывает существующий кошелёк.',qrIntro:'Здесь появится оплата поддерживаемых QR. Камера и платёжные QR не запрашиваются, пока нет проверенного маршрута и получателя.',withdrawIntro:'Вывод на банковскую карту или счёт требует отдельного платёжного партнёра. Onchain-перевод не является банковским зачислением.',bankCard:'Банковская карта',bankAccount:'Банковский счёт',phone:'По телефону · СБП',receiveTon:'Получить TON testnet',sendTon:'Отправить TON testnet',onchainIntro:'Подключите внешний TON-кошелёк. Подпись выполняется в нём; YLDX не запрашивает вашу сид-фразу. Сейчас доступны только нативные переводы в testnet, без покупки товаров.',countrySearch:'Найти страну',countryList:'Направления каталога',countriesNote:'Доступные направления каталога. Покрытие, доступность и цены проверяются при загрузке тарифов.',countryEmpty:'Страна не найдена. Измените поиск или регион.',europe:'Европа',asia:'Азия',americas:'Америка',africa:'Африка',coverage:'Покрытие не подтверждено',esimRequired:['Совместимое устройство без операторской блокировки.','Подтверждённые покрытие, объём данных, срок и цена.','Проверяемая выдача eSIM, активация и правила возврата.'],esimIntro:'Куда отправимся?',esimAction:'Покупка здесь пока недоступна.',telegramNote:'Цифровые товары внутри Telegram оформляются по правилам Telegram Stars. Крипто- и банковская оплата вместо Stars здесь не включены.',recipient:'Для кого',myself:'Для себя',gift:'В подарок',quantity:'Количество Stars',duration:'Срок Premium',months:value=>`${value} мес.`,selectionDraft:'Черновик выбора',starsIntro:'Выберите количество для будущего предложения. Здесь нет текущей цены и покупки Stars.',premiumIntro:'Выберите срок и вариант подарка. Проверка получателя и действующие условия появятся после подключения поставщика.',recipientNote:'Имя пользователя или другие данные получателя сейчас не нужны. Они будут запрошены только при действующем предложении.',steamIntro:'Выберите регион для изучения сценария. Это не проверка доступности и не пополнение аккаунта.',region:'Регион аккаунта',otherRegion:'Другой регион',steamRequired:['Проверка поддерживаемого региона и валюты аккаунта.','Конечное зачисление, комиссия и допустимый способ оплаты.','Подтверждение доставки, поддержка ошибок и возвратов.'],steamNote:'Логин Steam, пароль и платёжные данные здесь не запрашиваются.',referralIntro:'Поделитесь приложением. Это обычная ссылка YLDX, без реферального кода и обещания награды.',programInactive:'Реферальная программа не запущена',referralNote:'Уровни, начисления и кешбэк появятся только после утверждения правил, оператора и источника наград. Поделиться приложением можно уже сейчас.',copyApp:'Скопировать ссылку',copied:'Ссылка скопирована.',copyUnavailable:'Не удалось скопировать. Откройте ссылку ниже.',appLink:'Открыть YLDX Wallet',promoIntro:'Проверьте формат кода локально. Проверка права на скидку и применение промокода не подключены.',promoLabel:'Промокод',promoCheck:'Проверить формат',promoInvalid:'Используйте от 3 до 32 латинских букв, цифр, дефис или подчёркивание.',promoValid:'Формат кода допустим. Активность, условия и право на бонус не проверены; код не применён.',promoPrivacy:'Не вводите пароли, сид-фразы или коды подтверждения. Код не отправляется и не сохраняется.',playIntro:'Найдите четыре пары символов. Бесплатная игра на память без денег, ставок, призов и начислений.',startOver:'Новая игра',moves:'Ходы',pairs:'Пары',playComplete:'Все пары найдены. Можно начать снова.',playMatch:'Найдена пара.',playMismatch:'Разные символы. Запомните их.',playChoose:'Откройте два символа.',hiddenCard:index=>`Закрытый символ ${index+1}`,visibleCard:(symbol,index)=>`Символ ${index+1}: ${symbol}`,playLocal:'Результат существует только до закрытия этого экрана и не влияет на баланс.'},
  en:{"vpnIntro":"Explore DeFiGuru VPN inside Wallet. Its authenticated API is not connected here. No redirect, subscription or VPN connection is created.","vpnNote":"Current plans, locations and protocols require the verified service catalogue. An unconnected Wallet API does not mean the existing VPN service is unavailable.","vpnStatus":"The integrated VPN API is not configured. This local check sent no service request.","cardFinish":"Card finish","cardTerms":"Terms & limitations",title:'Services',intro:'Payments, travel, digital services and useful tools.',all:'All',payments:'Payments',travel:'Travel',digital:'Digital',extras:'More',search:'Find a service',empty:'Nothing found. Try a different name.',notConnected:'Provider not connected',notReady:'Purchases unavailable',preview:'Explore',providerNote:'Choose a scenario here. Payments require a provider, live terms and verified delivery. No orders or charges are created now.',back:'Back',select:'Select',selected:'Selected',local:'On this screen only',noCheckout:'Checkout unavailable',requirements:'Before applying',cardsIntro:'Five finishes from our existing YLDX Cards module. Selection here is a visual preview, not an issued card; current offer availability has not been verified here.',cardVisual:'Design preview',cardRequired:['A connected issuer and supported-country list.','Pricing, fees, limits and refund terms.','Customer-verification and data-protection terms.'],cardNote:'Choose the final design and terms in the YLDX Cards module. Choosing a preview here does not open an account or submit an application. No card number, payment network or benefits have been assigned.',cardAction:'Issuance in this Mini App unavailable',cardModule:'Preorder on DeFiGuru ↗',cardModuleNote:'Card ordering takes place on the DeFiGuru website. Availability, price and terms must be checked there; this Mini App does not accept payment or confirm card issuance.',cardModuleBrief:'Preorders are placed on DeFiGuru. Pricing and issuance terms are on the service page.',cardLocalStatus:'Issuance in this Mini App not connected',quoteRequired:'The exact amount, currency, fee, recipient and quote expiry must be shown before confirmation.',fiatRequired:'A banking partner, available route and payment reconciliation are required. No banking or personal details are requested here.',sbpIntro:'Phone-number or bank-route transfers need a connected payment partner.',topupIntro:'Choose a top-up method. Bank methods are not connected; receiving TON testnet opens the existing wallet.',qrIntro:'Supported QR payments will be shown here. No camera access or payment QR is requested without a verified route and recipient.',withdrawIntro:'Payouts to a bank card or account need a separate payment partner. An onchain transfer is not a bank credit.',bankCard:'Bank card',bankAccount:'Bank account',phone:'Phone number · SBP',receiveTon:'Receive TON testnet',sendTon:'Send TON testnet',onchainIntro:'Connect an external TON wallet. It signs transactions; YLDX does not request your recovery phrase. Only native testnet transfers are available, without purchasing goods.',countrySearch:'Find a country',countryList:'Catalogue destinations',countriesNote:'Available catalogue destinations. Load plans to check coverage, availability and prices.',countryEmpty:'Country not found. Change your search or region.',europe:'Europe',asia:'Asia',americas:'Americas',africa:'Africa',coverage:'Coverage unconfirmed',esimRequired:['A compatible device without a carrier lock.','Confirmed coverage, data allowance, validity and price.','Traceable eSIM delivery, activation and refund terms.'],esimIntro:'Where are you going?',esimAction:'Purchases are not available here yet.',telegramNote:'Digital goods inside Telegram follow Telegram Stars rules. Crypto and bank-payment substitutes for Stars are not enabled here.',recipient:'For whom',myself:'For myself',gift:'As a gift',quantity:'Stars quantity',duration:'Premium duration',months:value=>`${value} months`,selectionDraft:'Selection draft',starsIntro:'Choose a quantity for a future offer. No live price or Stars purchase is available here.',premiumIntro:'Choose a duration and gift option. Recipient verification and live terms require a connected supplier.',recipientNote:'No username or other recipient details are needed now. They will only be requested for a live offer.',steamIntro:'Choose an account region to explore the scenario. This does not verify availability or credit an account.',region:'Account region',otherRegion:'Other region',steamRequired:['Supported account region and currency checked.','Final credit amount, fee and permitted payment method.','Verified delivery, error support and refunds.'],steamNote:'No Steam login, password or payment details are requested here.',referralIntro:'Share the app. This is an ordinary YLDX link, without a referral code or reward promise.',programInactive:'Referral programme not live',referralNote:'Levels, accruals and cashback require approved terms, an operator and reward funding. You can already share the app.',copyApp:'Copy app link',copied:'Link copied.',copyUnavailable:'Could not copy. Open the link below.',appLink:'Open YLDX Wallet',promoIntro:'Check a code’s format locally. Discount eligibility and code application are not connected.',promoLabel:'Promo code',promoCheck:'Check format',promoInvalid:'Use 3 to 32 Latin letters, digits, a hyphen or an underscore.',promoValid:'The code format is valid. Activity, terms and bonus eligibility are unverified; the code has not been applied.',promoPrivacy:'Do not enter passwords, recovery phrases or verification codes. The code is not sent or saved.',playIntro:'Find four pairs of symbols. A free memory game without money, stakes, prizes or accruals.',startOver:'New game',moves:'Moves',pairs:'Pairs',playComplete:'All pairs found. You can play again.',playMatch:'A pair found.',playMismatch:'Different symbols. Remember them.',playChoose:'Reveal two symbols.',hiddenCard:index=>`Hidden symbol ${index+1}`,visibleCard:(symbol,index)=>`Symbol ${index+1}: ${symbol}`,playLocal:'The result only lasts until this screen is closed and does not affect the balance.'},
  it:{"vpnIntro":"Esplora DeFiGuru VPN dentro Wallet. La sua API autenticata non \u00e8 collegata qui. Non vengono creati reindirizzamenti, abbonamenti o connessioni VPN.","vpnNote":"Piani, posizioni e protocolli aggiornati richiedono il catalogo verificato. L\u2019API non collegata a Wallet non determina la disponibilit\u00e0 del servizio VPN esistente.","vpnStatus":"L\u2019API VPN integrata non \u00e8 configurata. Questa verifica locale non ha inviato richieste al servizio.",
  "title": "Servizi",
  "intro": "Pagamenti, viaggi, servizi digitali e strumenti utili.",
  "all": "Tutti",
  "payments": "Pagamenti",
  "travel": "Viaggi",
  "digital": "Digitali",
  "extras": "Altro",
  "search": "Cerca un servizio",
  "empty": "Nessun risultato. Prova un altro nome.",
  "notConnected": "Fornitore non collegato",
  "notReady": "Acquisti non disponibili",
  "preview": "Esplora",
  "providerNote": "Scegli uno scenario. Per pagare servono un fornitore, condizioni aggiornate e una consegna verificata. Non vengono creati ordini o addebiti.",
  "back": "Indietro",
  "select": "Seleziona",
  "selected": "Selezionato",
  "local": "Solo in questa schermata",
  "noCheckout": "Pagamento non disponibile",
  "requirements": "Prima di procedere",
  "cardsIntro": "Cinque finiture del nostro modulo YLDX Cards esistente. La scelta qui è solo un’anteprima visiva, non una carta emessa; la disponibilità attuale delle offerte non è stata verificata qui.",
  "cardVisual": "Anteprima del design",
  "cardRequired": [
    "Un emittente collegato e l’elenco dei paesi supportati.",
    "Prezzi, commissioni, limiti e condizioni di rimborso.",
    "Condizioni di verifica del cliente e protezione dei dati."
  ],
  "cardNote": "Scegli il design finale e le condizioni nel modulo YLDX Cards. L’anteprima qui non apre un conto e non invia una richiesta. Non sono stati assegnati numero di carta, circuito o vantaggi.",
  "cardAction": "Emissione nella Mini App non disponibile",
  "cardModule": "Preordina su DeFiGuru ↗",
  "cardModuleNote": "L’ordine si effettua sul sito DeFiGuru. Disponibilità, prezzo e condizioni vanno verificati lì; questa Mini App non accetta pagamenti né conferma l’emissione della carta.",
  "cardModuleBrief": "I preordini si effettuano su DeFiGuru. Prezzi e condizioni di emissione sono nella pagina del servizio.",
  "cardLocalStatus": "Emissione nella Mini App non collegata",
  "cardFinish": "Finitura della carta",
  "cardTerms": "Condizioni e limitazioni",
  "quoteRequired": "Importo esatto, valuta, commissione, destinatario e scadenza dell’offerta devono essere mostrati prima della conferma.",
  "fiatRequired": "Servono un partner bancario, un canale disponibile e la riconciliazione dei pagamenti. Qui non vengono richiesti dati bancari o personali.",
  "sbpIntro": "I trasferimenti tramite numero di telefono o canale bancario richiedono un partner di pagamento collegato.",
  "topupIntro": "Scegli un metodo di ricarica. I metodi bancari non sono collegati; la ricezione di TON testnet apre il wallet esistente.",
  "qrIntro": "Qui saranno disponibili i pagamenti QR supportati. Non vengono richiesti fotocamera o QR di pagamento senza un canale e un destinatario verificati.",
  "withdrawIntro": "I prelievi verso una carta o un conto bancario richiedono un partner dedicato. Un trasferimento onchain non è un accredito bancario.",
  "bankCard": "Carta bancaria",
  "bankAccount": "Conto bancario",
  "phone": "Numero di telefono · SBP",
  "receiveTon": "Ricevi TON testnet",
  "sendTon": "Invia TON testnet",
  "onchainIntro": "Collega un wallet TON esterno. Le transazioni vengono firmate lì; YLDX non richiede la frase di recupero. Sono disponibili solo trasferimenti nativi su testnet, senza acquisto di beni.",
  "countrySearch": "Cerca un paese",
  "countryList": "Destinazioni del catalogo",
  "countriesNote": "Destinazioni disponibili nel catalogo. Carica i piani per verificare copertura, disponibilità e prezzi.",
  "countryEmpty": "Paese non trovato. Modifica la ricerca o la regione.",
  "europe": "Europa",
  "asia": "Asia",
  "americas": "Americhe",
  "africa": "Africa",
  "coverage": "Copertura non confermata",
  "esimRequired": [
    "Un dispositivo compatibile senza blocco operatore.",
    "Copertura, dati, validità e prezzo confermati.",
    "Consegna eSIM tracciabile, attivazione e condizioni di rimborso."
  ],
  "esimIntro": "Dove vuoi andare?",
  "esimAction": "Gli acquisti qui non sono ancora disponibili.",
  "telegramNote": "I beni digitali su Telegram seguono le regole di Telegram Stars. Qui non sono abilitati pagamenti crypto o bancari in sostituzione di Stars.",
  "recipient": "Per chi",
  "myself": "Per me",
  "gift": "Da regalare",
  "quantity": "Quantità di Stars",
  "duration": "Durata di Premium",
  "months": value=>`${value} mesi`,
  "selectionDraft": "Bozza della scelta",
  "starsIntro": "Scegli una quantità per un’offerta futura. Qui non sono disponibili prezzi aggiornati né acquisti di Stars.",
  "premiumIntro": "Scegli la durata e l’opzione regalo. La verifica del destinatario e le condizioni aggiornate richiedono un fornitore collegato.",
  "recipientNote": "Ora non servono nome utente o altri dati del destinatario. Saranno richiesti solo per un’offerta attiva.",
  "steamIntro": "Scegli la regione dell’account per esplorare lo scenario. Questo non verifica la disponibilità e non ricarica l’account.",
  "region": "Regione dell’account",
  "otherRegion": "Altra regione",
  "steamRequired": [
    "Verifica della regione e della valuta dell’account supportate.",
    "Importo accreditato finale, commissione e metodo di pagamento consentito.",
    "Consegna verificata, assistenza in caso di errori e rimborsi."
  ],
  "steamNote": "Qui non vengono richiesti login Steam, password o dati di pagamento.",
  "referralIntro": "Condividi l’app. È un normale link YLDX, senza codice referral o promessa di ricompensa.",
  "programInactive": "Programma referral non attivo",
  "referralNote": "Livelli, accrediti e cashback richiedono condizioni approvate, un operatore e fondi per le ricompense. Puoi già condividere l’app.",
  "copyApp": "Copia il link dell’app",
  "copied": "Link copiato.",
  "copyUnavailable": "Impossibile copiare. Apri il link qui sotto.",
  "appLink": "Apri YLDX Wallet",
  "promoIntro": "Controlla localmente il formato del codice. La verifica dello sconto e l’applicazione del codice non sono collegate.",
  "promoLabel": "Codice promozionale",
  "promoCheck": "Controlla il formato",
  "promoInvalid": "Usa da 3 a 32 lettere latine, cifre, trattini o trattini bassi.",
  "promoValid": "Il formato del codice è valido. Attività, condizioni e diritto al bonus non sono verificati; il codice non è stato applicato.",
  "promoPrivacy": "Non inserire password, frasi di recupero o codici di verifica. Il codice non viene inviato né salvato.",
  "playIntro": "Trova quattro coppie di simboli. Gioco di memoria gratuito senza denaro, puntate, premi o accrediti.",
  "startOver": "Nuova partita",
  "moves": "Mosse",
  "pairs": "Coppie",
  "playComplete": "Hai trovato tutte le coppie. Puoi ricominciare.",
  "playMatch": "Coppia trovata.",
  "playMismatch": "Simboli diversi. Ricordali.",
  "playChoose": "Scopri due simboli.",
  "hiddenCard": index=>`Simbolo nascosto ${index+1}`,
  "visibleCard": (symbol,index)=>`Simbolo ${index+1}: ${symbol}`,
  "playLocal": "Il risultato dura solo fino alla chiusura di questa schermata e non influisce sul saldo."
},
  es:{"vpnIntro":"Explora DeFiGuru VPN dentro de Wallet. Su API autenticada no est\u00e1 conectada aqu\u00ed. No se crean redirecciones, suscripciones ni conexiones VPN.","vpnNote":"Los planes, ubicaciones y protocolos vigentes requieren el cat\u00e1logo verificado. La API no conectada a Wallet no determina la disponibilidad del servicio VPN existente.","vpnStatus":"La API VPN integrada no est\u00e1 configurada. Esta comprobaci\u00f3n local no envi\u00f3 solicitudes al servicio.",
  "title": "Servicios",
  "intro": "Pagos, viajes, servicios digitales y herramientas útiles.",
  "all": "Todos",
  "payments": "Pagos",
  "travel": "Viajes",
  "digital": "Digitales",
  "extras": "Más",
  "search": "Buscar un servicio",
  "empty": "Sin resultados. Prueba otro nombre.",
  "notConnected": "Proveedor no conectado",
  "notReady": "Compras no disponibles",
  "preview": "Explorar",
  "providerNote": "Elige un escenario. Para pagar se necesitan un proveedor, condiciones vigentes y entrega verificada. No se crean pedidos ni cargos.",
  "back": "Atrás",
  "select": "Seleccionar",
  "selected": "Seleccionado",
  "local": "Solo en esta pantalla",
  "noCheckout": "Pago no disponible",
  "requirements": "Antes de continuar",
  "cardsIntro": "Cinco acabados de nuestro módulo YLDX Cards existente. La selección aquí es solo una vista previa, no una tarjeta emitida; la disponibilidad actual de las ofertas no se ha verificado aquí.",
  "cardVisual": "Vista previa del diseño",
  "cardRequired": [
    "Un emisor conectado y una lista de países admitidos.",
    "Precios, comisiones, límites y condiciones de reembolso.",
    "Condiciones de verificación del cliente y protección de datos."
  ],
  "cardNote": "Elige el diseño final y las condiciones en el módulo YLDX Cards. Elegir aquí no abre una cuenta ni envía una solicitud. No se han asignado número de tarjeta, red de pago ni ventajas.",
  "cardAction": "Emisión en esta Mini App no disponible",
  "cardModule": "Reservar en DeFiGuru ↗",
  "cardModuleNote": "El pedido se realiza en el sitio web de DeFiGuru. La disponibilidad, el precio y las condiciones deben comprobarse allí; esta Mini App no acepta pagos ni confirma la emisión de tarjetas.",
  "cardModuleBrief": "Las reservas se realizan en DeFiGuru. Los precios y las condiciones de emisión están en la página del servicio.",
  "cardLocalStatus": "Emisión en esta Mini App no conectada",
  "cardFinish": "Acabado de la tarjeta",
  "cardTerms": "Condiciones y limitaciones",
  "quoteRequired": "El importe exacto, la moneda, la comisión, el destinatario y la caducidad de la oferta deben mostrarse antes de confirmar.",
  "fiatRequired": "Se necesitan un socio bancario, una ruta disponible y conciliación de pagos. Aquí no se solicitan datos bancarios ni personales.",
  "sbpIntro": "Las transferencias por teléfono o ruta bancaria requieren un socio de pagos conectado.",
  "topupIntro": "Elige un método de recarga. Los métodos bancarios no están conectados; recibir TON testnet abre el monedero existente.",
  "qrIntro": "Aquí aparecerán los pagos QR admitidos. No se solicita acceso a la cámara ni un QR de pago sin una ruta y un destinatario verificados.",
  "withdrawIntro": "Los retiros a una tarjeta o cuenta bancaria requieren un socio de pagos específico. Una transferencia onchain no es un abono bancario.",
  "bankCard": "Tarjeta bancaria",
  "bankAccount": "Cuenta bancaria",
  "phone": "Número de teléfono · SBP",
  "receiveTon": "Recibir TON testnet",
  "sendTon": "Enviar TON testnet",
  "onchainIntro": "Conecta un monedero TON externo. Las transacciones se firman allí; YLDX no solicita tu frase de recuperación. Solo se ofrecen transferencias nativas de testnet, sin compras de productos.",
  "countrySearch": "Buscar un país",
  "countryList": "Destinos del catálogo",
  "countriesNote": "Destinos disponibles en el catálogo. Carga los planes para comprobar cobertura, disponibilidad y precios.",
  "countryEmpty": "País no encontrado. Cambia la búsqueda o la región.",
  "europe": "Europa",
  "asia": "Asia",
  "americas": "Américas",
  "africa": "África",
  "coverage": "Cobertura sin confirmar",
  "esimRequired": [
    "Un dispositivo compatible sin bloqueo de operador.",
    "Cobertura, datos, vigencia y precio confirmados.",
    "Entrega de eSIM trazable, activación y condiciones de reembolso."
  ],
  "esimIntro": "¿Adónde vas?",
  "esimAction": "Las compras aquí aún no están disponibles.",
  "telegramNote": "Los productos digitales dentro de Telegram siguen las reglas de Telegram Stars. Aquí no se habilitan pagos cripto ni bancarios en sustitución de Stars.",
  "recipient": "Para quién",
  "myself": "Para mí",
  "gift": "Para regalar",
  "quantity": "Cantidad de Stars",
  "duration": "Duración de Premium",
  "months": value=>`${value} meses`,
  "selectionDraft": "Borrador de selección",
  "starsIntro": "Elige una cantidad para una oferta futura. Aquí no hay precios vigentes ni compra de Stars.",
  "premiumIntro": "Elige la duración y la opción de regalo. La verificación del destinatario y las condiciones vigentes requieren un proveedor conectado.",
  "recipientNote": "Ahora no se necesitan el nombre de usuario ni otros datos del destinatario. Solo se solicitarán para una oferta vigente.",
  "steamIntro": "Elige la región de la cuenta para explorar el escenario. Esto no verifica la disponibilidad ni recarga la cuenta.",
  "region": "Región de la cuenta",
  "otherRegion": "Otra región",
  "steamRequired": [
    "Comprobación de la región y moneda admitidas de la cuenta.",
    "Importe final del abono, comisión y método de pago permitido.",
    "Entrega verificada, asistencia para errores y reembolsos."
  ],
  "steamNote": "Aquí no se solicitan el usuario de Steam, la contraseña ni datos de pago.",
  "referralIntro": "Comparte la app. Es un enlace normal de YLDX, sin código de referido ni promesa de recompensa.",
  "programInactive": "Programa de referidos no activo",
  "referralNote": "Los niveles, abonos y cashback requieren condiciones aprobadas, un operador y fondos para recompensas. Ya puedes compartir la app.",
  "copyApp": "Copiar enlace de la app",
  "copied": "Enlace copiado.",
  "copyUnavailable": "No se pudo copiar. Abre el enlace de abajo.",
  "appLink": "Abrir YLDX Wallet",
  "promoIntro": "Comprueba el formato del código localmente. La validación del descuento y la aplicación del código no están conectadas.",
  "promoLabel": "Código promocional",
  "promoCheck": "Comprobar formato",
  "promoInvalid": "Usa de 3 a 32 letras latinas, cifras, guiones o guiones bajos.",
  "promoValid": "El formato del código es válido. No se han verificado su actividad, condiciones ni derecho a bonificación; el código no se ha aplicado.",
  "promoPrivacy": "No introduzcas contraseñas, frases de recuperación ni códigos de verificación. El código no se envía ni se guarda.",
  "playIntro": "Encuentra cuatro parejas de símbolos. Juego de memoria gratuito sin dinero, apuestas, premios ni abonos.",
  "startOver": "Nueva partida",
  "moves": "Movimientos",
  "pairs": "Parejas",
  "playComplete": "Has encontrado todas las parejas. Puedes volver a jugar.",
  "playMatch": "Pareja encontrada.",
  "playMismatch": "Símbolos diferentes. Recuérdalos.",
  "playChoose": "Descubre dos símbolos.",
  "hiddenCard": index=>`Símbolo oculto ${index+1}`,
  "visibleCard": (symbol,index)=>`Símbolo ${index+1}: ${symbol}`,
  "playLocal": "El resultado solo dura hasta cerrar esta pantalla y no afecta al saldo."
},

});

const SERVICE_ALIASES=freeze({fiat:'sbp','telegram-goods':'stars'});
const PUBLIC_APP_URL='https://wallet.yldx.ai/miniapp.html';
// Preserved from the existing Flutter card-preorder module; the fixed link is
// source continuity, not evidence of live issuer/provider or checkout acceptance.
const YLDX_CARDS_MODULE_URL='https://defiguru.ai/services/wallet?brand=yldx#wallet-card-design';
const YLDX_CARD_FINISHES=freeze(['Obsidian','Aurora','Ice','Gold','Lilac']);
const WORKFLOW_COPY=freeze({
  ru:{edit:"Изменить выбор",drafts:'Мои черновики',prepare:'Подготовить',prepared:'Выбор подготовлен',review:'Проверить выбор',reviewed:'Проверьте черновик',save:'Сохранить на устройстве',saved:'Черновик сохранён',local:'Только локальный черновик. Не заказ, не платёж и не заявка поставщику.',empty:'Сохранённых черновиков пока нет.',back:'Вернуться к выбору',cancel:'Отменить подготовку',cancelled:'Подготовка отменена',open:'Открыть',remove:'Удалить черновик',confirmRemove:'Подтвердить удаление',clear:'Удалить все черновики',confirmClear:'Удалить только черновики сервисов',removed:'Черновик удалён',failure:'Не удалось прочитать или сохранить черновики. Данные не считаются сохранёнными.',retry:'Попробовать снова',api:'Проверить доступность',apiBusy:'Проверяем доступность…',apiMissing:'Поставщик ещё не подключён. Цена, заказ и оплата недоступны.',apiUnverified:'Доступность не подтверждена. Заказ и оплата недоступны.',apiFailure:'Не удалось проверить доступность. Можно повторить вручную.',finish:'Оформление',method:'Способ',country:'Направление',quantity:'Количество',recipient:'Для кого',months:'Месяцев',region:'Регион',validShape:'Формат проверен; код не применён',invalidShape:'Формат не проверен',self:'Для себя',gift:'В подарок','bank-card':'Банковская карта','bank-account':'Банковский счёт',sbp:'СБП',qr:'QR',other:'Другой регион',notSaved:'Без сохранения',corrupt:'Если локальные данные повреждены, можно удалить только черновики сервисов. Журналы переводов останутся.'},
  en:{edit:"Edit selection",drafts:'My drafts',prepare:'Prepare',prepared:'Selection prepared',review:'Review selection',reviewed:'Review your draft',save:'Save on this device',saved:'Draft saved',local:'A local draft only. Not an order, payment or provider application.',empty:'No saved drafts yet.',back:'Back to selection',cancel:'Cancel preparation',cancelled:'Preparation cancelled',open:'Open',remove:'Remove draft',confirmRemove:'Confirm removal',clear:'Remove all drafts',confirmClear:'Remove service drafts only',removed:'Draft removed',failure:'Drafts could not be read or saved. The data is not considered saved.',retry:'Try again',api:'Check availability',apiBusy:'Checking availability…',apiMissing:'Provider not connected. No price, order or payment is available.',apiUnverified:'Availability is unverified. Orders and payments are unavailable.',apiFailure:'Could not check availability. You can retry manually.',finish:'Finish',method:'Method',country:'Destination',quantity:'Quantity',recipient:'For whom',months:'Months',region:'Region',validShape:'Format checked; code not applied',invalidShape:'Format not checked',self:'For myself',gift:'As a gift','bank-card':'Bank card','bank-account':'Bank account',sbp:'SBP',qr:'QR',other:'Other region',notSaved:'Not saved',corrupt:'If local data is damaged, remove service drafts only. Transfer journals are preserved.'},
  it:{
  "drafts": "Le mie bozze",
  "prepare": "Prepara",
  "prepared": "Scelta preparata",
  "review": "Controlla la scelta",
  "reviewed": "Controlla la bozza",
  "save": "Salva su questo dispositivo",
  "saved": "Bozza salvata",
  "local": "Solo una bozza locale. Non è un ordine, un pagamento o una richiesta al fornitore.",
  "empty": "Nessuna bozza salvata.",
  "back": "Torna alla scelta",
  "cancel": "Annulla preparazione",
  "cancelled": "Preparazione annullata",
  "open": "Apri",
  "remove": "Elimina bozza",
  "confirmRemove": "Conferma eliminazione",
  "clear": "Elimina tutte le bozze",
  "confirmClear": "Elimina solo le bozze dei servizi",
  "removed": "Bozza eliminata",
  "failure": "Impossibile leggere o salvare le bozze. I dati non risultano salvati.",
  "retry": "Riprova",
  "api": "Verifica disponibilità",
  "apiBusy": "Verifica della disponibilità…",
  "apiMissing": "Fornitore non collegato. Prezzo, ordine e pagamento non disponibili.",
  "apiUnverified": "Disponibilità non verificata. Ordini e pagamenti non disponibili.",
  "apiFailure": "Impossibile verificare la disponibilità. Puoi riprovare manualmente.",
  "finish": "Finitura",
  "method": "Metodo",
  "country": "Destinazione",
  "quantity": "Quantità",
  "recipient": "Per chi",
  "months": "Mesi",
  "region": "Regione",
  "validShape": "Formato verificato; codice non applicato",
  "invalidShape": "Formato non verificato",
  "self": "Per me",
  "gift": "Da regalare",
  "bank-card": "Carta bancaria",
  "bank-account": "Conto bancario",
  "sbp": "SBP",
  "qr": "QR",
  "other": "Altra regione",
  "notSaved": "Non salvato",
  "corrupt": "Se i dati locali sono danneggiati, elimina solo le bozze dei servizi. I registri dei trasferimenti vengono conservati.",
  "edit": "Modifica la scelta"
},
  es:{
  "drafts": "Mis borradores",
  "prepare": "Preparar",
  "prepared": "Selección preparada",
  "review": "Revisar selección",
  "reviewed": "Revisa tu borrador",
  "save": "Guardar en este dispositivo",
  "saved": "Borrador guardado",
  "local": "Solo un borrador local. No es un pedido, pago ni solicitud al proveedor.",
  "empty": "Aún no hay borradores guardados.",
  "back": "Volver a la selección",
  "cancel": "Cancelar preparación",
  "cancelled": "Preparación cancelada",
  "open": "Abrir",
  "remove": "Eliminar borrador",
  "confirmRemove": "Confirmar eliminación",
  "clear": "Eliminar todos los borradores",
  "confirmClear": "Eliminar solo los borradores de servicios",
  "removed": "Borrador eliminado",
  "failure": "No se pudieron leer ni guardar los borradores. Los datos no se consideran guardados.",
  "retry": "Reintentar",
  "api": "Comprobar disponibilidad",
  "apiBusy": "Comprobando disponibilidad…",
  "apiMissing": "Proveedor no conectado. Precio, pedido y pago no disponibles.",
  "apiUnverified": "Disponibilidad sin verificar. Pedidos y pagos no disponibles.",
  "apiFailure": "No se pudo comprobar la disponibilidad. Puedes reintentarlo manualmente.",
  "finish": "Acabado",
  "method": "Método",
  "country": "Destino",
  "quantity": "Cantidad",
  "recipient": "Para quién",
  "months": "Meses",
  "region": "Región",
  "validShape": "Formato comprobado; código no aplicado",
  "invalidShape": "Formato sin comprobar",
  "self": "Para mí",
  "gift": "Para regalar",
  "bank-card": "Tarjeta bancaria",
  "bank-account": "Cuenta bancaria",
  "sbp": "SBP",
  "qr": "QR",
  "other": "Otra región",
  "notSaved": "Sin guardar",
  "corrupt": "Si los datos locales están dañados, elimina solo los borradores de servicios. Los registros de transferencias se conservan.",
  "edit": "Editar selección"
},

});

/** The shell owns dialog focus/navigation. This view owns its local DOM/timers. */
export function mountAppServices({document:doc,window:scope,container,getLocale=()=> 'en',showSheet,onWalletAction=()=>{},onOpenProduct,gameRandom=Math.random,intentStore,quoteProvider=createUnavailableServiceProvider()}={}){
  if(!doc?.createElement||!container?.replaceChildren||typeof showSheet!=='function')return Object.freeze({dispose(){},open(){return false;}});
  let disposed=false,category='all',query='',active=null;
  const cleanups=[];
  const lang=()=>localeOf(getLocale());
  const copy=()=>COPY[lang()];
  const workflowCopy=()=>WORKFLOW_COPY[lang()];
  let localIntentStore=intentStore;
  const store=()=>localIntentStore??(localIntentStore=createServiceIntentStore(scope?.localStorage));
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
    const entry=APP_SERVICE_SCREENS.find(item=>item.id===id)??(id==='drafts'?{id,title:text(WORKFLOW_COPY.ru.drafts,WORKFLOW_COPY.en.drafts,WORKFLOW_COPY.it.drafts,WORKFLOW_COPY.es.drafts),family:null}:null);if(!entry)return false;
    closeActive();
    if(id==='vpn'&&typeof onOpenProduct==='function'){onOpenProduct('vpn');return true;}
    const sheet={closed:false,events:[],timers:new Set(),close:null,host:null,cleanup(){
      if(this.closed)return;this.closed=true;
      for(const token of this.timers)cancelTimer(token);this.timers.clear();
      for(const off of this.events.splice(0))off();
    }};
    active=sheet;
    const c=copy(),locale=lang(),w=workflowCopy();let bodyEpoch=0,editingDraft=null;
    const alive=()=>!disposed&&!sheet.closed&&active===sheet;
    const node=(tag,className,value)=>el(tag,className,value);
    const note=(host,value)=>host.append(node('p','app-services-note',value));
    const heading=(host,value)=>host.append(node('h3','app-services-section-title',value));
    const action=(host,label,fn,options={})=>{const b=button(label,()=>{if(alive())fn?.();},{...options,list:sheet.events});host.append(b);return b;};
    const list=(host,values)=>{const ul=node('ul','app-services-checklist');for(const value of values)ul.append(node('li','',value));host.append(ul);};
    function status(host,label=c.notConnected){const value=node('p','app-services-status',label);value.setAttribute('data-service-state',entry.family?serviceAvailability(null,{family:entry.family}).reason:'RULES_NOT_CONFIGURED');host.append(value);}
    function chooser(host,label,options,selected,onSelect,prefix='choice-'){
      heading(host,label);const group=node('div','app-services-tabs');group.setAttribute('role','group');group.setAttribute('aria-label',label);
      for(const option of options){const b=action(group,option.label,()=>onSelect(option.value),{id:prefix+option.value});b.setAttribute('aria-pressed',String(option.value===selected));}
      host.append(group);
    }
    function walletAction(actionName){closeActive();if(!disposed)onWalletAction(actionName);}
    function resetBody(){sheet.back=null;bodyEpoch++;for(const off of sheet.events.splice(0))off();sheet.host.replaceChildren();sheet.host.removeAttribute?.('data-workflow-stage');sheet.host.closest?.('dialog')?.scrollTo?.({top:0,behavior:'instant'});}
    function focusHeading(host,label){const h=node('h3','app-services-section-title',label);h.tabIndex=-1;host.append(h);h.focus?.({preventScroll:true});}
    function selectionSummary(host,value){
      const title=APP_SERVICE_SCREENS.find(item=>item.id===value.serviceId)?.title[locale]??w.drafts;heading(host,title);
      const summary=node('dl','app-service-workflow-summary');
      for(const [key,preference]of Object.entries(value.preferences)){let shown=String(preference);if(key==='validShape')shown=preference?w.validShape:w.invalidShape;else if(key==='country'||(key==='region'&&shown!=='other'))shown=searchESimCountries({query:shown,locale})[0]?.name??shown;else if(key==='months')shown=c.months(preference);else if(w[shown])shown=w[shown];else if(key==='finish')shown=YLDX_CARD_FINISHES.find(name=>name.toLowerCase()===shown)??shown;summary.append(node('dt','',w[key]??key),node('dd','',shown));}
      host.append(summary);note(host,w.local);
    }
    function detailHero(host,serviceId,description,title){
      const hero=node('div','app-services-detail-hero'),copy=node('div','app-services-detail-copy'),art=node('span','app-services-detail-art');
      if(title)copy.append(node('h3','app-services-detail-title',title));if(description)copy.append(node('p','app-services-detail-intro',description));
      const item=APP_SERVICE_SCREENS.find(entry=>entry.id===serviceId);sheet.events.push(mountAppIcon({document:doc,container:art,id:serviceId,fallback:item?.icon??'◇'}));
      hero.append(copy,art);host.append(hero);
    }
    function prepare(host,input,back){action(host,w.prepare,()=>renderPreparation(typeof input==='function'?input():input,back),{className:'app-services-primary',id:'prepare-draft'});}
    function storageFailure(host,retry){resetBody();const message=node('p','app-services-note',w.failure);message.setAttribute('role','status');host.append(message);action(host,w.retry,retry,{id:'retry-drafts'});action(host,w.drafts,renderDrafts,{id:'show-drafts'});note(host,w.corrupt);action(host,w.clear,()=>renderClear(retry),{id:'clear-drafts'});}
    function renderClear(back){resetBody();sheet.back=back;const host=sheet.host;focusHeading(host,w.confirmClear);note(host,w.local);action(host,w.confirmClear,()=>{try{store().clear();renderDrafts();}catch{storageFailure(host,()=>renderClear(back));}},{id:'confirm-clear-drafts'});action(host,w.back,back,{id:'back-draft'});}
    function renderDrafts(){
      resetBody();editingDraft=null;const host=sheet.host;host.setAttribute('data-workflow-stage','list');focusHeading(host,w.drafts);note(host,w.local);
      let records;try{records=store().list();}catch{storageFailure(host,renderDrafts);return;}
      if(!records.length)note(host,w.empty);
      for(const record of records){const row=node('article','app-service-workflow-row');selectionSummary(row,record);action(row,w.open,()=>{try{const current=store().get(record.id);if(!current)throw Error('MISSING_DRAFT');renderPreparation(current,renderDrafts,'review',current);}catch{resetBody();storageFailure(sheet.host,renderDrafts);}},{id:'open-draft-'+record.id});host.append(row);}
      if(records.length)action(host,w.clear,()=>renderClear(renderDrafts),{id:'clear-drafts'});
    }
    function renderPreparation(input,back,stage='prepared',stored=null){
      resetBody();sheet.back=back;const host=sheet.host;let value;
      try{value=prepareServiceIntent({serviceId:input.serviceId,preferences:input.preferences});if(stage==='review')value=reviewServiceIntent(value);}catch{note(host,w.failure);action(host,w.back,back,{id:'back-draft'});return;}
      host.setAttribute('data-workflow-stage',stage);focusHeading(host,stage==='review'?w.reviewed:w.prepared);selectionSummary(host,value);
      const readiness=serviceIntentReadiness(value.serviceId),apiResult=node('p','app-services-note',w.apiMissing);apiResult.setAttribute('role','status');apiResult.setAttribute('data-api-state',readiness.status);host.append(apiResult);if(readiness.requirements?.[locale])list(host,readiness.requirements[locale]);
      if(stage==='prepared')action(host,w.review,()=>renderPreparation(value,back,'review'),{className:'app-services-primary',id:'review-draft'});
      else if(!stored)action(host,w.save,()=>{try{const book=store(),state=book.read(),updating=editingDraft?.serviceId===value.serviceId?editingDraft:null;if(updating&&state.drafts.find(item=>item.id===updating.id)?.revision!==updating.revision)throw Error('SERVICE_DRAFT_CHANGED_REOPEN');const saved=book.save({serviceId:value.serviceId,preferences:value.preferences,...(updating?{id:updating.id}:{})},{expectedRevision:state.revision});renderSaved(saved);}catch{storageFailure(host,()=>renderPreparation(value,back,'review'));}},{className:'app-services-primary',id:'save-draft'});
      const check=action(host,w.api,async()=>{const epoch=bodyEpoch;check.disabled=true;apiResult.textContent=w.apiBusy;try{const result=await quoteProvider.requestQuote(reviewServiceIntent(value));if(alive()&&epoch===bodyEpoch){apiResult.textContent=result?.status==='API_NOT_CONFIGURED'?w.apiMissing:w.apiUnverified;apiResult.setAttribute('data-api-state',result?.status==='API_NOT_CONFIGURED'?'API_NOT_CONFIGURED':'API_RESPONSE_UNVERIFIED');}}catch{if(alive()&&epoch===bodyEpoch)apiResult.textContent=w.apiFailure;}finally{if(alive()&&epoch===bodyEpoch)check.disabled=false;}},{id:'check-draft-api'});
      action(host,w.back,back,{id:'back-draft'});
      action(host,w.cancel,()=>{cancelServiceIntent(value);resetBody();sheet.back=back;focusHeading(host,w.cancelled);note(host,w.local);action(host,w.back,back,{id:'back-draft'});action(host,w.drafts,renderDrafts,{id:'show-drafts'});},{id:'cancel-draft'});
      if(stored){action(host,w.edit,()=>renderSelection(stored),{id:'edit-draft'});action(host,w.remove,()=>renderRemove(stored),{id:'remove-draft'});}
    }
    function renderSelection(record){
      editingDraft=record;const p=record.preferences;
      if(record.serviceId==='cards')renderCards(p.finish);else if(['sbp','bank-topup','qr','bank-withdraw'].includes(record.serviceId))renderFiat(record.serviceId,p.method);else if(record.serviceId==='esim'){const country=searchESimCatalogueDestinations({query:p.country,locale})[0];if(country)renderCountry(country);else renderESim();}else if(record.serviceId==='stars')renderTelegram({product:'stars',quantity:p.quantity,recipient:p.recipient});else if(record.serviceId==='premium')renderTelegram({product:'premium',duration:p.months,recipient:p.recipient});else if(record.serviceId==='steam')renderSteam(p.region);else if(record.serviceId==='promo')renderPreparation(record,renderDrafts,'review');
    }
    function renderSaved(record){resetBody();sheet.back=renderDrafts;const host=sheet.host;host.setAttribute('data-workflow-stage','saved');focusHeading(host,w.saved);selectionSummary(host,record);action(host,w.drafts,renderDrafts,{className:'app-services-primary',id:'show-drafts'});action(host,w.open,()=>renderPreparation(record,renderDrafts,'review',record),{id:'open-saved-draft'});}
    function renderRemove(record){resetBody();sheet.back=()=>renderPreparation(record,renderDrafts,'review',record);const host=sheet.host;focusHeading(host,w.confirmRemove);note(host,w.local);action(host,w.confirmRemove,()=>{try{const book=store(),state=book.read();if(state.drafts.find(item=>item.id===record.id)?.revision!==record.revision)throw Error('SERVICE_DRAFT_CHANGED_REOPEN');book.remove(record.id,{expectedRevision:state.revision});renderDrafts();}catch{storageFailure(host,()=>renderRemove(record));}},{id:'confirm-remove-draft'});action(host,w.back,()=>renderPreparation(record,renderDrafts,'review',record),{id:'back-draft'});}
    function renderCards(selected='obsidian'){
      resetBody();const host=sheet.host;
      const showcase=node('div','app-services-card-showcase'),face=node('div','app-services-card-face');face.setAttribute('role','group');
      const logo=node('img','app-services-card-logo');logo.src='./mark.svg';logo.width=32;logo.height=32;logo.alt='YLDX';
      const brand=node('span','app-services-card-brand','YLDX Cards'),finishName=node('strong','app-services-card-finish');
      const brain=node('img','app-services-brain');brain.src='./defiguru-brain.webp';brain.width=240;brain.height=240;brain.alt='';brain.setAttribute('aria-hidden','true');
      face.append(logo,brand,brain,finishName,node('span','app-services-card-caption',c.cardVisual));showcase.append(face);host.append(showcase);
      const options=node('div','app-services-finish-options');options.setAttribute('role','group');options.setAttribute('aria-label',c.cardFinish);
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
      const accessHost=node('div','app-cards-public-host');host.append(accessHost);const access=mountAppCustomerStatus({document:doc,window:scope,container:accessHost,service:'cards',getLocale:lang});sheet.events.push(()=>access.dispose());
      const preorderHost=node('div','app-cards-public-host');
      const info=node('details','app-services-card-conditions');
      info.append(node('summary','',({en:'Preorder progress & terms',es:'Reservas y condiciones',it:'Preordini e condizioni',ru:'Предзаказы и условия'})[lang()]),preorderHost);const preorders=mountAppCardPreorder({document:doc,window:scope,container:preorderHost,getLocale:lang});sheet.events.push(()=>preorders.dispose());
      prepare(host,()=>({serviceId:'cards',preferences:{finish:face.getAttribute('data-finish')}}),()=>renderCards(face.getAttribute('data-finish')));
      const conditions=node('details','app-services-card-conditions'),summary=node('summary','',c.cardTerms);conditions.append(summary);
      note(conditions,c.cardsIntro);note(conditions,c.cardModuleNote);status(conditions,c.cardLocalStatus);heading(conditions,c.requirements);list(conditions,c.cardRequired);note(conditions,c.cardNote);note(conditions,c.cardAction);host.append(conditions);
      const publicHost=node('div','app-cards-public-host');info.append(publicHost);host.append(info);const publicTerms=mountAppCardsPublic({document:doc,window:scope,container:publicHost,getLocale:lang});sheet.events.push(()=>publicTerms.dispose());
    }
    function renderFiat(selected=id,method='bank-card'){
      resetBody();const host=sheet.host;
      const intros={sbp:c.sbpIntro,'bank-topup':c.topupIntro,qr:c.qrIntro,'bank-withdraw':c.withdrawIntro};
      detailHero(host,selected,intros[selected],APP_SERVICE_SCREENS.find(item=>item.id===selected).title[locale]);
      chooser(host,c.preview,['sbp','bank-topup','qr','bank-withdraw'].map(value=>({value,label:APP_SERVICE_SCREENS.find(item=>item.id===value).title[locale]})),selected,renderFiat);
      if(['bank-topup','bank-withdraw'].includes(selected))chooser(host,w.method,[{value:'bank-card',label:c.bankCard},{value:'bank-account',label:c.bankAccount},{value:'sbp',label:c.phone}],method,value=>renderFiat(selected,value),'method-');
      status(host);note(host,c.quoteRequired);note(host,c.fiatRequired);
      prepare(host,{serviceId:selected,preferences:{method:selected==='sbp'?'sbp':selected==='qr'?'qr':method}},()=>renderFiat(selected,method));
      if(selected==='bank-topup')action(host,c.receiveTon,()=>walletAction('receive'),{className:'app-services-primary',id:'receive'});
      if(selected==='bank-withdraw')action(host,c.sendTon,()=>walletAction('send'),{id:'send'});
    }
    function renderESim(saved={query:'',region:'all'}){
      resetBody();const host=sheet.host;let region=saved.region;
      detailHero(host,'esim',null,c.esimIntro);status(host,c.esimAction);
      const label=node('label','app-services-label',c.countrySearch),input=node('input','app-services-search');input.type='search';input.maxLength=100;input.placeholder=c.countrySearch;input.setAttribute('aria-label',c.countrySearch);label.append(input);host.append(label);
      input.value=saved.query;
      const filters=node('div','app-services-tabs');filters.setAttribute('role','group');filters.setAttribute('aria-label',c.countryList);
      const buttons=[];
      for(const value of ['all','europe','asia','americas'])buttons.push([value,action(filters,c[value],()=>{region=value;renderResults();},{id:'region-'+value})]);
      host.append(filters);
      const results=node('div','app-services-country-list'),count=node('p','app-services-note');count.setAttribute('role','status');host.append(count,results);let resultListeners=[];
      sheet.events.push(()=>{for(const off of resultListeners.splice(0))off();});
      function renderResults(){
        const rows=searchESimCatalogueDestinations({query:input.value.slice(0,100),region,locale});
        for(const [value,b] of buttons)b.setAttribute('aria-pressed',String(value===region));
        for(const off of resultListeners.splice(0))off();
        results.replaceChildren();count.textContent=rows.length?`${c.countryList} · ${rows.length}`:c.countryEmpty;
        for(const country of rows){const b=button('',()=>{if(alive())renderCountry(country,{query:input.value,region});},{list:resultListeners,id:'country-'+country.code});results.append(b);
          const flag=node('span','app-country-flag',String.fromCodePoint(...Array.from(country.code,ch=>127397+ch.charCodeAt(0))));
          flag.setAttribute('aria-hidden','true');
          b.append(flag,node('span','app-services-country-code',country.code),node('span','',country.name),node('span','app-services-chevron','›'));}
      }
      listen(input,'input',renderResults,sheet.events);renderResults();note(host,c.countriesNote);
    }
    function renderCountry(country,filters={query:'',region:'all'}){
      resetBody();sheet.back=()=>renderESim(filters);const host=sheet.host;action(host,'‹ '+c.back,()=>renderESim(filters),{id:'countries-back'});
      detailHero(host,'esim',null,country.name);status(host,c.coverage);
      const catalogueHost=node('div','app-esim-catalogue-host');host.append(catalogueHost);const catalogue=mountAppEsimCatalogue({document:doc,window:scope,container:catalogueHost,getLocale:lang,getCountry:()=>country.code});sheet.events.push(()=>catalogue.dispose());sheet.back=()=>{if(!catalogue.handleBack())renderESim(filters);};
      const accessHost=node('div','app-cards-public-host');host.append(accessHost);const access=mountAppCustomerStatus({document:doc,window:scope,container:accessHost,service:'esim',getLocale:lang});sheet.events.push(()=>access.dispose());
      const requirements=node('details','app-services-card-conditions');
      requirements.append(node('summary','',c.requirements));list(requirements,c.esimRequired);host.append(requirements);
      prepare(host,{serviceId:'esim',preferences:{country:country.code}},()=>renderCountry(country,filters));
    }
    function renderTelegram({product=id,recipient='self',quantity=100,duration=3}={}){
      resetBody();const host=sheet.host;detailHero(host,product,product==='premium'?c.premiumIntro:c.starsIntro);
      chooser(host,c.preview,[{value:'stars',label:'Stars'},{value:'premium',label:'Premium'}],product,value=>renderTelegram({product:value,recipient,quantity,duration}));
      chooser(host,c.recipient,[{value:'self',label:c.myself},{value:'gift',label:c.gift}],recipient,value=>renderTelegram({product,recipient:value,quantity,duration}));
      if(product==='stars')chooser(host,c.quantity,[50,100,250,500,1000].map(value=>({value,label:String(value)+' ★'})),quantity,value=>renderTelegram({product,recipient,quantity:value,duration}));
      else chooser(host,c.duration,[3,6,12].map(value=>({value,label:c.months(value)})),duration,value=>renderTelegram({product,recipient,quantity,duration:value}));
      const selected=node('p','app-services-selection',`${c.selectionDraft}: ${product==='stars'?quantity+' Stars':'Premium · '+c.months(duration)} · ${recipient==='gift'?c.gift:c.myself}`);selected.setAttribute('role','status');host.append(selected);
      note(host,c.recipientNote);status(host);note(host,c.telegramNote);
      prepare(host,{serviceId:product,preferences:product==='stars'?{quantity,recipient}:{months:duration,recipient}},()=>renderTelegram({product,recipient,quantity,duration}));
    }
    function renderSteam(selected='other'){
      resetBody();const host=sheet.host;detailHero(host,'steam',c.steamIntro);
      chooser(host,c.region,[{value:'RU',label:searchESimCountries({query:'RU',locale})[0].name},{value:'KZ',label:searchESimCountries({query:'KZ',locale})[0].name},{value:'other',label:c.otherRegion}],selected,renderSteam);
      status(host);heading(host,c.requirements);list(host,c.steamRequired);note(host,c.steamNote);note(host,c.telegramNote);
      prepare(host,{serviceId:'steam',preferences:{region:selected}},()=>renderSteam(selected));
    }
    function renderReferrals(){
      resetBody();const host=sheet.host;detailHero(host,'referrals',c.referralIntro);status(host,c.programInactive);note(host,c.referralNote);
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
      resetBody();const host=sheet.host;detailHero(host,'promo',c.promoIntro);
      const label=node('label','app-services-label',c.promoLabel),input=node('input','app-services-search');input.type='text';input.maxLength=32;input.autocomplete='off';input.spellcheck=false;input.setAttribute('aria-label',c.promoLabel);label.append(input);host.append(label);
      const output=node('p','app-services-note');output.setAttribute('role','status');
      action(host,c.promoCheck,()=>{output.textContent=/^[A-Za-z0-9_-]{3,32}$/.test(input.value)?c.promoValid:c.promoInvalid;},{id:'check-promo'});
      host.append(output);note(host,c.promoPrivacy);status(host,text('Промопредложения пока недоступны.','Promo offers are not available yet.','Le offerte promozionali non sono ancora disponibili.','Las promociones aún no están disponibles.')[locale]);
      action(host,w.prepare,()=>{if(!/^[A-Za-z0-9_-]{3,32}$/.test(input.value)){output.textContent=c.promoInvalid;return;}renderPreparation({serviceId:'promo',preferences:{validShape:true}},renderPromo);},{className:'app-services-primary',id:'prepare-draft'});
    }
    function renderVPN(){resetBody();const host=sheet.host;note(host,c.vpnIntro);note(host,c.vpnNote);const result=node('p','app-services-note');result.setAttribute('role','status');result.setAttribute('data-api-state','API_NOT_CONFIGURED');host.append(result);action(host,w.api,()=>{result.textContent=c.vpnStatus;},{id:'check-vpn-api'});}
    function renderOnchain(){resetBody();const host=sheet.host;detailHero(host,'onchain',c.onchainIntro);action(host,c.receiveTon,()=>walletAction('receive'),{className:'app-services-primary',id:'receive'});action(host,c.sendTon,()=>walletAction('send'),{id:'send'});}
    function renderPlay(){
      resetBody();const school=mountDefiSchool({document:doc,window:scope,container:sheet.host,getLocale:lang,onBack:closeActive});
      sheet.events.push(()=>school.dispose());sheet.back=()=>school.handleBack();
    }
    function renderPostRewards(){
      resetBody();const rewards=mountAppPostRewards({document:doc,window:scope,container:sheet.host,getLocale:lang,onBack:closeActive});
      sheet.events.push(()=>rewards.dispose());sheet.back=()=>rewards.handleBack();
    }
    function render(host){
      if(!alive())return;sheet.host=host;host.className=(host.className?host.className+' ':'')+'app-services-stack';host.setAttribute('data-service-screen',id);
      if(id==='drafts')renderDrafts();else if(id==='cards')renderCards();else if(['sbp','bank-topup','qr','bank-withdraw'].includes(id))renderFiat();else if(id==='esim')renderESim();else if(id==='stars'||id==='premium')renderTelegram();else if(id==='steam')renderSteam();else if(id==='referrals')renderReferrals();else if(id==='promo')renderPromo();else if(id==='play')renderPlay();else if(id==='post-rewards')renderPostRewards();else if(id==='vpn')renderVPN();else renderOnchain();
    }
    const returned=showSheet({title:['sbp','bank-topup','qr','bank-withdraw'].includes(id)?c.payments:entry.title[locale],render,onClose(){sheet.cleanup();if(active===sheet)active=null;}});
    sheet.close=typeof returned==='function'?returned:null;
    return true;
  }
  const setTimer=(fn,ms)=>typeof scope?.setTimeout==='function'?scope.setTimeout(fn,ms):globalThis.setTimeout(fn,ms);
  const cancelTimer=token=>typeof scope?.clearTimeout==='function'?scope.clearTimeout(token):globalThis.clearTimeout(token);
  function render(){
    if(disposed)return;
    for(const off of cleanups.splice(0))off();
    container.replaceChildren();if(!container.className.split(/\s+/).includes('app-services'))container.className=(container.className?container.className+' ':'')+'app-services';
    const c=copy(),locale=lang();container.append(el('h2','app-services-title',c.title),el('p','app-services-note app-services-intro',c.intro));container.append(button(workflowCopy().drafts,()=>open('drafts'),{id:'open-drafts'}));
    const input=el('input','app-services-search');input.type='search';input.maxLength=100;input.placeholder=c.search;input.value=query;input.setAttribute('aria-label',c.search);container.append(input);
    const filters=el('div','app-services-tabs');filters.setAttribute('role','group');filters.setAttribute('aria-label',c.title);
    const filterButtons=[];
    for(const value of ['all','payments','travel','digital','extras'])filterButtons.push([value,button(c[value],()=>{category=value;renderResults();},{id:'filter-'+value})]);
    filters.append(...filterButtons.map(([,b])=>b));container.append(filters);
    const grid=el('div','app-services-grid'),empty=el('p','app-services-note app-services-empty',c.empty);empty.setAttribute('role','status');container.append(grid,empty);
    const tiles=APP_SERVICE_SCREENS.map(entry=>{
      const b=button('',()=>open(entry.id),{className:'app-services-card',id:'open-'+entry.id});b.setAttribute('data-service-id',entry.id);b.setAttribute('aria-label',entry.title[locale]);
      const icon=el('span','app-services-icon');cleanups.push(mountAppIcon({document:doc,container:icon,id:entry.id,fallback:entry.icon}));b.append(icon,el('strong','app-services-card-title',entry.title[locale]),el('span','app-services-card-detail',entry.detail[locale]));grid.append(b);return [entry,b];
    });
    function renderResults(){
      const terms=normalized(query).split(/\s+/).filter(Boolean);let visible=0;
      for(const [entry,b] of tiles){const haystack=normalized([entry.id,...Object.values(entry.title),...Object.values(entry.detail)].join(' '));const shown=(category==='all'||entry.category===category)&&terms.every(term=>haystack.includes(term));b.hidden=!shown;if(shown)visible++;}
      for(const [value,b] of filterButtons)b.setAttribute('aria-pressed',String(value===category));empty.hidden=visible!==0;
    }
    listen(input,'input',()=>{query=input.value.slice(0,100);renderResults();});renderResults();
  }
  render();
  return Object.freeze({open,refresh:render,handleBack(){if(disposed||!active||active.closed)return false;if(typeof active.back==='function')active.back();else closeActive();return true;},dispose(){if(disposed)return;disposed=true;closeActive();for(const off of cleanups.splice(0))off();container.replaceChildren();}});
}

// Public immutable dictionaries allow shell/coverage checks without DOM access.
export {COPY as APP_SERVICE_COPY,WORKFLOW_COPY as APP_SERVICE_WORKFLOW_COPY};
