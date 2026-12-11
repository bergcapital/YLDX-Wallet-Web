// SPDX-License-Identifier: Apache-2.0
// Synthetic public identifiers and mocked HTTP/DOM only. NEVER FUND fixtures.
import test from 'node:test';
import assert from 'node:assert/strict';
import {setImmediate as nextTurn} from 'node:timers/promises';
import {mountAppTonTransactions} from '../web/app-ton-transactions-view.mjs';
import {createAppWallet} from '../web/app-wallet-view.mjs';
import {parseTonAccount} from '../web/ton-domain.mjs';

const START=1800000000000,OWNER='0:'+'1'.repeat(64),OTHER='0:'+'2'.repeat(64),SOURCE='https://toncenter.com/api/v3/transactions';
const raw=n=>'0:'+n.toString(16).padStart(64,'0');
const row=(n=0)=>({hash:(n+1).toString(16).padStart(64,'0'),logicalTime:((1n<<64n)-1n-BigInt(n)).toString(),timestamp:START/1000-n,totalFeesNano:'9007199254740993',aborted:n%2===0});
const envelope=(transactions=[row()])=>({schema:'yldx.ton-mainnet-transactions.v1',network:'-239',address:OWNER,source:SOURCE,observedAt:new Date(START).toISOString(),expiresAt:new Date(START+30000).toISOString(),transactions,complete:true,truncated:false});
const response=(value=envelope(),headers={})=>new Response(JSON.stringify(value),{headers:{'content-type':'application/json',...headers}});
const flush=async()=>{await nextTurn();await nextTurn();};
const deferred=()=>{let resolve;const promise=new Promise(done=>{resolve=done;});return {promise,resolve};};
class Element{
  constructor(tag='div'){this.tagName=tag.toUpperCase();this.attributes=new Map();this.children=[];this.listeners=new Map();this._text='';this.className='';this.disabled=false;this.checked=false;this.value='';}
  set textContent(value){this._text=String(value??'');this.children=[];}get textContent(){return this._text+this.children.map(item=>item.textContent).join('');}
  set innerHTML(_){assert.fail('Public token data must use DOM text only');}
  append(...items){this.children.push(...items);}replaceChildren(...items){this._text='';this.children=[...items];}
  setAttribute(name,value){this.attributes.set(name,String(value));}getAttribute(name){return this.attributes.get(name)??null;}removeAttribute(name){this.attributes.delete(name);}
  addEventListener(type,fn){if(!this.listeners.has(type))this.listeners.set(type,new Set());this.listeners.get(type).add(fn);}removeEventListener(type,fn){this.listeners.get(type)?.delete(fn);}
  async emit(type,extra={}){await Promise.all([...this.listeners.get(type)??[]].map(fn=>fn({preventDefault(){},...extra})));}
  async click(){await this.emit('click');}
}
const all=node=>[node,...node.children.flatMap(all)],action=(host,id)=>all(host).find(item=>item.getAttribute('data-ton-transactions-action')===id);
function fixture({locale='en',consent=true,address=OWNER,handler}={}){
  let time=START,nextTimer=1;const calls=[],timers=new Map(),container=new Element();
  const doc={createElement(tag){assert.ok(!['a','input','form','script','iframe','textarea','img'].includes(tag),'No external or private-data controls');return new Element(tag);}};
  const win={location:{origin:'https://wallet.yldx.ai'},fetch:async(...args)=>{calls.push(args);return handler?handler(...args):response();},setTimeout(fn,ms){const id=nextTimer++;timers.set(id,{fn,ms});return id;},clearTimeout:id=>timers.delete(id)};
  for(const key of ['localStorage','sessionStorage','Telegram','navigator','open','matchMedia'])Object.defineProperty(win,key,{get(){assert.fail('Public tokens must not read identity, storage, motion or app authority: '+key);}});
  const view=mountAppTonTransactions({document:doc,window:win,container,getLocale:()=>locale,getAddress:()=>address,isConsented:()=>consent,now:()=>time});
  return {view,container,calls,timers,setLocale:value=>{locale=value;},setAddress:value=>{address=value;},setConsent:value=>{consent=value;},advance:ms=>{time+=ms;},root:()=>container.children[0],click:async id=>{const el=action(container,id);assert.ok(el,'Expected action '+id);await el.click();await flush();return el;},fire:ms=>{const found=[...timers].find(([,v])=>v.ms===ms);assert.ok(found,'Expected timer '+ms);timers.delete(found[0]);found[1].fn();}};
}

test('mount and four-locale refresh require shared consent and never fetch or access SDK/identity',async()=>{
 const f=fixture({consent:false});assert.equal(f.calls.length,0);assert.equal(action(f.container,'load').disabled,true);await f.click('load');assert.equal(f.calls.length,0);for(const locale of ['en','it','es','ru','unsupported','toString']){f.setLocale(locale);f.view.refresh();assert.equal(f.root().getAttribute('lang'),['en','it','es','ru'].includes(locale)?locale:'en');assert.doesNotMatch(f.container.textContent,/undefined/);}f.setConsent(true);f.view.contextChanged();assert.equal(action(f.container,'load').disabled,false);assert.equal(f.calls.length,0);f.view.dispose();
});
test('explicit anonymous same-origin read displays exact hash/lt/UTC/fees without balance or settlement claims',async()=>{
 const f=fixture();await f.click('load');assert.equal(f.calls.length,1);const [target,o]=f.calls[0],u=new URL(target);assert.equal(u.origin,'https://wallet.yldx.ai');assert.equal(u.pathname,'/api/ton/mainnet/transactions');assert.deepEqual([...u.searchParams],[['address',OWNER]]);assert.equal(o.method,'GET');assert.equal(o.credentials,'omit');assert.equal(o.redirect,'error');assert.equal(o.cache,'no-store');assert.equal(o.referrerPolicy,'no-referrer');assert.equal(o.body,undefined);assert.deepEqual([...new Headers(o.headers)],[['accept','application/json']]);assert.equal(f.root().getAttribute('data-ton-transactions-state'),'ready');for(const text of [row().hash,row().logicalTime,'9007199.254740993 TON','Execution marked aborted',SOURCE,'separate from local testnet','not proof of recipient delivery'])assert.ok(f.container.textContent.includes(text),text);assert.equal(f.timers.size,1);f.view.dispose();assert.equal(f.timers.size,0);
});
test('execution false and absent flags remain distinct from receipt success; zero fee is only verified data',async()=>{
 for(const [aborted,text]of [[true,'Execution marked aborted'],[false,'Execution not marked aborted'],[null,'Execution flag not provided']]){const f=fixture({handler:()=>response(envelope([{...row(),aborted,totalFeesNano:'0'}]))});await f.click('load');assert.equal(f.root().getAttribute('data-ton-transactions-state'),'ready');assert.ok(f.container.textContent.includes(text));assert.match(f.container.textContent,/Account transaction fee: 0 TON/);assert.doesNotMatch(f.container.textContent,/delivered|settled|successfully paid/i);f.view.dispose();}
});
test('empty pages never assert no activity, and a 20-row partial page never claims complete history',async()=>{
 const f=fixture({handler:()=>response(envelope([]))});await f.click('load');assert.match(f.container.textContent,/not proof of no account activity/);assert.equal(all(f.container).filter(el=>el.tagName==='ARTICLE').length,0);f.view.dispose();const g=fixture({handler:()=>response({...envelope(Array.from({length:20},(_,i)=>row(i))),complete:false,truncated:true})});await g.click('load');assert.equal(all(g.container).filter(el=>el.tagName==='ARTICLE').length,20);assert.match(g.container.textContent,/latest 20.*more exist/);g.view.dispose();
});
test('unknown schema, account, freshness, hashes, ordering, fees, emulation-like extra fields and financial claims reject before rendering',async()=>{
 const changes=[v=>v.schema='unsupported',v=>v.network='-3',v=>v.address=OTHER,v=>v.source='https://other.invalid',v=>v.profit='PRIVATE_LEAK',v=>v.transactions[0].body='PRIVATE_LEAK',v=>v.transactions[0].hash='AB'.repeat(32),v=>v.transactions[0].hash='<script>',v=>v.transactions.push({...row()}),v=>v.transactions.push({...row(1),logicalTime:row().logicalTime}),v=>v.transactions.reverse()&&v.transactions.unshift(row(1)),v=>v.transactions[0].logicalTime=(1n<<64n).toString(),v=>v.transactions[0].totalFeesNano=null,v=>v.transactions[0].totalFeesNano='01',v=>v.transactions[0].totalFeesNano=(1n<<120n).toString(),v=>v.transactions[0].timestamp=START/1000+301,v=>v.transactions[0].aborted='false',v=>v.complete=false,v=>v.truncated=true,v=>v.expiresAt=new Date(START+30001).toISOString(),v=>{v.observedAt=new Date(START+5001).toISOString();v.expiresAt=new Date(START+35001).toISOString();}];for(const change of changes){const v=envelope();change(v);const f=fixture({handler:()=>response(v)});await f.click('load');assert.equal(f.root().getAttribute('data-ton-transactions-state'),'error');assert.equal(all(f.container).filter(el=>el.tagName==='ARTICLE').length,0);assert.doesNotMatch(f.container.textContent,/PRIVATE_LEAK|9007199/);assert.equal(f.timers.size,0);f.view.dispose();}
});
test('cancel, context changes and disposal abort ignored requests and fence late results and detached controls',async()=>{
 for(const ending of ['cancel','address','consent','dispose']){const gate=deferred(),f=fixture({handler:()=>gate.promise}),old=action(f.container,'load');await old.click();await old.click();assert.equal(f.calls.length,1);if(ending==='cancel')await f.click('cancel');if(ending==='address'){f.setAddress(OTHER);f.view.contextChanged();}if(ending==='consent'){f.setConsent(false);f.view.contextChanged();}if(ending==='dispose')f.view.dispose();assert.equal(f.calls[0][1].signal.aborted,true);assert.equal(f.timers.size,0);gate.resolve(response());await flush();assert.doesNotMatch(f.container.textContent,/9007199/);await old.click();assert.equal(f.calls.length,1);f.view.dispose();}
});
test('completion checks actual consent/address even without a host event',async()=>{
 for(const change of [f=>f.setConsent(false),f=>f.setAddress(OTHER)]){const gate=deferred(),f=fixture({handler:()=>gate.promise});await f.click('load');change(f);gate.resolve(response());await flush();assert.equal(f.root().getAttribute('data-ton-transactions-state'),'idle');assert.doesNotMatch(f.container.textContent,/9007199/);f.view.dispose();}
});
test('30s expiry removes rows with no automatic request, with full four-language visible labels',async()=>{
 const f=fixture();await f.click('load');for(const [locale,text]of [['en','public history'],['it','cronologia pubblica'],['es','historial público'],['ru','публичная история']]){f.setLocale(locale);f.view.refresh();assert.ok(f.container.textContent.includes(text));assert.equal(f.calls.length,1);assert.equal(f.timers.size,1);}f.advance(30000);f.fire(30000);assert.equal(f.root().getAttribute('data-ton-transactions-state'),'error');assert.match(f.container.textContent,/истории истёк/);assert.doesNotMatch(f.container.textContent,/9007199/);assert.equal(f.calls.length,1);assert.equal(f.timers.size,0);f.view.dispose();
});
test('8.5s deadline settles ignored abort and late first data cannot overwrite retry',async()=>{
 const gate=deferred(),f=fixture({handler:()=>f.calls.length===1?gate.promise:response()});await f.click('load');f.fire(8500);await flush();assert.equal(f.root().getAttribute('data-ton-transactions-state'),'error');assert.equal(f.calls[0][1].signal.aborted,true);await f.click('load');const shown=f.container.textContent;gate.resolve(response(envelope([])));await flush();assert.equal(f.container.textContent,shown);assert.equal(f.calls.length,2);f.view.dispose();
});
test('bounded UTF8 JSON rejects provider failures, redirects, excessive bodies and private diagnostics',async()=>{
 const redirected=()=>{const r=response();Object.defineProperty(r,'redirected',{value:true});return r;};for(const make of [()=>new Response('PRIVATE_MESSAGE',{status:403}),redirected,()=>response(envelope(),{'content-type':'text/html'}),()=>response(envelope(),{'content-length':'16385'}),()=>response(envelope(),{'content-length':'invalid'}),()=>new Response('x'.repeat(16385),{headers:{'content-type':'application/json'}}),()=>new Response(new Uint8Array([0xff]),{headers:{'content-type':'application/json'}}),()=>new Response('{PRIVATE_MESSAGE',{headers:{'content-type':'application/json'}})]){const f=fixture({handler:make});await f.click('load');assert.equal(f.root().getAttribute('data-ton-transactions-state'),'error');assert.doesNotMatch(f.container.textContent,/PRIVATE_MESSAGE|9007199/);assert.equal(f.timers.size,0);f.view.dispose();}
});

function walletFixture(locale='en'){
  const win=new Element(),doc={createElement:tag=>new Element(tag)},calls=[],timers=new Map();let n=0,sheet=null,reads=0,saves=0,factories=0;
  win.location={origin:'https://wallet.yldx.ai'};win.setTimeout=(fn,ms)=>{timers.set(++n,{fn,ms});return n;};win.clearTimeout=id=>timers.delete(id);win.fetch=async(...args)=>{calls.push(args);return response();};
  const view=createAppWallet({document:doc,window:win,getLocale:()=>locale,now:()=>START,journal:{load(){reads++;return null;},save(){saves++;}},createPort:()=>{factories++;throw Error('SDK must not load');},showSheet(options){sheet={container:new Element(),options};options.render(sheet.container);return()=>options.onClose?.();}});
  return {view,win,calls,timers,open(){view.openMainnetBalance();return sheet;},get sheet(){return sheet;},get saves(){return saves;},get factories(){return factories;},walletAction:id=>all(sheet.container).find(el=>el.getAttribute('data-wallet-action')===id),historyAction:id=>action(sheet.container,id)};
}
async function allowWallet(f){const input=f.walletAction('watch-address');input.value=OWNER;await input.emit('input');const check=f.walletAction('watch-consent');check.checked=true;await check.emit('change');}

test('wallet integration shares explicit public consent with history, preserving all testnet state and journal',async()=>{
 for(const [locale,load,disclosure]of [['en','Load mainnet history','indexed-history'],['it','Carica cronologia mainnet','cronologia indicizzata'],['es','Cargar historial mainnet','historial indexado'],['ru','Загрузить историю mainnet','индексированную историю']]){const f=walletFixture(locale);f.open();assert.equal(f.calls.length,0);assert.equal(all(f.sheet.container).filter(el=>el.tagName==='INPUT'&&el.type==='checkbox').length,1);assert.equal(f.historyAction('load').disabled,true);assert.equal(f.historyAction('load').textContent,load);assert.ok(f.sheet.container.textContent.includes(disclosure));await allowWallet(f);await f.historyAction('load').click();await flush();assert.equal(new URL(f.calls[0][0]).pathname,'/api/ton/mainnet/transactions');assert.ok(f.sheet.container.textContent.includes('9007199.254740993'));assert.equal(f.view.snapshot().account,null);assert.equal(f.view.snapshot().balance,null);assert.equal(f.factories,0);assert.equal(f.saves,0);f.view.dispose();assert.equal(f.timers.size,0);}
});
test('wallet address edits, revocation and dialog close clear and abort history without resurrecting its late result',async()=>{
 for(const ending of ['address','consent','close']){const f=walletFixture(),gate=deferred();f.win.fetch=async(...args)=>{f.calls.push(args);return gate.promise;};f.open();await allowWallet(f);await f.historyAction('load').click();const old=f.sheet;if(ending==='address'){const input=f.walletAction('watch-address');input.value=OTHER;await input.emit('input');}if(ending==='consent'){const check=f.walletAction('watch-consent');check.checked=false;await check.emit('change');}if(ending==='close'){old.options.onClose();f.view.openReceive();}assert.equal(f.calls[0][1].signal.aborted,true);assert.equal(f.timers.size,0);gate.resolve(response());await flush();assert.doesNotMatch(f.sheet.container.textContent,/9007199/);assert.equal(f.factories,0);assert.equal(f.saves,0);f.view.dispose();}
});
