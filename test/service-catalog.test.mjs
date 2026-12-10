// SPDX-License-Identifier: Apache-2.0
// Catalogue UI only. No account, payment, provider or external network requests.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {SERVICE_CATEGORIES,SERVICE_CATALOG,catalogAvailability,filterServices,mountServiceCatalog} from '../web/service-catalog.mjs';

const ids=rows=>rows.map(row=>row.id);

test('all six catalogue families have explicit unavailable bindings and useful bilingual details',()=>{
  assert.deepEqual(ids(SERVICE_CATALOG),['cards','fiat','esim','telegram-goods','steam','referrals']);
  assert.equal(new Set(ids(SERVICE_CATALOG)).size,6);
  for(const entry of SERVICE_CATALOG){
    assert.equal(entry.binding,'UNCONFIGURED');assert.equal(catalogAvailability(entry.id).available,false);assert.equal(catalogAvailability(entry.id).providerId,null);
    for(const language of ['ru','en']){
      assert.ok(entry[language].title);assert.ok(entry[language].description);
      assert.equal(entry[language].planned.length,2);assert.equal(entry[language].gates.length,2);
      assert.ok(Object.isFrozen(entry[language].gates));
    }
  }
  assert.equal(catalogAvailability('cards').reason,'NOT_CONFIGURED');
  assert.equal(catalogAvailability('referrals').reason,'RULES_NOT_CONFIGURED');
  assert.throws(()=>catalogAvailability('unknown'),{message:'UNKNOWN_CATALOG_SERVICE'});
});

test('search understands Russian and English, compatibility forms and all query terms',()=>{
  for(const query of ['СБП','sbp',' QR ','рубли'])assert.deepEqual(ids(filterServices({query})),['fiat']);
  for(const query of ['Stars','звёзды','ЗВЕЗДЫ','премиум'])assert.deepEqual(ids(filterServices({query})),['telegram-goods']);
  for(const query of ['Steam','Ｓｔｅａｍ','игровой'])assert.deepEqual(ids(filterServices({query})),['steam']);
  assert.deepEqual(ids(filterServices({query:'esim страна'})),['esim']);
  assert.deepEqual(ids(filterServices({query:'steam esim'})),[]);
  assert.deepEqual(ids(filterServices({query:'<img src=x onerror=alert(1)>'})),[]);
  assert.equal(filterServices({query:' \t\n'}).length,6);
});

test('category and search filters combine without changing availability or catalogue definitions',()=>{
  assert.deepEqual(SERVICE_CATEGORIES,['all','payments','travel','digital','extras']);
  assert.deepEqual(ids(filterServices({category:'payments'})),['cards','fiat']);
  assert.deepEqual(ids(filterServices({category:'travel'})),['esim']);
  assert.deepEqual(ids(filterServices({category:'digital'})),['telegram-goods','steam']);
  assert.deepEqual(ids(filterServices({category:'extras'})),['referrals']);
  assert.deepEqual(ids(filterServices({category:'payments',query:'esim'})),[]);
  assert.deepEqual(ids(filterServices({category:'digital',query:'steam'})),['steam']);
  assert.throws(()=>filterServices({category:'__proto__'}),{message:'INVALID_CATALOG_CATEGORY'});
  assert.throws(()=>filterServices({query:'a'.repeat(121)}),{message:'INVALID_CATALOG_QUERY'});
  assert.throws(()=>filterServices({query:null}),{message:'INVALID_CATALOG_QUERY'});
  assert.equal(SERVICE_CATALOG.length,6);assert.ok(Object.isFrozen(filterServices()));
});

class Element{
  constructor(attributes={}){this.attributes={...attributes};this.listeners=new Map();this.hidden=false;this.value='';this.textContent='';this.children=[];this.open=false;this.focused=false;}
  getAttribute(name){return this.attributes[name]??null;}
  setAttribute(name,value){this.attributes[name]=String(value);}
  addEventListener(type,fn){if(!this.listeners.has(type))this.listeners.set(type,new Set());this.listeners.get(type).add(fn);}
  removeEventListener(type,fn){this.listeners.get(type)?.delete(fn);}
  fire(type){for(const handler of [...(this.listeners.get(type)??[])])handler({type,target:this});}
  focus(){this.focused=true;}
  replaceChildren(...children){this.children=children;}
  querySelector(selector){return this.parts?.[selector]??null;}
}
function fixture(){
  const elements=new Map(['service-search','service-count','service-empty','service-language','service-clear','service-controls'].map(id=>[id,new Element()]));
  elements.get('service-controls').hidden=true;elements.get('service-language').hidden=true;
  const categories=SERVICE_CATEGORIES.map(value=>new Element({'data-service-category':value}));
  const copies=['headline','searchLabel','planned','gates','privacy','wallet','portfolio','privacyLink','clear','empty'].map(value=>new Element({'data-service-copy':value}));
  const cards=SERVICE_CATALOG.map(entry=>{
    const card=new Element({'data-service-id':entry.id});card.parts={};
    for(const selector of ['[data-service-title]','[data-service-description]','[data-service-status]','[data-service-planned]','[data-service-gates]'])card.parts[selector]=new Element();return card;
  });
  const doc={documentElement:{lang:'ru'},title:'',getElementById:id=>elements.get(id)??null,createElement:name=>{assert.equal(name,'li');return new Element();},querySelectorAll:selector=>{
    if(selector==='[data-service-category]')return categories;if(selector==='[data-service-id]')return cards;if(selector==='[data-service-copy]')return copies;throw new Error('Unsupported DOM read: '+selector);
  }};
  Object.defineProperty(doc,'cookie',{get:()=>{throw new Error('No cookie access allowed.');}});
  return {doc,elements,categories,copies,cards,visible:()=>cards.filter(card=>!card.hidden).map(card=>card.getAttribute('data-service-id'))};
}

test('UI search, category buttons, live count, empty state and reset perform real local navigation',()=>{
  const f=fixture(),dispose=mountServiceCatalog({document:f.doc});
  assert.equal(f.elements.get('service-controls').hidden,false);assert.equal(f.elements.get('service-language').hidden,false);
  assert.equal(f.visible().length,6);assert.equal(f.elements.get('service-empty').hidden,true);
  assert.equal(f.elements.get('service-count').textContent,'Показано 6 из 6. Поставщики не подключены.');
  f.cards[2].open=true;
  f.elements.get('service-search').value='ESIM';f.elements.get('service-search').fire('input');assert.deepEqual(f.visible(),['esim']);assert.equal(f.cards[2].open,true,'native details disclosure is preserved');
  f.categories[1].fire('click');assert.deepEqual(f.visible(),[]);assert.equal(f.elements.get('service-empty').hidden,false);assert.equal(f.categories[1].getAttribute('aria-pressed'),'true');
  assert.equal(f.elements.get('service-count').textContent,'Показано 0 из 6. Поставщики не подключены.');
  f.elements.get('service-clear').fire('click');assert.equal(f.elements.get('service-search').value,'');assert.equal(f.visible().length,6);assert.equal(f.elements.get('service-search').focused,true);
  assert.equal(f.categories[0].getAttribute('aria-pressed'),'true');assert.equal(f.categories[1].getAttribute('aria-pressed'),'false');assert.equal(f.cards[2].open,true);
  for(const card of f.cards)assert.notEqual(card.getAttribute('data-availability'),'AVAILABLE');
  dispose();
});

test('language changes labels/details without changing search, disclosure, filters or provider gates',()=>{
  const f=fixture(),dispose=mountServiceCatalog({document:f.doc});
  f.categories[3].fire('click');f.elements.get('service-search').value='steam';f.elements.get('service-search').fire('input');f.cards[4].open=true;
  f.elements.get('service-language').fire('click');
  assert.equal(f.doc.documentElement.lang,'en');assert.equal(f.doc.title,'Services · YLDX Wallet');assert.equal(f.elements.get('service-language').textContent,'RU');
  assert.equal(f.elements.get('service-language').getAttribute('aria-label'),'Переключить язык на русский');
  assert.deepEqual(f.visible(),['steam']);assert.equal(f.elements.get('service-search').value,'steam');assert.equal(f.categories[3].getAttribute('aria-pressed'),'true');assert.equal(f.cards[4].open,true);
  assert.equal(f.cards[4].parts['[data-service-title]'].textContent,'Steam top-up');assert.equal(f.cards[4].parts['[data-service-status]'].textContent,'Not connected');
  assert.match(f.cards[4].parts['[data-service-gates]'].children[1].textContent,/Stars/);
  assert.equal(f.elements.get('service-count').textContent,'1 of 6 shown. Providers are not connected.');
  f.elements.get('service-language').fire('click');assert.equal(f.doc.documentElement.lang,'ru');assert.equal(f.cards[4].parts['[data-service-title]'].textContent,'Пополнение Steam');assert.deepEqual(f.visible(),['steam']);dispose();
});

test('cleanup removes handlers and malformed DOM service/category attributes cannot expose hidden checkout',()=>{
  const f=fixture(),extra=new Element({'data-service-id':'unexpected'});f.cards.push(extra);
  const badCategory=new Element({'data-service-category':'__proto__'});f.categories.push(badCategory);
  const dispose=mountServiceCatalog({document:f.doc});assert.equal(extra.hidden,true);
  badCategory.fire('click');assert.deepEqual(f.visible(),ids(SERVICE_CATALOG));
  dispose();dispose();
  f.elements.get('service-search').value='steam';f.elements.get('service-search').fire('input');assert.deepEqual(f.visible(),ids(SERVICE_CATALOG));
  f.elements.get('service-language').fire('click');assert.equal(f.doc.documentElement.lang,'ru');
  assert.doesNotThrow(()=>mountServiceCatalog()());
});

test('static fallback has six native disclosures and only same-origin navigation, with no checkout form',async()=>{
  const html=await readFile(new URL('../web/services.html',import.meta.url),'utf8');
  assert.equal((html.match(/<details\b/g)??[]).length,6);assert.equal((html.match(/<summary>/g)??[]).length,6);
  for(const service of SERVICE_CATALOG)assert.ok(html.includes('data-service-id="'+service.id+'"'));
  assert.equal((html.match(/data-service-status>Не подключено/g)??[]).length,6);
  assert.ok(html.includes('id="service-controls"'));assert.ok(html.includes('aria-live="polite"'));assert.ok(html.includes('aria-pressed="true"'));
  assert.equal((html.match(/<input\b/g)??[]).length,1);assert.ok(html.includes('type="search"'));assert.equal(/<form\b/.test(html),false);
  const hrefs=[...html.matchAll(/href="([^"]+)"/g)].map(match=>match[1]);
  for(const href of hrefs)assert.ok(href.startsWith('./')||href.startsWith('#'),'same-origin href: '+href);
  for(const href of ['./ton-wallet.html','./miniapp.html','./privacy.html'])assert.ok(hrefs.includes(href));
  assert.equal(/\b(?:src|href)="https?:/.test(html),false,'no SDK, analytics, fonts or external provider calls');
});
