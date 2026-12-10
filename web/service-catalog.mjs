// SPDX-License-Identifier: Apache-2.0
// Informational catalogue only. No account, location, order, checkout or storage.
import {serviceAvailability} from './service-domain.mjs';

const freeze=value=>{
  if(value&&typeof value==='object'){for(const child of Object.values(value))freeze(child);Object.freeze(value);}
  return value;
};
export const SERVICE_CATEGORIES=freeze(['all','payments','travel','digital','extras']);
export const SERVICE_CATALOG=freeze([
  {id:'cards',category:'payments',family:'cards',binding:'UNCONFIGURED',search:'card cards visa mastercard virtual physical карта карты виртуальная пластиковая',
    ru:{title:'Карты',description:'Будущий раздел карточных продуктов и операций. Сейчас карта не выпускается, карточный счёт не открыт и партнёр не подключён.',planned:['Условия выпуска, страны, комиссии и ограничения до заявки.','Статусы заявки и карточных операций отдельно от onchain-переводов.'],gates:['Нужны реальный эмитент и договор с партнёром.','Нужно проверить доступность, защиту данных, исполнение, возвраты и поддержку.']},
    en:{title:'Cards',description:'A future space for card products and activity. No card is issued, no card account is opened and no partner is connected.',planned:['Issuance terms, countries, fees and limits before an application.','Application and card-operation statuses separate from onchain transfers.'],gates:['An actual issuer and partner agreement are required.','Eligibility, data protection, execution, refunds and support must be verified.']}},
  {id:'fiat',category:'payments',family:'fiat',binding:'UNCONFIGURED',search:'fiat sbp rub usdt bank qr payments фиат сбп рубли банк телефон платежи пополнение вывод',
    ru:{title:'Фиат и СБП',description:'Планируются локальные платёжные маршруты. Сейчас нет приёма платежей, банковского пополнения, QR-оплаты или вывода через СБП.',planned:['Предложение с точной суммой, валютой, комиссией, получателем и сроком.','Отдельные подтверждения оплаты, банковского зачисления и возврата.'],gates:['Не подключён платёжный поставщик для конкретных стран и маршрутов.','Нужны проверенные callbacks, защита от дублей и сверка неопределённых платежей.']},
    en:{title:'Fiat & SBP',description:'Local payment routes are planned. Payment collection, bank top-ups, QR payments and SBP payouts are not connected.',planned:['A quote with exact amount, currency, fee, recipient and expiry.','Separate confirmations for payment, bank credit and refund.'],gates:['No payment provider is connected for specific countries and routes.','Verified callbacks, duplicate prevention and uncertain-payment reconciliation are required.']}},
  {id:'esim',category:'travel',family:'esim',binding:'UNCONFIGURED',search:'esim sim travel roaming country mobile data internet есим сим связь путешествия страна интернет роуминг',
    ru:{title:'eSIM для поездок',description:'Будущий каталог мобильного интернета по странам. Сейчас нет действующих тарифов, покупки или выдачи eSIM.',planned:['Страна, покрытие, объём данных, срок и совместимость устройства.','Проверяемые заказ, выдача и активация без публикации QR-кодов.'],gates:['Не подключён поставщик с правом продажи и актуальным каталогом.','Нужны проверка выдачи, отмены, ошибок активации и возвратов.']},
    en:{title:'Travel eSIM',description:'A future country-by-country mobile-data catalogue. No live plans, purchases or eSIM delivery are available.',planned:['Country, coverage, data allowance, validity and device compatibility.','Traceable orders, delivery and activation without publishing QR codes.'],gates:['No authorised supplier or current catalogue is connected.','Delivery, cancellation, activation failures and refunds must be tested.']}},
  {id:'telegram-goods',category:'digital',family:'digital_goods',binding:'UNCONFIGURED',search:'telegram stars premium gift subscription телеграм старс звезды звёзды премиум подписка подарок',
    ru:{title:'Telegram Stars и Premium',description:'Планируется раздел цифровых товаров Telegram. Сейчас покупка, подарок и подтверждённая доставка не подключены.',planned:['Явные получатель, товар, количество или срок подписки и итоговая цена.','История заказа с отдельными статусами оплаты, доставки и возврата.'],gates:['Нужны разрешённый поставщик и правила для конкретного товара и получателя.','Для цифровых товаров внутри Telegram нужен Stars checkout, поддержка платежей и возвратов; крипто- или фиатная подмена не включена.']},
    en:{title:'Telegram Stars & Premium',description:'A Telegram digital-goods section is planned. Purchases, gifts and verified delivery are not connected.',planned:['An explicit recipient, item, quantity or subscription term and total price.','Order history separating payment, delivery and refund.'],gates:['An authorised supplier and item/recipient-specific rules are required.','Digital goods inside Telegram need Stars checkout, payment support and refunds; no crypto or fiat fallback is enabled.']}},
  {id:'steam',category:'digital',family:'digital_goods',binding:'UNCONFIGURED',search:'steam games gaming wallet topup стим игры игровой пополнение',
    ru:{title:'Пополнение Steam',description:'Будущий сервис пополнения игрового аккаунта. Сейчас заказы, списания и зачисления Steam не выполняются.',planned:['Проверка идентификатора аккаунта, региона, валюты и ограничений до оплаты.','Итоговое зачисление и комиссии отдельно, с проверяемым результатом заказа.'],gates:['Не подключён поставщик и не проверены правила платформы и регионов.','Нужны приёмка зачисления, обработка ошибочного аккаунта, сбоев и возвратов; для цифровых товаров в Telegram действуют правила Stars.']},
    en:{title:'Steam top-up',description:'A future gaming-account top-up service. Steam orders, charges and credits are not executed.',planned:['Account identifier, region, currency and restrictions checked before payment.','Credit amount and fees shown separately, with a verifiable order outcome.'],gates:['No supplier is connected and platform/region rules have not been accepted.','Credit acceptance, wrong-account handling, failures and refunds are required; Telegram digital goods follow Stars rules.']}},
  {id:'referrals',category:'extras',family:null,binding:'UNCONFIGURED',search:'referral rewards promo loyalty cashback invite реферал рефералы партнер партнёр бонус промокод награда кешбэк',
    ru:{title:'Рефералы и промо',description:'Планируется раздел приглашений и промоусловий. Сейчас нет действующей реферальной ссылки, начислений, кешбэка или обещаний вознаграждения.',planned:['Понятные условия, территории, срок, источник и критерии начисления.','История подтверждённых начислений и их статусов отдельно от баланса кошелька.'],gates:['Не утверждены оператор, правила программы и источник финансирования наград.','Нужны проверка атрибуции, защита от дублей и приёмка выплат до запуска денежных механик.']},
    en:{title:'Referrals & promotions',description:'Invitations and promotion terms are planned. There is no live referral link, accrual, cashback or reward promise.',planned:['Clear terms, territories, duration, funding source and accrual criteria.','Confirmed accrual history and statuses separate from the wallet balance.'],gates:['The operator, programme rules and reward funding are not configured.','Attribution, duplicate prevention and payout acceptance are required before monetary mechanics launch.']}},
]);

const COPY=freeze({
  ru:{title:'Сервисы · YLDX Wallet',skip:'Перейти к сервисам',breadcrumb:'Сервисы',preview:'Каталог · без оплаты',eyebrow:'ВАШ КОШЕЛЁК. БОЛЬШЕ ВОЗМОЖНОСТЕЙ.',headline:'Всё нужное —',headlineAccent:'в одном месте.',intro:'Карты, платежи, связь и цифровые сервисы. Посмотрите, что планируется и что нужно для подключения.',scopeTitle:'Каталог будущих интеграций',scope:'Все шесть направлений пока без подключённых поставщиков или действующих условий. Здесь можно изучить разделы; покупка, оплата, выпуск карты и начисление наград недоступны.',searchLabel:'Найти сервис',searchPlaceholder:'Например, eSIM, СБП или Steam',filterLabel:'Категория',all:'Все',payments:'Платежи',travel:'Поездки',digital:'Цифровые',extras:'Промо',clear:'Сбросить фильтры',empty:'По вашему запросу ничего не найдено. Измените поиск или сбросьте фильтры.',planned:'Что планируется',gates:'Что нужно до запуска',unavailable:'Не подключено',privacyTitle:'Сначала понятные условия',privacy:'Каталог не запрашивает аккаунт, адрес, сид-фразу, получателя или платёжные данные и не создаёт заказы. Поиск, фильтры и язык живут только в памяти этой страницы. Доступность будет проверяться отдельно по поставщику, платформе и территории.',footer:'Сервисы · без покупок и оплаты',wallet:'TON-кошелёк',portfolio:'Портфель',privacyLink:'Конфиденциальность',languageLabel:'Switch language to English',count:(visible,total)=>`Показано ${visible} из ${total}. Поставщики не подключены.`},
  en:{title:'Services · YLDX Wallet',skip:'Skip to services',breadcrumb:'Services',preview:'Catalogue · no checkout',eyebrow:'YOUR WALLET. MORE POSSIBILITIES.',headline:'The essentials,',headlineAccent:'in one place.',intro:'Cards, payments, connectivity and digital services. Explore what is planned and what is needed to connect it.',scopeTitle:'Future integrations catalogue',scope:'All six areas lack connected suppliers or live programme terms. Explore the sections here; purchasing, payment, card issuance and reward accrual are unavailable.',searchLabel:'Find a service',searchPlaceholder:'For example, eSIM, SBP or Steam',filterLabel:'Category',all:'All',payments:'Payments',travel:'Travel',digital:'Digital',extras:'Promotions',clear:'Reset filters',empty:'No services match your search. Change the search or reset the filters.',planned:'What is planned',gates:'What is needed before launch',unavailable:'Not connected',privacyTitle:'Clear terms come first',privacy:'This catalogue does not request an account, address, recovery phrase, recipient or payment details and does not create orders. Search, filters and language stay in this page’s memory. Availability will be checked separately by provider, platform and territory.',footer:'Services · no purchases or payments',wallet:'TON wallet',portfolio:'Portfolio',privacyLink:'Privacy',languageLabel:'Переключить язык на русский',count:(visible,total)=>`${visible} of ${total} shown. Providers are not connected.`},
});

export function catalogAvailability(serviceId){
  const entry=SERVICE_CATALOG.find(service=>service.id===serviceId);
  if(!entry)throw new Error('UNKNOWN_CATALOG_SERVICE');
  // No invented provider, customer country or eligibility assertion. The missing
  // provider gates first. These descriptors cannot enable checkout or orders.
  return entry.family===null?freeze({available:false,reason:'RULES_NOT_CONFIGURED',providerId:null}):serviceAvailability(null,{family:entry.family});
}

function normalized(value){return value.normalize('NFKC').toLocaleLowerCase('en').replace(/ё/g,'е').trim();}
export function filterServices({query='',category='all'}={}){
  if(typeof query!=='string'||query.length>120)throw new Error('INVALID_CATALOG_QUERY');
  if(!SERVICE_CATEGORIES.includes(category))throw new Error('INVALID_CATALOG_CATEGORY');
  const terms=normalized(query).split(/\s+/).filter(Boolean);
  return freeze(SERVICE_CATALOG.filter(service=>{
    if(category!=='all'&&service.category!==category)return false;
    const text=normalized([service.search,service.ru.title,service.en.title,service.ru.description,service.en.description].join(' '));
    return terms.every(term=>text.includes(term));
  }));
}

/** Local progressive enhancement; returns an idempotent cleanup function. */
export function mountServiceCatalog({document:doc}={}){
  if(!doc||typeof doc.getElementById!=='function'||typeof doc.querySelectorAll!=='function')return ()=>{};
  let language='ru',category='all',disposed=false;
  const input=doc.getElementById('service-search'),status=doc.getElementById('service-count'),empty=doc.getElementById('service-empty'),languageButton=doc.getElementById('service-language');
  const categoryButtons=[...doc.querySelectorAll('[data-service-category]')];
  const cards=[...doc.querySelectorAll('[data-service-id]')];
  const cleanups=[];
  function listen(target,type,handler){
    if(typeof target?.addEventListener!=='function')return;
    target.addEventListener(type,handler);cleanups.push(()=>target.removeEventListener(type,handler));
  }
  function lines(target,values){
    if(!target||typeof doc.createElement!=='function')return;
    const children=values.map(value=>{const li=doc.createElement('li');li.textContent=value;return li;});
    target.replaceChildren(...children);
  }
  function render(){
    if(disposed)return;
    const copy=COPY[language],query=typeof input?.value==='string'?input.value.slice(0,120):'';
    const visible=new Set(filterServices({query,category}).map(service=>service.id));
    if(doc.documentElement)doc.documentElement.lang=language;
    doc.title=copy.title;
    for(const node of doc.querySelectorAll('[data-service-copy]')){
      const key=node.getAttribute('data-service-copy');
      if(typeof copy[key]==='string')node.textContent=copy[key];
    }
    if(input)input.placeholder=copy.searchPlaceholder;
    if(languageButton){languageButton.textContent=language==='ru'?'EN':'RU';languageButton.setAttribute('aria-label',copy.languageLabel);}
    for(const button of categoryButtons)button.setAttribute('aria-pressed',String(button.getAttribute('data-service-category')===category));
    for(const card of cards){
      const entry=SERVICE_CATALOG.find(service=>service.id===card.getAttribute('data-service-id'));
      if(!entry){card.hidden=true;continue;}
      const text=entry[language],availability=catalogAvailability(entry.id);
      card.hidden=!visible.has(entry.id);
      for(const [selector,value] of [['[data-service-title]',text.title],['[data-service-description]',text.description],['[data-service-status]',copy.unavailable]]){
        const node=card.querySelector(selector);if(node)node.textContent=value;
      }
      // The public page has no API or binding control that could change this.
      card.setAttribute('data-availability',availability.reason);
      lines(card.querySelector('[data-service-planned]'),text.planned);
      lines(card.querySelector('[data-service-gates]'),text.gates);
    }
    if(empty)empty.hidden=visible.size!==0;
    if(status)status.textContent=copy.count(visible.size,SERVICE_CATALOG.length);
  }
  listen(input,'input',render);
  for(const button of categoryButtons)listen(button,'click',()=>{
    const next=button.getAttribute('data-service-category');if(SERVICE_CATEGORIES.includes(next)){category=next;render();}
  });
  listen(doc.getElementById('service-clear'),'click',()=>{if(input)input.value='';category='all';render();input?.focus?.();});
  listen(languageButton,'click',()=>{language=language==='ru'?'en':'ru';render();});
  const controls=doc.getElementById('service-controls');
  if(controls)controls.hidden=false;
  if(languageButton)languageButton.hidden=false;
  render();
  return ()=>{if(disposed)return;disposed=true;for(const cleanup of cleanups.splice(0))cleanup();};
}

if(typeof document!=='undefined')mountServiceCatalog({document});
