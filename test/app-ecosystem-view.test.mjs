// SPDX-License-Identifier: Apache-2.0
// Native product screens with a minimal DOM; no external platform is contacted.
import test from 'node:test';
import assert from 'node:assert/strict';
import {APP_ECOSYSTEM_PRODUCTS,APP_ECOSYSTEM_COPY,mountAppEcosystem} from '../web/app-ecosystem-view.mjs';

class Element{
  constructor(tag,doc){this.tagName=tag.toUpperCase();this.doc=doc;this.children=[];this.attributes=new Map();this.listeners=new Map();this._text='';this.className='';this.hidden=false;this.disabled=false;}
  set textContent(value){this._text=String(value);this.children=[];}
  get textContent(){return this._text+this.children.map(item=>item.textContent).join('');}
  set innerHTML(_){assert.fail('Only safe native DOM text may be used.');}
  setAttribute(name,value){this.attributes.set(name,String(value));}
  getAttribute(name){return this.attributes.get(name)??null;}
  append(...children){for(const child of children)this.appendChild(child);}
  appendChild(child){this.children.push(child);child.parent=this;return child;}
  replaceChildren(...children){this.children=[];this._text='';for(const item of children)this.appendChild(item);}
  addEventListener(type,fn){if(!this.listeners.has(type))this.listeners.set(type,new Set());this.listeners.get(type).add(fn);}
  removeEventListener(type,fn){this.listeners.get(type)?.delete(fn);}
  fire(type,extra={}){
    const event={type,target:this,defaultPrevented:false,stopped:false,preventDefault(){this.defaultPrevented=true;},stopPropagation(){this.stopped=true;},...extra};
    for(const fn of [...this.listeners.get(type)??[]])fn(event);return event;
  }
  focus(){this.doc.activeElement=this;}
}
const all=root=>[root,...root.children.flatMap(all)];
const action=(root,id)=>all(root).find(item=>item.getAttribute('data-product-action')===id);
const byRole=(root,role)=>all(root).filter(item=>item.getAttribute('role')===role);
const handlers=root=>[...root.listeners.values()].reduce((sum,list)=>sum+list.size,0)+root.children.reduce((sum,child)=>sum+handlers(child),0);
function fixture(locale='ru'){
  const created=[],back=[],opened=[];
  const doc={activeElement:null,createElement(tag){assert.ok(!['form','iframe','script','input'].includes(tag),'No external account or embedded checkout');const item=new Element(tag,doc);created.push(item);return item;}};
  Object.defineProperty(doc,'cookie',{get:()=>assert.fail('No account cookies')});
  const win={};for(const key of ['fetch','open','localStorage','sessionStorage','location'])Object.defineProperty(win,key,{get:()=>assert.fail('No ambient platform capability: '+key)});
  const trigger=new Element('button',doc),container=new Element('section',doc);container.hidden=true;container.className='existing';trigger.focus();
  const view=mountAppEcosystem({document:doc,window:win,container,locale,onBack(){back.push('home');trigger.focus();},onOpenService:id=>opened.push(id)});
  return {doc,win,container,created,back,opened,trigger,view};
}

test('all six products open internal native overviews in the exact requested order without auto-navigation',()=>{
  const ids=['alpha','white-label','trading','prediction','terrasim','vpn'];
  assert.deepEqual(APP_ECOSYSTEM_PRODUCTS.map(item=>item.id),ids);assert.ok(Object.isFrozen(APP_ECOSYSTEM_PRODUCTS));
  const f=fixture();assert.equal(f.view.isOpen(),false);assert.equal(f.container.hidden,true);assert.equal(f.created.length,0);
  for(const id of ids){
    assert.equal(f.view.open(id),true);assert.equal(f.view.isOpen(),true);assert.equal(f.container.hidden,false);
    assert.equal(f.container.children[0].getAttribute('data-product'),id);
    assert.equal(f.container.children[0].getAttribute('data-account-state'),'PRODUCT_ACCOUNT_API_NOT_CONNECTED');
    assert.equal(all(f.container).filter(item=>item.tagName==='H1').length,1);assert.equal(f.doc.activeElement.tagName,'H1');
    assert.equal(all(f.container).some(item=>item.tagName==='A'),false,'First screen is native content, not an external ad destination');
    assert.equal(byRole(f.container,'tab').length,3);assert.match(f.container.textContent,/Кабинет не подключён/);
  }
  assert.equal(f.view.open('unknown'),false);assert.equal(f.view.open('__proto__'),false);assert.deepEqual(f.opened,[]);assert.deepEqual(f.back,[]);
  assert.equal(f.container.className,'existing app-product');f.view.dispose();
});

test('overview capabilities and connection buttons open real panels with distinct content and access boundaries',()=>{
  const f=fixture();
  const evidence={alpha:/уже есть своя клиентская книга/, 'white-label':/tenant, клиентская книга, кошельки/,trading:/не становится вашей доходностью/,prediction:/Ставки, ордера и позиции здесь не создаются/,terrasim:/право собственности и подтверждённая выплата/,vpn:/не активирует подписки/};
  for(const product of APP_ECOSYSTEM_PRODUCTS){
    f.view.open(product.id);const overview=f.container.textContent;
    action(f.container,'capabilities').fire('click');assert.match(f.container.textContent,evidence[product.id]);assert.notEqual(f.container.textContent,overview);
    assert.equal(action(f.container,'tab-capabilities').getAttribute('aria-selected'),'true');
    action(f.container,'connection').fire('click');assert.equal(action(f.container,'tab-connection').getAttribute('aria-selected'),'true');
    const list=all(f.container).find(item=>item.className==='app-product-requirements');assert.equal(list.children.length,4);
    assert.match(f.container.textContent,/Что требуется для подключения/);assert.match(f.container.textContent,evidence[product.id]);
    action(f.container,'tab-overview').fire('click');assert.equal(f.container.textContent,overview);
  }
  f.view.dispose();
});

test('connection readiness and retry are explicit local outcomes and never invent balances, sessions or a completed account',()=>{
  const f=fixture();f.view.open('alpha');action(f.container,'connection').fire('click');
  let state=byRole(f.container,'status')[0];assert.match(state.textContent,/API кабинета не подключён/);
  action(f.container,'check-api').fire('click');assert.match(state.textContent,/Запрос к платформе не отправлялся/);assert.match(state.textContent,/данные аккаунта не загружены/);
  assert.equal(state.getAttribute('data-api-state'),'API_NOT_CONFIGURED');assert.equal(action(f.container,'check-api').textContent,'Проверить ещё раз');
  const before=state.textContent;action(f.container,'check-api').fire('click');assert.equal(state.textContent,before);
  assert.equal(all(f.container).some(item=>item.tagName==='INPUT'||item.tagName==='FORM'||item.tagName==='IFRAME'),false);
  assert.equal(/\b0(?:\.00)?\s*(?:USD|USDT|TON)|0%|Аккаунт создан|Успешно подключено/.test(f.container.textContent),false);
  assert.deepEqual(f.opened,[]);f.view.dispose();
});

test('full-platform handoffs are fixed explicit safe links with no account, key or launch-data parameters',()=>{
  const urls=['https://alpha.yldx.ai/','https://defiguru.ai/white-label','https://defiguru.ai/departments/trading','https://defiguru.ai/departments/prediction','https://yldx.ai/terravault','https://t.me/DeFiGuru_VPN_bot?startapp'];
  const f=fixture('en');
  for(const [index,entry] of APP_ECOSYSTEM_PRODUCTS.entries()){
    f.view.open(entry.id);action(f.container,'connection').fire('click');const link=action(f.container,'open-platform');
    if(entry.id==='vpn'){assert.equal(link,undefined);assert.equal(entry.url,urls[index]);assert.equal(all(f.container).some(item=>item.tagName==='A'),false);continue;}
    assert.equal(link.tagName,'A');assert.equal(link.href,urls[index]);assert.equal(link.target,'_blank');assert.equal(link.getAttribute('rel'),'noopener noreferrer');assert.equal(link.getAttribute('referrerpolicy'),'no-referrer');
    assert.equal(handlers(link),0);assert.equal(new URL(link.href).search,'');assert.equal(new URL(link.href).hash,'');
    assert.match(f.container.textContent,/separate website/);assert.equal(all(f.container).filter(item=>item.tagName==='A').length,1);
  }
  f.view.dispose();
});

test('keyboard tabs use a single roving focus target, correct ARIA binding and arrow/home/end navigation',()=>{
  const f=fixture();f.view.open('trading');
  const keys=[['ArrowRight','capabilities'],['End','connection'],['Home','overview'],['ArrowLeft','connection'],['ArrowRight','overview']];
  for(const [key,expected] of keys){
    const active=byRole(f.container,'tab').find(item=>item.getAttribute('aria-selected')==='true');const event=active.fire('keydown',{key});
    assert.equal(event.defaultPrevented,true);assert.equal(event.stopped,true);
    const tabs=byRole(f.container,'tab'),selected=tabs.find(item=>item.getAttribute('aria-selected')==='true');
    assert.equal(selected.getAttribute('data-product-tab'),expected);assert.equal(tabs.filter(item=>item.getAttribute('tabindex')==='0').length,1);
    assert.equal(f.doc.activeElement,selected);assert.equal(byRole(f.container,'tabpanel')[0].getAttribute('aria-labelledby'),selected.id);
  }
  const event=f.doc.activeElement.fire('keydown',{key:'PageDown'});assert.equal(event.defaultPrevented,false);f.view.dispose();
});

test('back and Escape invoke the shell once, while close is silent and leaves trigger-focus restoration to the shell',()=>{
  const f=fixture();f.view.open('alpha');action(f.container,'back').fire('click');
  assert.equal(f.view.isOpen(),false);assert.equal(f.container.hidden,true);assert.equal(f.container.children.length,0);assert.deepEqual(f.back,['home']);assert.equal(f.doc.activeElement,f.trigger);
  assert.equal(f.view.handleBack(),false);assert.deepEqual(f.back,['home']);
  f.view.open('white-label');assert.equal(f.view.close(),true);assert.deepEqual(f.back,['home']);assert.equal(f.view.close(),false);
  f.view.open('prediction');const event=f.container.fire('keydown',{key:'Escape'});assert.equal(event.defaultPrevented,true);assert.equal(event.stopped,true);assert.deepEqual(f.back,['home','home']);assert.equal(f.doc.activeElement,f.trigger);
  f.view.dispose();
});

test('locale updates preserve product, selected panel and local readiness outcome without identity or storage',()=>{
  const f=fixture();f.view.open('alpha');action(f.container,'connection').fire('click');action(f.container,'check-api').fire('click');
  assert.equal(f.view.setLocale('en'),true);assert.equal(f.container.children[0].getAttribute('data-product'),'alpha');assert.equal(action(f.container,'tab-connection').getAttribute('aria-selected'),'true');
  assert.match(f.container.textContent,/Local check: the account API is not configured/);assert.match(f.container.textContent,/Alpha already has its own client book/);assert.equal(action(f.container,'check-api').textContent,'Check again');
  assert.equal(byRole(f.container,'status')[0].getAttribute('data-api-state'),'API_NOT_CONFIGURED');
  action(f.container,'tab-capabilities').fire('click');assert.equal(f.view.setLocale('ru'),true);assert.equal(f.doc.activeElement,action(f.container,'tab-capabilities'));assert.match(f.container.textContent,/своя клиентская книга/);
  f.view.dispose();
});

test('only original local mage and existing atlas slots are used as decorative visual assets',()=>{
  const f=fixture();f.view.open('alpha');const image=all(f.container).find(item=>item.tagName==='IMG');
  assert.equal(image.src,'./defiguru-strategist.webp');assert.equal(image.alt,'');assert.equal(image.width,900);assert.equal(image.height,900);assert.equal(image.getAttribute('aria-hidden'),'true');
  for(const id of ['white-label','trading','prediction','terrasim','vpn']){
    f.view.open(id);assert.equal(all(f.container).some(item=>item.tagName==='IMG'),false);
    const art=all(f.container).find(item=>item.className==='app-product-art app-product-art-sprite');assert.equal(art.getAttribute('data-art'),id);assert.equal(art.getAttribute('aria-hidden'),'true');
  }
  f.view.dispose();
});

test('rerender, product switching, close and disposal remove all detached handlers and prevent stale actions',()=>{
  const f=fixture();f.view.open('alpha');const oldPage=f.container.children[0],oldConnection=action(f.container,'connection');
  f.view.open('trading');assert.equal(handlers(oldPage),0);oldConnection.fire('click');assert.equal(f.container.children[0].getAttribute('data-product'),'trading');
  action(f.container,'connection').fire('click');const oldCheck=action(f.container,'check-api'),oldNotice=byRole(f.container,'status')[0],before=oldNotice.textContent;
  f.view.close();oldCheck.fire('click');assert.equal(oldNotice.textContent,before);assert.equal(handlers(oldCheck),0);assert.equal(handlers(f.container),0);
  f.view.open('terrasim');const detached=f.container.children[0];f.view.dispose();f.view.dispose();assert.equal(handlers(detached),0);assert.equal(handlers(f.container),0);assert.equal(f.container.children.length,0);
  assert.equal(f.view.open('alpha'),false);assert.equal(f.view.setLocale('en'),false);assert.equal(f.view.handleBack(),false);assert.equal(f.view.isOpen(),false);assert.deepEqual(f.back,[]);
});

test('missing DOM capability returns a safe inert controller without side effects',()=>{
  const view=mountAppEcosystem();assert.equal(view.open('alpha'),false);assert.equal(view.isOpen(),false);assert.equal(view.setLocale('en'),false);assert.equal(view.close(),false);assert.equal(view.handleBack(),false);view.dispose();
});


test('all six products and three panels have complete English Italian Spanish Russian copy with English fallback',()=>{
  const locales=['en','it','es','ru'];
  for(const locale of locales){
    assert.deepEqual(Object.keys(APP_ECOSYSTEM_COPY[locale]).sort(),Object.keys(APP_ECOSYSTEM_COPY.en).sort());
    for(const entry of APP_ECOSYSTEM_PRODUCTS){
      for(const field of ['tagline','intro','capabilities','boundary','requirements']){assert.deepEqual(Object.keys(entry[field]).sort(),[...locales].sort());assert.ok(entry[field][locale]);if(Array.isArray(entry[field][locale]))assert.equal(entry[field][locale].length,entry[field].en.length);}
      for(const feature of entry.features)for(const field of ['title','body'])assert.deepEqual(Object.keys(feature[field]).sort(),[...locales].sort());
      const f=fixture(locale);f.view.open(entry.id);
      for(const tab of ['overview','capabilities','connection']){action(f.container,'tab-'+tab).fire('click');assert.equal(action(f.container,'tab-'+tab).textContent,APP_ECOSYSTEM_COPY[locale][tab]);assert.equal(f.container.textContent.includes('undefined'),false);if(locale!=='ru')assert.equal(/[А-Яа-яЁё]/.test(f.container.textContent),false,locale+' '+entry.id+' '+tab);}
      action(f.container,'check-api').fire('click');assert.ok(f.container.textContent.includes(APP_ECOSYSTEM_COPY[locale].checked));assert.equal(byRole(f.container,'status')[0].getAttribute('data-api-state'),'API_NOT_CONFIGURED');f.view.dispose();
    }
  }
  const f=fixture('unknown');f.view.open('alpha');assert.equal(action(f.container,'tab-overview').textContent,'Overview');f.view.setLocale('ru');assert.equal(action(f.container,'tab-overview').textContent,'Обзор');f.view.setLocale('__proto__');assert.equal(action(f.container,'tab-overview').textContent,'Overview');f.view.dispose();
});

test('VPN is a native cabinet with working API readiness and no external bot redirect or fabricated configuration',()=>{
  const f=fixture('en');f.view.open('vpn');assert.equal(all(f.container).some(item=>item.tagName==='A'),false);action(f.container,'capabilities').fire('click');assert.match(f.container.textContent,/Plan, location and protocol selection require the service catalogue/);action(f.container,'connection').fire('click');assert.equal(action(f.container,'open-platform'),undefined);assert.equal(all(f.container).some(item=>item.tagName==='A'),false);action(f.container,'check-api').fire('click');assert.equal(byRole(f.container,'status')[0].getAttribute('data-api-state'),'API_NOT_CONFIGURED');assert.match(f.container.textContent,/does not establish whether the existing VPN service is available/);assert.deepEqual(f.opened,[]);f.view.dispose();
});


test('VPN public plans mount inside the native product with inner Back locale refresh and child cleanup',()=>{
  const f=fixture('en');f.view.open('vpn');action(f.container,'vpn-plans').fire('click');
  const childAction=id=>all(f.container).find(node=>node.getAttribute('data-vpn-action')===id);
  assert.ok(childAction('load'));assert.equal(all(f.container).some(node=>node.tagName==='A'),false);assert.equal(all(f.container).find(node=>node.getAttribute('data-vpn-state')).getAttribute('data-vpn-state'),'idle');assert.deepEqual(f.back,[]);
  f.view.setLocale('it');assert.equal(childAction('load').textContent,'Carica piani aggiornati');const oldChild=f.container.children[0],oldLoad=childAction('load');
  assert.equal(f.view.handleBack(),true);assert.equal(handlers(oldChild),0);assert.ok(action(f.container,'vpn-plans'));assert.deepEqual(f.back,[]);oldLoad.fire('click');assert.ok(action(f.container,'vpn-plans'));
  action(f.container,'vpn-plans').fire('click');const second=f.container.children[0];f.view.open('alpha');assert.equal(handlers(second),0);assert.equal(f.container.children[0].getAttribute('data-product'),'alpha');f.view.open('vpn');action(f.container,'vpn-plans').fire('click');const third=f.container.children[0];f.view.close();assert.equal(handlers(third),0);assert.equal(f.container.hidden,true);assert.deepEqual(f.back,[]);f.view.dispose();
});
