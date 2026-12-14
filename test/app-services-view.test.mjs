// SPDX-License-Identifier: Apache-2.0
import test from 'node:test';
import assert from 'node:assert/strict';
import {APP_SERVICE_SCREENS,APP_SERVICE_COPY,APP_SERVICE_WORKFLOW_COPY,APP_ESIM_CATALOGUE_DESTINATIONS,searchESimCountries,searchESimCatalogueDestinations,createLocalMemoryGame,mountAppServices} from '../web/app-services-view.mjs';

class Element{
  constructor(tag='div'){this.tagName=tag.toUpperCase();this.attributes=new Map();this.children=[];this.listeners=new Map();this.className='';this._text='';this.value='';this.hidden=false;this.disabled=false;this.open=false;}
  set textContent(value){this._text=String(value);this.children=[];}
  get textContent(){return this._text+this.children.map(child=>child.textContent).join('');}
  set innerHTML(_){throw new Error('HTML injection is forbidden');}
  setAttribute(name,value){this.attributes.set(name,String(value));}
  getAttribute(name){return this.attributes.get(name)??null;}
  append(...children){for(const child of children){assert.ok(child instanceof Element);this.children.push(child);}}
  replaceChildren(...children){this._text='';this.children=[];this.append(...children);}
  addEventListener(type,fn){if(!this.listeners.has(type))this.listeners.set(type,new Set());this.listeners.get(type).add(fn);}
  removeEventListener(type,fn){this.listeners.get(type)?.delete(fn);}
  fire(type){if(type==='click'&&this.disabled)return;for(const fn of [...(this.listeners.get(type)??[])])fn({type,target:this});}
}
const all=(node,predicate)=>[...(predicate(node)?[node]:[]),...node.children.flatMap(child=>all(child,predicate))];
const action=(node,id)=>all(node,item=>item.getAttribute('data-service-action')===id)[0];
const inputs=node=>all(node,item=>item.tagName==='INPUT');
const tiles=node=>all(node,item=>item.getAttribute('data-service-id')!==null);
const live=node=>all(node,item=>item.getAttribute('role')==='status').map(item=>item.textContent).join(' ');
const handlers=node=>[...node.listeners.values()].reduce((sum,list)=>sum+list.size,0)+node.children.reduce((sum,child)=>sum+handlers(child),0);

function fixture(initialLocale='ru',onOpenProduct){
  const created=[],sheets=[],walletActions=[],copied=[],timers=new Map();let sequence=0,locale=initialLocale;
  const document={createElement(tag){assert.ok(!['script','form','iframe'].includes(tag),'no scripts, submissions or embedded checkout elements');const el=new Element(tag);created.push(el);return el;}};
  Object.defineProperty(document,'cookie',{get(){throw new Error('Cookie access is forbidden');}});
  const window={navigator:{clipboard:{async writeText(value){copied.push(value);}}},setTimeout(fn,ms){const id=++sequence;timers.set(id,{fn,ms});return id;},clearTimeout(id){timers.delete(id);}};
  for(const field of ['fetch','localStorage','sessionStorage','open'])Object.defineProperty(window,field,{get(){throw new Error(field+' access is forbidden');}});
  const container=new Element(),showSheet=options=>{
    const sheet={options,host:new Element(),closed:false};sheets.push(sheet);options.render(sheet.host);
    sheet.close=()=>{if(sheet.closed)return;sheet.closed=true;options.onClose?.();};return sheet.close;
  };
  const view=mountAppServices({document,window,container,getLocale:()=>locale,showSheet,onWalletAction:value=>walletActions.push(value),onOpenProduct,gameRandom:()=>0.999999});
  return {document,window,container,created,sheets,walletActions,copied,timers,view,setLocale(value){locale=value;},last:()=>sheets.at(-1),runTimers(){for(const [id,timer] of [...timers]){timers.delete(id);timer.fn();}}};
}

test('all observed service families have reachable screens without financial-provider claims',()=>{
  assert.deepEqual(APP_SERVICE_SCREENS.map(item=>item.id),['cards','sbp','bank-topup','qr','bank-withdraw','esim','stars','premium','steam','referrals','promo','play','post-rewards','onchain','vpn']);
  assert.ok(Object.isFrozen(APP_SERVICE_SCREENS));
  const f=fixture();assert.equal(tiles(f.container).length,15);
  for(const item of APP_SERVICE_SCREENS){
    action(f.container,'open-'+item.id).fire('click');assert.equal(f.last().host.getAttribute('data-service-screen'),item.id);
    if(item.family){assert.match(f.last().host.textContent,/Поставщик не подключён|Выпуск внутри Mini App не подключён|Покрытие|тарифы|Список стран/);assert.equal(action(f.last().host,'checkout-unavailable'),undefined);if(item.id!=='esim')assert.equal(action(f.last().host,'prepare-draft').disabled,false);}
  }
  assert.equal(f.sheets.slice(0,-1).every(sheet=>sheet.closed),true);assert.equal(f.view.open('unknown'),false);assert.equal(f.view.open('__proto__'),false);
  assert.deepEqual(f.walletActions,[]);assert.deepEqual(f.copied,[]);assert.equal(f.timers.size,0);f.view.dispose();
});

test('service navigation combines real local search, categories, empty state and current locale',()=>{
  const f=fixture(),search=inputs(f.container)[0];
  search.value='Steam';search.fire('input');assert.deepEqual(tiles(f.container).filter(node=>!node.hidden).map(node=>node.getAttribute('data-service-id')),['steam']);
  action(f.container,'filter-travel').fire('click');assert.equal(tiles(f.container).every(node=>node.hidden),true);assert.match(live(f.container),/Ничего не найдено/);
  search.value='';search.fire('input');assert.deepEqual(tiles(f.container).filter(node=>!node.hidden).map(node=>node.getAttribute('data-service-id')),['esim']);
  f.setLocale('en');f.view.refresh();assert.equal(action(f.container,'open-esim').getAttribute('aria-label'),'eSIM');
  action(f.container,'filter-all').fire('click');assert.equal(tiles(f.container).filter(node=>!node.hidden).length,15);
  action(f.container,'open-cards').fire('click');assert.equal(f.last().options.title,'Cards');assert.match(f.last().host.textContent,/not an issued card/);assert.match(f.last().host.textContent,/Issuance in this Mini App unavailable/);
  f.view.refresh();assert.equal(f.container.className.split(/\s+/).filter(name=>name==='app-services').length,1);f.view.dispose();
});

test('country search is bilingual, bounded, region-aware and never represents supplier coverage',()=>{
  for(const query of ['турция','Ｔｕｒｋｅｙ','Türkiye',' TR '])assert.deepEqual(searchESimCountries({query}).map(item=>item.code),['TR']);
  assert.deepEqual(searchESimCountries({query:'Германия',region:'asia'}),[]);
  assert.deepEqual(searchESimCountries({query:'DE',locale:'en'}).map(item=>item.name),['Germany']);
  assert.equal(searchESimCountries({query:'<img onerror=alert(1)>'}).length,0);
  for(const row of searchESimCountries()){assert.equal(row.coverage,'UNCONFIRMED');assert.ok(Object.isFrozen(row));assert.equal('price' in row,false);}
  assert.throws(()=>searchESimCountries({query:'x'.repeat(101)}),/INVALID_COUNTRY_QUERY/);
  assert.throws(()=>searchESimCountries({region:'__proto__'}),/INVALID_COUNTRY_REGION/);
  assert.throws(()=>searchESimCountries({locale:'de'}),/INVALID_LOCALE/);
});

test('launch catalogue navigation matches the ten-country read policy and preserves general Steam region names',()=>{
  const expected=['AE','CN','DE','ES','FR','GB','IT','JP','TR','US'];
  assert.deepEqual(APP_ESIM_CATALOGUE_DESTINATIONS,expected);assert.ok(Object.isFrozen(APP_ESIM_CATALOGUE_DESTINATIONS));
  for(const locale of ['en','it','es','ru']){
    const rows=searchESimCatalogueDestinations({locale});assert.deepEqual(rows.map(row=>row.code),expected);assert.ok(Object.isFrozen(rows));
    for(const row of rows){assert.equal(row.coverage,'UNCONFIRMED');assert.deepEqual(Object.keys(row).sort(),['code','coverage','name','region']);assert.ok(row.name&&Object.isFrozen(row));}
    for(const query of ['RU','KZ','BR','Canada'])assert.deepEqual(searchESimCatalogueDestinations({query,locale}),[]);
    assert.deepEqual(searchESimCatalogueDestinations({query:'TR',region:'europe',locale}),[]);
    const c=APP_SERVICE_COPY[locale],f=fixture(locale);f.view.open('esim');const host=f.last().host;
    assert.ok(host.textContent.includes(c.countriesNote));assert.match(c.countriesNote,/(загрузке|Load plans|Carica i piani|Carga los planes)/);
    const input=inputs(host)[0];input.value='RU';input.fire('input');assert.equal(all(host,node=>node.getAttribute('data-service-action')?.startsWith('country-')).length,0);assert.ok(live(host).includes(c.countryEmpty));
    input.value='IT';input.fire('input');assert.ok(action(host,'country-IT'));action(host,'country-IT').fire('click');assert.ok(host.textContent.includes(c.coverage));assert.equal(host.textContent.includes('0.00 USD'),false);f.view.dispose();
  }
  assert.equal(searchESimCountries({query:'RU'})[0].code,'RU');assert.equal(searchESimCountries({query:'KZ'})[0].code,'KZ');
  assert.deepEqual(searchESimCatalogueDestinations({query:'Turchia',locale:'it'}).map(row=>row.code),['TR']);assert.deepEqual(searchESimCatalogueDestinations({query:'Alemania',locale:'es'}).map(row=>row.code),['DE']);
});

test('eSIM flow searches, filters, opens destination details, returns and releases detached handlers',()=>{
  const f=fixture();f.view.open('esim');let host=f.last().host,search=inputs(host)[0];
  assert.equal(all(host,node=>node.getAttribute('data-service-action')?.startsWith('country-')).length,10);
  const detached=action(host,'country-DE');search.value='Turkey';search.fire('input');assert.equal(handlers(detached),0);
  assert.ok(action(host,'country-TR'));assert.equal(action(host,'country-DE'),undefined);
  action(host,'region-europe').fire('click');assert.match(live(host),/Страна не найдена/);
  action(host,'region-asia').fire('click');action(host,'country-TR').fire('click');assert.match(host.textContent,/Турция/);assert.match(host.textContent,/Покрытие не подтверждено/);assert.match(host.textContent,/Покупка здесь пока недоступна/);assert.equal(inputs(host).length,0);
  action(host,'countries-back').fire('click');assert.equal(inputs(host).length,1);assert.equal(inputs(host)[0].value,'Turkey');assert.ok(action(host,'country-TR'));assert.equal(action(host,'country-DE'),undefined);f.last().close();assert.equal(handlers(host),0);f.view.dispose();
});

test('card designs and bank methods change actual selections without issuing or collecting payment data',()=>{
  const f=fixture();f.view.open('cards');const host=f.last().host;
  const finishes=['Obsidian','Aurora','Ice','Gold','Lilac'];
  const previews=()=>all(host,node=>node.getAttribute('data-service-action')?.startsWith('card-'));
  assert.equal(previews().length,5);assert.equal(action(host,'card-obsidian').getAttribute('aria-pressed'),'true');
  for(const name of finishes){
    const key=name.toLowerCase(),tile=action(host,'card-'+key);assert.equal(tile.getAttribute('aria-label'),'YLDX Cards · '+name);assert.ok(tile.className.split(' ').includes('cards-'+key));tile.fire('click');assert.equal(action(host,'card-'+key).getAttribute('aria-pressed'),'true');assert.equal(previews().filter(node=>node.getAttribute('aria-pressed')==='true').length,1);assert.equal(action(host,'open-cards-module').href,'https://defiguru.ai/services/wallet?brand=yldx#wallet-card-design');
  }
  assert.equal(action(host,'card-obsidian').getAttribute('aria-pressed'),'false');assert.equal(inputs(host).length,0);assert.match(host.textContent,/Окончательный дизайн и условия выберите в модуле YLDX Cards/);assert.equal(/Essential|Signature/.test(host.textContent),false);
  assert.match(host.textContent,/не открывает счёт/);assert.equal(action(host,'prepare-draft').disabled,false);
  f.view.open('qr');assert.equal(inputs(f.last().host).length,0);assert.match(f.last().host.textContent,/Камера/);action(f.last().host,'choice-bank-topup').fire('click');assert.match(f.last().host.textContent,/способ пополнения/);action(f.last().host,'receive').fire('click');assert.deepEqual(f.walletActions,['receive']);assert.equal(f.last().closed,true);
  f.view.open('bank-withdraw');action(f.last().host,'send').fire('click');assert.deepEqual(f.walletActions,['receive','send']);f.view.dispose();
});

test('one card face follows all five compact finish controls without rebuilding or losing collapsed terms',()=>{
  const f=fixture();f.view.open('cards');const host=f.last().host;
  const faces=()=>all(host,node=>node.className==='app-services-card-face'),conditions=all(host,node=>node.tagName==='DETAILS')[0];
  assert.equal(faces().length,1);const face=faces()[0];assert.equal(face.getAttribute('data-finish'),'obsidian');
  assert.equal(conditions.className,'app-services-card-conditions');assert.equal(conditions.open,false);assert.equal(conditions.children[0].tagName,'SUMMARY');assert.equal(conditions.children[0].textContent,'Условия и ограничения');
  assert.match(conditions.textContent,/Подключённый эмитент и список доступных стран/);assert.match(conditions.textContent,/Визуальный выбор здесь не открывает счёт/);assert.equal(all(conditions,node=>node.tagName==='LI').length,3);assert.equal(action(conditions,'checkout-unavailable'),undefined);assert.equal(action(host,'prepare-draft').disabled,false);
  assert.match(conditions.textContent,/этот Mini App не принимает платёж и не подтверждает выпуск карты/);assert.match(conditions.textContent,/Выпуск внутри Mini App не подключён/);
  const visibleNotes=host.children.filter(node=>node.tagName==='P').map(node=>node.textContent);assert.ok(visibleNotes.includes('Предзаказ оформляется на DeFiGuru. Цена и условия выпуска — на странице сервиса.'));assert.equal(visibleNotes.some(value=>value.includes('этот Mini App не принимает платёж')||value.includes('Выпуск внутри Mini App не подключён')),false,'full local issuance disclosure remains inside the native conditions, not repeated in the overview');
  assert.ok(host.children.indexOf(action(host,'open-cards-module'))<host.children.indexOf(conditions),'external handoff remains outside and before the collapsed terms');
  const options=all(host,node=>node.className==='app-services-finish-options')[0];assert.equal(options.getAttribute('role'),'group');assert.equal(options.getAttribute('aria-label'),'Вариант оформления');
  conditions.open=true;
  for(const name of ['Obsidian','Aurora','Ice','Gold','Lilac']){
    const key=name.toLowerCase(),choice=action(host,'card-'+key);assert.equal(choice.className,'app-services-finish-choice cards-'+key);assert.equal(choice.textContent,name);choice.fire('click');
    assert.equal(faces().length,1);assert.equal(faces()[0],face,'changing finish updates one existing preview');assert.equal(face.getAttribute('data-finish'),key);assert.match(face.getAttribute('aria-label'),new RegExp(name));assert.equal(all(face,node=>node.className==='app-services-card-finish')[0].textContent,name);assert.equal(conditions.open,true,'native disclosure state is preserved');
  }
  assert.equal(all(host,node=>node.tagName==='DETAILS')[0],conditions);assert.deepEqual(f.walletActions,[]);assert.equal(inputs(host).length,0);
  f.setLocale('en');f.view.open('cards');assert.equal(all(f.last().host,node=>node.tagName==='SUMMARY')[0].textContent,'Terms & limitations');f.view.dispose();
});

test('card face uses only the original local YLDX mark and fixed decorative DeFiGuru brain',()=>{
  const f=fixture();f.view.open('cards');const host=f.last().host;
  const check=()=>{const images=all(host,node=>node.tagName==='IMG');assert.equal(images.length,2);const image=images.find(node=>node.className==='app-services-brain'),logo=images.find(node=>node.className==='app-services-card-logo');assert.equal(image.src,'./defiguru-brain.webp');assert.equal(image.width,240);assert.equal(image.height,240);assert.equal(image.alt,'');assert.equal(image.getAttribute('aria-hidden'),'true');assert.equal(logo.src,'./mark.svg');assert.equal(logo.alt,'YLDX');const showcase=all(host,node=>node.className==='app-services-card-showcase')[0],face=all(showcase,node=>node.className==='app-services-card-face')[0];assert.ok(face.children.includes(image));assert.ok(face.children.includes(logo));assert.ok(host.children.indexOf(showcase)<host.children.indexOf(action(host,'open-cards-module')));assert.equal(inputs(host).length,0);};
  check();action(host,'card-aurora').fire('click');check();assert.deepEqual(f.walletActions,[]);assert.deepEqual(f.copied,[]);f.view.dispose();
});

test('cards preserve the existing fixed YLDX module link without auto-opening, buyer data or in-app payment',()=>{
  const f=fixture(),expected='https://defiguru.ai/services/wallet?brand=yldx#wallet-card-design';
  f.view.open('cards');const host=f.last().host;
  const assertLink=(label)=>{const link=action(host,'open-cards-module');assert.equal(link.tagName,'A');assert.equal(link.textContent,label);assert.equal(link.href,expected);assert.equal(link.target,'_blank');assert.equal(link.getAttribute('rel'),'noopener noreferrer');assert.equal(handlers(link),0,'navigation uses a plain explicit link, no scripted opening or checkout');assert.equal(inputs(host).length,0);assert.equal(action(host,'prepare-draft').disabled,false);return link;};
  let link=assertLink('Предзаказ на DeFiGuru ↗');
  assert.match(host.textContent,/Доступность, цена и условия проверяются там; этот Mini App не принимает платёж и не подтверждает выпуск карты/);
  assert.match(host.textContent,/актуальная доступность предложений здесь не проверена/);
  link.fire('click');assert.deepEqual(f.walletActions,[]);assert.deepEqual(f.copied,[]);
  action(host,'card-lilac').fire('click');assertLink('Предзаказ на DeFiGuru ↗');
  f.setLocale('en');f.view.open('cards');
  const english=f.last().host,englishLink=action(english,'open-cards-module');assert.equal(englishLink.textContent,'Preorder on DeFiGuru ↗');assert.equal(englishLink.href,expected);assert.equal(englishLink.getAttribute('rel'),'noopener noreferrer');assert.match(english.textContent,/does not accept payment or confirm card issuance/);assert.match(english.textContent,/current offer availability has not been verified here/);
  assert.equal(inputs(english).length,0);assert.equal(action(english,'prepare-draft').disabled,false);assert.deepEqual(f.walletActions,[]);assert.equal(f.timers.size,0);f.view.dispose();
});

test('Stars and Premium have local quantity, gift and duration choices without recipient identity or checkout',()=>{
  const f=fixture();f.view.open('stars');const host=f.last().host;
  action(host,'choice-500').fire('click');action(host,'choice-gift').fire('click');assert.match(live(host),/500 Stars.*В подарок/);assert.equal(inputs(host).length,0);
  action(host,'choice-premium').fire('click');action(host,'choice-12').fire('click');assert.match(live(host),/Premium.*12 мес.*В подарок/);assert.equal(action(host,'choice-12').getAttribute('aria-pressed'),'true');assert.equal(action(host,'prepare-draft').disabled,false);
  assert.match(host.textContent,/Крипто- и банковская оплата вместо Stars здесь не включены/);assert.deepEqual(f.walletActions,[]);
  f.view.open('premium');assert.match(live(f.last().host),/Premium.*3 мес/);f.view.open('telegram-goods');assert.equal(f.last().host.getAttribute('data-service-screen'),'stars');f.view.dispose();
});

test('Steam region selection stays a preference and never requests credentials or claims a credit',()=>{
  const f=fixture();f.view.open('steam');const host=f.last().host;action(host,'choice-KZ').fire('click');assert.equal(action(host,'choice-KZ').getAttribute('aria-pressed'),'true');assert.equal(inputs(host).length,0);assert.match(host.textContent,/не пополнение аккаунта/);assert.match(host.textContent,/Логин Steam, пароль и платёжные данные здесь не запрашиваются/);assert.equal(action(host,'prepare-draft').disabled,false);f.view.dispose();
});

test('sharing copies the public app URL only after a click and ignores closed-screen completion',async()=>{
  const f=fixture();f.view.open('referrals');assert.equal(f.copied.length,0);let finish;
  f.window.navigator.clipboard.writeText=value=>{f.copied.push(value);return new Promise(resolve=>{finish=resolve;});};
  const host=f.last().host,b=action(host,'copy-app');b.fire('click');assert.equal(b.disabled,true);assert.deepEqual(f.copied,['https://wallet.yldx.ai/miniapp.html']);
  f.last().close();const previous=live(host);finish();await Promise.resolve();await Promise.resolve();assert.equal(live(host),previous);assert.equal(handlers(host),0);
  f.window.navigator.clipboard.writeText=async value=>f.copied.push(value);f.view.open('referrals');action(f.last().host,'copy-app').fire('click');await Promise.resolve();await Promise.resolve();assert.match(live(f.last().host),/Ссылка скопирована/);assert.match(f.last().host.textContent,/без реферального кода/);f.view.dispose();
});

test('promo validates shape locally and never asserts acceptance, reward or stored identity',()=>{
  const f=fixture();f.view.open('promo');const host=f.last().host,input=inputs(host)[0];
  input.value='<script>';action(host,'check-promo').fire('click');assert.match(live(host),/от 3 до 32/);
  input.value='YLDX_2026';action(host,'check-promo').fire('click');assert.match(live(host),/код не применён/);assert.equal(action(host,'prepare-draft').disabled,false);
  f.last().close();f.view.open('promo');assert.equal(inputs(f.last().host)[0].value,'');f.view.dispose();
});

test('memory game enforces pairs, one outstanding mismatch, bounded moves and a real completion',()=>{
  const game=createLocalMemoryGame(()=>0.999999);
  assert.equal(game.snapshot().cards.every(card=>card.symbol===null),true);
  assert.equal(game.flip(0).cards[0].symbol,'◆');assert.equal(game.flip(0).moves,0);
  assert.equal(game.flip(4).matchedPairs,1);assert.equal(game.snapshot().moves,1);
  game.flip(1);const mismatch=game.flip(2);assert.equal(mismatch.busy,true);assert.equal(mismatch.moves,2);
  assert.deepEqual(game.flip(3),mismatch);assert.equal(game.hideMismatch().cards[1].symbol,null);
  for(const pair of [[1,5],[2,6],[3,7]])for(const index of pair)game.flip(index);
  assert.equal(game.snapshot().complete,true);assert.equal(game.snapshot().matchedPairs,4);assert.equal(game.snapshot().moves,5);assert.ok(Object.isFrozen(game.snapshot().cards));
  assert.equal(game.reset().complete,false);assert.equal(game.snapshot().moves,0);
  assert.throws(()=>game.flip(8),/INVALID_GAME_CARD/);assert.throws(()=>game.flip('0'),/INVALID_GAME_CARD/);assert.throws(()=>createLocalMemoryGame(()=>1),/INVALID_GAME_RANDOM/);assert.throws(()=>createLocalMemoryGame(null),/INVALID_GAME_RANDOM/);
});

test('Play opens the real DeFi School with local quiz state and closes without timers or money binding',()=>{
  const f=fixture();f.view.open('play');const host=f.last().host;
  const schoolAction=id=>all(host,node=>node.getAttribute('data-school-action')===id)[0];
  assert.equal(f.last().options.title,'DeFi School');assert.match(host.textContent,/30 уровней/);assert.match(host.textContent,/Без денег, ставок, призов/);
  schoolAction('start').fire('click');assert.ok(schoolAction('answer-1'));schoolAction('answer-1').fire('click');assert.match(host.textContent,/Верно/);assert.equal(schoolAction('answer-1').disabled,true);schoolAction('next').fire('click');assert.match(host.textContent,/Уровень 2 из 30/);assert.equal(f.timers.size,0);
  assert.equal(f.view.handleBack(),true);assert.equal(f.last().closed,true);assert.equal(handlers(host),0);assert.deepEqual(f.walletActions,[]);f.view.open('play');assert.ok(all(f.last().host,node=>node.getAttribute('data-school-action')==='start')[0]);f.view.dispose();
});

test('disposing removes all navigation and screen handlers, and deferred wallet actions cannot run',()=>{
  const f=fixture();f.view.open('onchain');const host=f.last().host,send=action(host,'send'),oldTiles=tiles(f.container);
  assert.ok(handlers(host)>0);f.view.dispose();f.view.dispose();assert.equal(handlers(host),0);assert.equal(f.container.children.length,0);assert.equal(oldTiles.every(node=>handlers(node)===0),true);send.fire('click');assert.deepEqual(f.walletActions,[]);assert.equal(f.view.open('cards'),false);
  assert.doesNotThrow(()=>mountAppServices().dispose());assert.equal(mountAppServices().open('cards'),false);
});


test('all service and workflow copy has complete four-locale keys and safe dynamic labels',()=>{
  const locales=['en','it','es','ru'];
  for(const copy of [APP_SERVICE_COPY,APP_SERVICE_WORKFLOW_COPY])for(const locale of locales){
    assert.deepEqual(Object.keys(copy[locale]).sort(),Object.keys(copy.en).sort());assert.ok(Object.isFrozen(copy[locale]));
    for(const [key,value]of Object.entries(copy[locale])){
      assert.equal(typeof value,typeof copy.en[key]);
      const output=typeof value==='function'?value(key==='visibleCard'?'◆':3,2):Array.isArray(value)?value.join(' '):value;
      assert.equal(typeof output,'string');assert.ok(output.length>0);assert.equal(output.includes('undefined'),false);
      if(locale!=='ru')assert.equal(/[А-Яа-яЁё]/.test(output),false,key+' must not fall through to Russian');
      if(Array.isArray(value))assert.equal(value.length,copy.en[key].length);
    }
  }
  for(const entry of APP_SERVICE_SCREENS)for(const locale of locales){assert.ok(entry.title[locale]);assert.ok(entry.detail[locale]);}
});

test('Italian and Spanish country search matches localized names and retains exact code and coverage boundaries',()=>{
  for(const [locale,query,code,name]of [['it','Turchia','TR','Turchia'],['es','Turquía','TR','Turquía'],['it','Germania','DE','Germania'],['es','Alemania','DE','Alemania']]){
    const rows=searchESimCountries({query,locale});assert.deepEqual(rows.map(row=>row.code),[code]);assert.equal(rows[0].name,name);assert.equal(rows[0].coverage,'UNCONFIRMED');
  }
  for(const locale of ['en','it','es','ru']){const rows=searchESimCountries({locale});assert.equal(rows.length,30);assert.equal(new Set(rows.map(row=>row.code)).size,30);assert.ok(rows.every(row=>row.name));}
  assert.equal(searchESimCountries({query:'DE'})[0].name,'Germany','fresh country picker is English');
});

test('four locales translate all reachable screens, digital durations, card terms and Steam regions',()=>{
  const expected={en:['Services','Preorder on DeFiGuru ↗','Terms & limitations','12 months','Kazakhstan'],it:['Servizi','Preordina su DeFiGuru ↗','Condizioni e limitazioni','12 mesi','Kazakistan'],es:['Servicios','Reservar en DeFiGuru ↗','Condiciones y limitaciones','12 meses','Kazajistán'],ru:['Сервисы','Предзаказ на DeFiGuru ↗','Условия и ограничения','12 мес.','Казахстан']};
  for(const [locale,labels]of Object.entries(expected)){
    const f=fixture(locale);assert.equal(all(f.container,node=>node.tagName==='H2')[0].textContent,labels[0]);
    for(const entry of APP_SERVICE_SCREENS){f.view.open(entry.id);const fiat=['sbp','bank-topup','qr','bank-withdraw'].includes(entry.id);assert.equal(f.last().options.title,fiat?APP_SERVICE_COPY[locale].payments:entry.title[locale]);assert.equal(f.last().host.textContent.includes('undefined'),false);if(locale!=='ru')assert.equal(/[А-Яа-яЁё]/.test(f.last().host.textContent),false,entry.id+' '+locale);}
    f.view.open('cards');assert.equal(action(f.last().host,'open-cards-module').textContent,labels[1]);assert.equal(all(f.last().host,node=>node.tagName==='SUMMARY')[0].textContent,labels[2]);
    f.view.open('premium');action(f.last().host,'choice-12').fire('click');assert.ok(live(f.last().host).includes(labels[3]));
    f.view.open('steam');assert.equal(action(f.last().host,'choice-KZ').textContent,labels[4]);f.view.dispose();
  }
  const f=fixture('unsupported');assert.equal(all(f.container,node=>node.tagName==='H2')[0].textContent,'Services');f.view.open('cards');assert.equal(f.last().options.title,'Cards');
  const fresh=new Element(),view=mountAppServices({document:f.document,window:f.window,container:fresh,showSheet(){}});assert.equal(all(fresh,node=>node.tagName==='H2')[0].textContent,'Services');view.dispose();f.view.dispose();
});

test('payment route changes show the exact selected scenario without changing provider authority',()=>{
  for(const locale of ['en','it','es','ru']){
    const f=fixture(locale);f.view.open('sbp');const sheet=f.last();assert.equal(sheet.options.title,APP_SERVICE_COPY[locale].payments);
    for(const id of ['bank-withdraw','bank-topup','qr','sbp']){
      action(sheet.host,'choice-'+id).fire('click');
      const headings=all(sheet.host,node=>node.className==='app-services-detail-title');assert.equal(headings.length,1);assert.equal(headings[0].textContent,APP_SERVICE_SCREENS.find(entry=>entry.id===id).title[locale]);
      assert.equal(all(sheet.host,node=>node.getAttribute('data-service-action')==='prepare-draft').length,1);assert.equal(all(sheet.host,node=>node.tagName==='INPUT').length,0);assert.deepEqual(f.walletActions,[]);
      assert.ok(sheet.host.textContent.includes(APP_SERVICE_COPY[locale].fiatRequired));assert.equal(action(sheet.host,'checkout-unavailable'),undefined);
    }
    f.view.dispose();
  }
});

test('destination overview leads with a short localized question and keeps plan and coverage limits visible',()=>{
  for(const locale of ['en','it','es','ru']){
    const f=fixture(locale);f.view.open('esim');const host=f.last().host,c=APP_SERVICE_COPY[locale],hero=all(host,node=>node.className==='app-services-detail-hero')[0];
    assert.ok(hero.textContent.includes(c.esimIntro));assert.equal(hero.textContent.includes(c.countriesNote),false);assert.ok(host.textContent.includes(c.esimAction));assert.ok(host.textContent.includes(c.countriesNote));
    action(host,'country-IT').fire('click');assert.ok(host.textContent.includes(c.coverage));assert.ok(host.textContent.includes(c.esimAction));for(const requirement of c.esimRequired)assert.ok(host.textContent.includes(requirement));
    assert.equal(inputs(host).length,0);assert.deepEqual(f.walletActions,[]);f.view.dispose();
  }
});

test('VPN remains an internal service and delegates to the single native product cabinet without external navigation',()=>{
  const opened=[],f=fixture('en',id=>opened.push(id));assert.ok(action(f.container,'open-vpn'));assert.equal(f.view.open('vpn'),true);assert.deepEqual(opened,['vpn']);assert.equal(f.sheets.length,0);assert.deepEqual(f.walletActions,[]);f.view.dispose();assert.equal(f.view.open('vpn'),false);assert.deepEqual(opened,['vpn']);
  for(const locale of ['en','it','es','ru']){const local=fixture(locale);local.view.open('vpn');const host=local.last().host;assert.equal(all(host,node=>node.tagName==='A'||node.tagName==='INPUT').length,0);assert.ok(action(host,'check-vpn-api'));action(host,'check-vpn-api').fire('click');assert.equal(all(host,node=>node.getAttribute('data-api-state')==='API_NOT_CONFIGURED').length,1);assert.ok(live(host));assert.deepEqual(local.walletActions,[]);local.view.dispose();}
});
