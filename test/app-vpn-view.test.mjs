// SPDX-License-Identifier: Apache-2.0
// Offline public catalogue fixtures. No VPN accounts, credentials or purchases.
import test from 'node:test';
import assert from 'node:assert/strict';
import {setImmediate as nextTurn} from 'node:timers/promises';
import {mountAppVpn} from '../web/app-vpn-view.mjs';
const START=1800000000000,SOURCE='https://api.vpn.defiguru.ai/plans';
const envelope=()=>({schema:'yldx.vpn-public-plans.v1',source:SOURCE,observedAt:new Date(START).toISOString(),expiresAt:new Date(START+30000).toISOString(),currency:'USD',projective:false,plans:[{id:'m1',months:1,priceUsd:'6.00',maxDevices:5},{id:'m12',months:12,priceUsd:'45.00',maxDevices:5}],trial:{days:7,maxDevices:3}});
const response=(value=envelope(),headers={})=>new Response(JSON.stringify(value),{headers:{'content-type':'application/json',...headers}});
const deferred=()=>{let resolve;const promise=new Promise(done=>{resolve=done;});return {promise,resolve};};
const flush=async()=>{await nextTurn();await nextTurn();};
class Element{
  constructor(tag='div'){this.tagName=tag.toUpperCase();this.attributes=new Map();this.children=[];this.listeners=new Map();this._text='';this.className='';}
  set textContent(value){this._text=String(value);this.children=[];}get textContent(){return this._text+this.children.map(item=>item.textContent).join('');}
  set innerHTML(_){assert.fail('Public data must use safe DOM text');}
  append(...items){this.children.push(...items);}replaceChildren(...items){this._text='';this.children=[...items];}
  setAttribute(name,value){this.attributes.set(name,String(value));}getAttribute(name){return this.attributes.get(name)??null;}
  addEventListener(type,fn){if(!this.listeners.has(type))this.listeners.set(type,new Set());this.listeners.get(type).add(fn);}removeEventListener(type,fn){this.listeners.get(type)?.delete(fn);}
  click(){for(const fn of [...this.listeners.get('click')??[]])fn({preventDefault(){}});}
}
const all=node=>[node,...node.children.flatMap(all)],action=(host,id)=>all(host).find(item=>item.getAttribute('data-vpn-action')===id);
function fixture({locale='en',handler}={}){
  let time=START,nextTimer=1,back=0;const calls=[],timers=new Map(),container=new Element();const doc={activeElement:null,createElement(tag){assert.ok(!['a','input','form','script','iframe','textarea'].includes(tag));const item=new Element(tag);item.focus=()=>{doc.activeElement=item;};return item;}};
  const win={location:{origin:'https://wallet.yldx.ai'},fetch:async(...args)=>{calls.push(args);return handler?handler(...args):response();},setTimeout(fn,ms){const id=nextTimer++;timers.set(id,{fn,ms});return id;},clearTimeout:id=>timers.delete(id)};
  for(const key of ['localStorage','sessionStorage','Telegram','navigator','open'])Object.defineProperty(win,key,{get(){assert.fail('Public VPN plans must not read identity, storage or external-app authority: '+key);}});
  const view=mountAppVpn({document:doc,window:win,container,getLocale:()=>locale,now:()=>time,onBack:()=>{back++;}});
  return {view,container,win,doc,calls,timers,setLocale:value=>{locale=value;},advance:ms=>{time+=ms;},get back(){return back;},root:()=>container.children[0],click:id=>{const el=action(container,id);assert.ok(el,'Expected action '+id);el.click();return el;}};
}

test('mounting and language refresh do not read APIs or any account, wallet, storage or Telegram launch data',()=>{
  const f=fixture();assert.equal(f.calls.length,0);assert.equal(f.root().getAttribute('data-vpn-state'),'idle');assert.equal(f.root().getAttribute('lang'),'en');assert.equal(all(f.container).find(item=>item.getAttribute('data-api-state')==='API_NOT_BOUND')!==undefined,true);assert.match(f.container.textContent,/not connected to Wallet/);
  for(const locale of ['it','es','ru','unknown']){f.setLocale(locale);f.view.refresh();assert.equal(f.root().getAttribute('lang'),locale==='unknown'?'en':locale);assert.equal(f.calls.length,0);}assert.equal(f.timers.size,0);f.view.dispose();
});

test('only an explicit click makes the fixed anonymous same-origin GET and safe public plans become selectable',async()=>{
  const f=fixture();f.click('load');await flush();assert.equal(f.calls.length,1);const [target,options]=f.calls[0];assert.equal(new URL(target).href,'https://wallet.yldx.ai/api/vpn/plans');assert.equal(options.method,'GET');assert.equal(options.credentials,'omit');assert.equal(options.redirect,'error');assert.equal(options.cache,'no-store');assert.equal(options.referrerPolicy,'no-referrer');assert.equal(options.body,undefined);assert.deepEqual([...new Headers(options.headers)],[['accept','application/json']]);
  assert.equal(f.root().getAttribute('data-vpn-state'),'ready');assert.match(f.container.textContent,/6\.00 USD/);assert.match(f.container.textContent,/45\.00 USD/);assert.ok(f.container.textContent.includes(SOURCE));assert.ok(f.container.textContent.includes(new Date(START).toISOString()));assert.match(f.container.textContent,/does not grant trial access/);assert.equal(f.timers.size,0);
  f.click('select-m12');assert.equal(f.root().getAttribute('data-vpn-state'),'review');assert.match(f.container.textContent,/not an order, active subscription or payment/);assert.match(f.container.textContent,/45\.00 USD/);assert.equal(f.calls.length,1);assert.equal(f.doc.activeElement.textContent,'DeFiGuru VPN');assert.equal(f.view.handleBack(),true);assert.equal(f.root().getAttribute('data-vpn-state'),'ready');f.click('select-m1');f.click('cancel-selection');assert.equal(f.root().getAttribute('data-vpn-state'),'ready');assert.equal(f.back,0);assert.equal(f.view.handleBack(),true);assert.equal(f.back,1);assert.equal(f.container.children.length,0);assert.equal(f.view.handleBack(),false);f.view.dispose();
});

test('all four languages cover plans, local review and unbound account limitations without new requests on language change',async()=>{
  const f=fixture();f.click('load');await flush();const expected={en:['Public plans','1 month','not an order, active subscription or payment','not connected to Wallet'],it:['Piani pubblici','1 mese','non un ordine, un abbonamento attivo o un pagamento','non è collegato a Wallet'],es:['Planes públicos','1 mes','no un pedido, una suscripción activa ni un pago','no está conectado a Wallet'],ru:['Публичные тарифы','1 мес.','а не заказ, действующая подписка или платёж','в Wallet не подключён']};
  for(const [locale,copy]of Object.entries(expected)){f.setLocale(locale);f.view.refresh();assert.equal(f.root().getAttribute('lang'),locale);assert.ok(f.container.textContent.includes(copy[0]));assert.ok(f.container.textContent.includes(copy[1]));assert.ok(f.container.textContent.includes(copy[3]));f.click('select-m1');assert.ok(f.container.textContent.includes(copy[2]));f.click('change-selection');assert.equal(f.calls.length,1);assert.equal(f.container.textContent.includes('undefined'),false);}f.view.dispose();
});

test('cancellation and disposal abort requests and fence late responses and detached buttons',async()=>{
  for(const ending of ['cancel','back','dispose']){
    const gate=deferred(),f=fixture({handler:()=>gate.promise}),old=action(f.container,'load');old.click();old.click();assert.equal(f.calls.length,1);assert.equal(f.root().getAttribute('data-vpn-state'),'loading');const signal=f.calls[0][1].signal;
    if(ending==='cancel')f.click('cancel-load');else if(ending==='back')f.view.handleBack();else f.view.dispose();assert.equal(signal.aborted,true);gate.resolve(response());await flush();assert.equal(f.timers.size,0);assert.equal(f.calls.length,1);if(ending!=='dispose'){assert.equal(f.root().getAttribute('data-vpn-state'),'idle');assert.match(f.container.textContent,/Loading cancelled/);}else assert.equal(f.container.children.length,0);old.click();assert.equal(f.calls.length,1);f.view.dispose();
  }
});

test('failed refresh removes old prices, offers manual retry and does not expose upstream diagnostics',async()=>{
  let broken=false;const f=fixture({handler:()=>broken?Promise.reject(Error('PRIVATE_PROVIDER_DIAGNOSTIC')):response()});f.click('load');await flush();assert.match(f.container.textContent,/6\.00 USD/);broken=true;f.click('load');await flush();assert.equal(f.root().getAttribute('data-vpn-state'),'error');assert.doesNotMatch(f.container.textContent,/6\.00 USD|PRIVATE_PROVIDER/);assert.match(f.container.textContent,/No price or availability is assumed/);assert.equal(f.calls.length,2);broken=false;f.click('load');await flush();assert.equal(f.root().getAttribute('data-vpn-state'),'ready');assert.equal(f.calls.length,3);f.view.dispose();
});

test('expired or future observations and extra auth/payment/device data fail before any plan review',async()=>{
  const changes=[v=>v.source='https://other.invalid/plans',v=>v.schema='unsupported',v=>v.currency='EUR',v=>v.projective='false',v=>v.payTo=[{address:'PRIVATE_LEAK'}],v=>v.account={email:'PRIVATE_LEAK'},v=>v.plans[0].clientConfig='PRIVATE_LEAK',v=>v.plans[0].priceUsd=6,v=>v.plans[0].priceUsd='6.001',v=>v.plans[0].id='<script>',v=>v.plans.push({...v.plans[0]}),v=>v.trial.privateKey='PRIVATE_LEAK',v=>v.expiresAt=new Date(START-1).toISOString(),v=>{v.observedAt=new Date(START+31000).toISOString();v.expiresAt=new Date(START+61000).toISOString();}];
  for(const change of changes){const value=envelope();change(value);const f=fixture({handler:()=>response(value)});f.click('load');await flush();assert.equal(f.root().getAttribute('data-vpn-state'),'error');assert.equal(action(f.container,'select-m1'),undefined);assert.doesNotMatch(f.container.textContent,/PRIVATE_LEAK|6\.00 USD/);assert.equal(f.calls.length,1);f.view.dispose();}
});

test('freshness expires locally before selection or locale refresh and never silently reloads',async()=>{
  const f=fixture();f.click('load');await flush();f.advance(30000);f.click('select-m1');assert.equal(f.root().getAttribute('data-vpn-state'),'error');assert.match(f.container.textContent,/no longer fresh/);assert.equal(action(f.container,'change-selection'),undefined);assert.equal(f.calls.length,1);f.view.dispose();
  const g=fixture();g.click('load');await flush();g.click('select-m1');g.advance(30000);g.setLocale('es');g.view.refresh();assert.equal(g.root().getAttribute('data-vpn-state'),'error');assert.match(g.container.textContent,/ya no están actualizados/);assert.equal(g.calls.length,1);g.view.dispose();
});

test('deadline settles a fetch ignoring abort and a late old result cannot replace a retried catalogue',async()=>{
  const gate=deferred(),f=fixture({handler:()=>f.calls.length===1?gate.promise:response()});f.click('load');const [timer]=f.timers.values();assert.equal(timer.ms,8000);timer.fn();await flush();assert.equal(f.calls[0][1].signal.aborted,true);assert.equal(f.root().getAttribute('data-vpn-state'),'error');assert.equal(f.timers.size,0);f.click('load');await flush();const shown=f.container.textContent;gate.resolve(response({...envelope(),plans:[]}));await flush();assert.equal(f.container.textContent,shown);assert.equal(f.root().getAttribute('data-vpn-state'),'ready');assert.equal(f.calls.length,2);f.view.dispose();
});

test('bounded JSON transport rejects HTML, excessive bodies, invalid encoding and raw provider messages',async()=>{
  for(const make of [()=>new Response('PRIVATE_MESSAGE',{status:503}),()=>response(envelope(),{'content-type':'text/html'}),()=>response(envelope(),{'content-length':'8193'}),()=>new Response('x'.repeat(8193),{headers:{'content-type':'application/json'}}),()=>new Response(new Uint8Array([0xff]),{headers:{'content-type':'application/json'}}),()=>new Response('{PRIVATE_MESSAGE',{headers:{'content-type':'application/json'}})]){const f=fixture({handler:make});f.click('load');await flush();assert.equal(f.root().getAttribute('data-vpn-state'),'error');assert.doesNotMatch(f.container.textContent,/PRIVATE_MESSAGE/);assert.equal(action(f.container,'select-m1'),undefined);f.view.dispose();}
});

test('projective and empty catalogue statuses remain explicit and do not create a subscription or checkout',async()=>{
  const f=fixture({handler:()=>response({...envelope(),projective:true,plans:[],trial:null})});f.click('load');await flush();assert.match(f.container.textContent,/Indicative plans/);assert.match(f.container.textContent,/No public plans were returned/);assert.equal(all(f.container).filter(item=>item.getAttribute('data-vpn-action')?.startsWith('select-')).length,0);assert.equal(all(f.container).some(item=>item.tagName==='A'||item.tagName==='INPUT'),false);assert.equal(f.calls.length,1);f.view.dispose();
});
