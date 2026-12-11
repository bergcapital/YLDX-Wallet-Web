// SPDX-License-Identifier: Apache-2.0
// Synthetic public identifiers and mocked HTTP/DOM only. NEVER FUND fixtures.
import test from 'node:test';
import assert from 'node:assert/strict';
import {setImmediate as nextTurn} from 'node:timers/promises';
import {mountAppTonJettons} from '../web/app-ton-jettons-view.mjs';
import {createAppWallet} from '../web/app-wallet-view.mjs';
import {parseTonAccount} from '../web/ton-domain.mjs';

const START=1800000000000,OWNER='0:'+'1'.repeat(64),OTHER='0:'+'2'.repeat(64),SOURCE='https://toncenter.com/api/v3/jetton/wallets';
const raw=n=>'0:'+n.toString(16).padStart(64,'0');
const row=(n=3)=>({walletAddress:raw(n),masterAddress:raw(n+100),ownerAddress:OWNER,balanceAtomic:'9007199254740993000000001',lastTransactionLt:'18446744073709551615',metadata:{name:'Synthetic token',symbol:'SYN',decimals:9,verified:false}});
const envelope=(jettons=[row()])=>({schema:'yldx.ton-mainnet-jettons.v1',network:'-239',address:OWNER,source:SOURCE,observedAt:new Date(START).toISOString(),expiresAt:new Date(START+30000).toISOString(),jettons,complete:true,truncated:false});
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
const all=node=>[node,...node.children.flatMap(all)],action=(host,id)=>all(host).find(item=>item.getAttribute('data-ton-jettons-action')===id);
function fixture({locale='en',consent=true,address=OWNER,handler}={}){
  let time=START,nextTimer=1;const calls=[],timers=new Map(),container=new Element();
  const doc={createElement(tag){assert.ok(!['a','input','form','script','iframe','textarea','img'].includes(tag),'No external or private-data controls');return new Element(tag);}};
  const win={location:{origin:'https://wallet.yldx.ai'},fetch:async(...args)=>{calls.push(args);return handler?handler(...args):response();},setTimeout(fn,ms){const id=nextTimer++;timers.set(id,{fn,ms});return id;},clearTimeout:id=>timers.delete(id)};
  for(const key of ['localStorage','sessionStorage','Telegram','navigator','open','matchMedia'])Object.defineProperty(win,key,{get(){assert.fail('Public tokens must not read identity, storage, motion or app authority: '+key);}});
  const view=mountAppTonJettons({document:doc,window:win,container,getLocale:()=>locale,getAddress:()=>address,isConsented:()=>consent,now:()=>time});
  return {view,container,calls,timers,setLocale:value=>{locale=value;},setAddress:value=>{address=value;},setConsent:value=>{consent=value;},advance:ms=>{time+=ms;},root:()=>container.children[0],click:async id=>{const el=action(container,id);assert.ok(el,'Expected action '+id);await el.click();await flush();return el;},fire:ms=>{const found=[...timers].find(([,v])=>v.ms===ms);assert.ok(found,'Expected timer '+ms);timers.delete(found[0]);found[1].fn();}};
}

test('mount, locale refresh and shared-consent changes never auto-fetch or request SDK/identity',async()=>{
  const f=fixture({consent:false});assert.equal(f.calls.length,0);assert.equal(action(f.container,'load').disabled,true);await f.click('load');assert.equal(f.calls.length,0);
  for(const locale of ['en','it','es','ru','unsupported','toString']){f.setLocale(locale);f.view.refresh();assert.equal(f.root().getAttribute('lang'),['en','it','es','ru'].includes(locale)?locale:'en');assert.doesNotMatch(f.container.textContent,/undefined/);}
  f.setConsent(true);f.view.contextChanged();assert.equal(action(f.container,'load').disabled,false);assert.equal(f.calls.length,0);assert.equal(f.timers.size,0);f.view.dispose();
});

test('explicit read uses one fixed same-origin anonymous GET and exact large-integer formatting',async()=>{
  const f=fixture();await f.click('load');assert.equal(f.calls.length,1);const [target,o]=f.calls[0],url=new URL(target);
  assert.equal(url.origin,'https://wallet.yldx.ai');assert.equal(url.pathname,'/api/ton/mainnet/jettons');assert.deepEqual([...url.searchParams],[['address',OWNER]]);
  assert.equal(o.method,'GET');assert.equal(o.credentials,'omit');assert.equal(o.redirect,'error');assert.equal(o.cache,'no-store');assert.equal(o.referrerPolicy,'no-referrer');assert.equal(o.body,undefined);assert.deepEqual([...new Headers(o.headers)],[['accept','application/json']]);
  assert.equal(f.root().getAttribute('data-ton-jettons-state'),'ready');for(const text of ['9007199254740993.000000001',row().masterAddress,row().walletAddress,OWNER,'18446744073709551615',SOURCE,new Date(START).toISOString(),'Unverified token metadata'])assert.ok(f.container.textContent.includes(text),text);
  assert.equal(f.timers.size,1);assert.equal([...f.timers.values()][0].ms,30000);assert.equal(all(f.container).filter(el=>el.tagName==='ARTICLE').length,1);f.view.dispose();assert.equal(f.timers.size,0);
});

test('mainnet friendly addresses are canonicalized; testnet, zero, malformed and URL inputs never fetch',async()=>{
  const account=parseTonAccount({chain:'-3',address:OWNER});
  // Change only the test-only flag and recalculate CRC using the public codec.
  const {parseTonAddress}=await import('../web/ton-domain.mjs');
  const bytes=Buffer.from(account.friendly.replace(/-/g,'+').replace(/_/g,'/'),'base64');bytes[0]&=0x7f;let crc=0;for(const byte of bytes.subarray(0,34)){crc^=byte<<8;for(let bit=0;bit<8;bit++)crc=((crc<<1)^((crc&0x8000)?0x1021:0))&0xffff;}bytes[34]=crc>>>8;bytes[35]=crc&255;const mainnet=bytes.toString('base64url');assert.equal(parseTonAddress(mainnet).testOnly,false);
  const f=fixture({address:mainnet});await f.click('load');assert.equal(new URL(f.calls[0][0]).searchParams.get('address'),OWNER);f.view.dispose();
  for(const address of ['',account.friendly,'0:'+'0'.repeat(64),'https://toncenter.com/'+OWNER,'0x1234',mainnet.slice(0,-1)+'!']){const f=fixture({address});await f.click('load');assert.equal(f.calls.length,0);assert.equal(f.root().getAttribute('data-ton-jettons-state'),'error');assert.match(f.container.textContent,/valid TON mainnet/);f.view.dispose();}
});

test('unknown metadata remains atomic and unnamed; decimals zero and uint8 maximum stay exact',async()=>{
  for(const [metadata,balance,shown,atomic]of [[{name:null,symbol:null,decimals:null,verified:false},'123456789','123456789',true],[{name:'Zero scale',symbol:'Z',decimals:0,verified:false},'123','123',false],[{name:'Small scale',symbol:'S',decimals:255,verified:false},'1','0.'+'0'.repeat(254)+'1',false],[{name:'Observed zero',symbol:'Z',decimals:9,verified:false},'0','0',false]]){
    const data=envelope([{...row(),metadata,balanceAtomic:balance,lastTransactionLt:null}]),f=fixture({handler:()=>response(data)});await f.click('load');assert.equal(f.root().getAttribute('data-ton-jettons-state'),'ready');assert.ok(f.container.textContent.includes('Token quantity: '+shown));assert.equal(f.container.textContent.includes('Atomic units · token decimals unknown'),atomic);if(metadata.name===null)assert.match(f.container.textContent,/Unnamed token/);assert.match(f.container.textContent,/Not provided/);f.view.dispose();
  }
});

test('complete empty and truncated fifty-row responses explain the observation scope without wealth or LP claims',async()=>{
  const f=fixture({handler:()=>response(envelope([]))});await f.click('load');assert.match(f.container.textContent,/No jetton-wallet rows.*does not establish.*no assets/);assert.doesNotMatch(f.container.textContent,/0 TON|0 USD|\$0|Token quantity: 0/);f.view.dispose();
  const data={...envelope(Array.from({length:50},(_,i)=>row(i+3))),complete:false,truncated:true},g=fixture({handler:()=>response(data)});await g.click('load');assert.equal(g.root().getAttribute('data-ton-jettons-state'),'ready');assert.equal(all(g.container).filter(el=>el.tagName==='ARTICLE').length,50);assert.match(g.container.textContent,/Partial list.*50.*more may exist/);assert.match(g.container.textContent,/No USD value, LP classification, yield, signing or transfer/);g.view.dispose();
});

test('invalid owner, raw addresses, duplicate identity, bounds, schema and authority fail closed before displaying rows',async()=>{
  const mutations=[v=>v.schema='unsupported',v=>v.network='-3',v=>v.address=OTHER,v=>v.source='https://other.invalid',v=>v.account='PRIVATE_LEAK',v=>v.jettons[0].ownerAddress=OTHER,v=>v.jettons[0].walletAddress='0:'+'A'.repeat(64),v=>v.jettons[0].masterAddress='0:'+'0'.repeat(64),v=>v.jettons.push({...v.jettons[0]}),v=>v.jettons.push({...row(4),masterAddress:v.jettons[0].masterAddress}),v=>v.jettons[0].balanceAtomic='01',v=>v.jettons[0].balanceAtomic=0,v=>v.jettons[0].balanceAtomic=(1n<<256n).toString(),v=>v.jettons[0].lastTransactionLt=(1n<<64n).toString(),v=>v.jettons[0].lastTransactionLt='-1',v=>v.jettons[0].metadata.verified=true,v=>v.jettons[0].metadata.decimals=256,v=>v.jettons[0].metadata.decimals=-1,v=>v.jettons[0].metadata.decimals='9',v=>v.jettons[0].metadata.decimals=1.5,v=>v.jettons[0].metadata.logo='https://other.invalid',v=>v.complete=false,v=>v.truncated=true,v=>v.jettons=Array.from({length:51},(_,i)=>row(i+3)),v=>v.expiresAt=new Date(START+30001).toISOString(),v=>{v.observedAt=new Date(START-30000).toISOString();v.expiresAt=new Date(START).toISOString();},v=>{v.observedAt=new Date(START+5001).toISOString();v.expiresAt=new Date(START+35001).toISOString();}];
  for(const mutate of mutations){const data=envelope();mutate(data);const f=fixture({handler:()=>response(data)});await f.click('load');assert.equal(f.root().getAttribute('data-ton-jettons-state'),'error');assert.doesNotMatch(f.container.textContent,/9007199254740993|PRIVATE_LEAK/);assert.equal(all(f.container).filter(el=>el.tagName==='ARTICLE').length,0);assert.equal(f.timers.size,0);f.view.dispose();}
});

test('untrusted names and symbols reject HTML, links, direction controls and malformed metadata; safe text stays inert',async()=>{
  for(const [field,value]of [['name','<img src=x onerror=alert(1)>'],['name','https://other.invalid'],['name','ipfs:secret'],['name',' token '],['name','a'.repeat(81)],['symbol','a'.repeat(17)],['symbol','X\u202eY'],['name','token\nname'],['name',''],['name',{}]]){const data=envelope();data.jettons[0].metadata[field]=value;const f=fixture({handler:()=>response(data)});await f.click('load');assert.equal(f.root().getAttribute('data-ton-jettons-state'),'error');assert.equal(all(f.container).filter(el=>['A','IMG','SCRIPT'].includes(el.tagName)).length,0);f.view.dispose();}
  const data=envelope();data.jettons[0].metadata.name='Unverified & ordinary token';const f=fixture({handler:()=>response(data)});await f.click('load');assert.ok(f.container.textContent.includes('Unverified & ordinary token'));assert.match(f.container.textContent,/check the master address/);f.view.dispose();
});

test('cancel, context changes and disposal abort ignored requests and fence late responses and detached buttons',async()=>{
  for(const ending of ['cancel','address','consent','dispose']){const gate=deferred(),f=fixture({handler:()=>gate.promise}),old=action(f.container,'load');await old.click();await old.click();assert.equal(f.calls.length,1);assert.equal(f.root().getAttribute('aria-busy'),'true');
    if(ending==='cancel')await f.click('cancel');if(ending==='address'){f.setAddress(OTHER);f.view.contextChanged();}if(ending==='consent'){f.setConsent(false);f.view.contextChanged();}if(ending==='dispose')f.view.dispose();assert.equal(f.calls[0][1].signal.aborted,true);assert.equal(f.timers.size,0);gate.resolve(response());await flush();assert.doesNotMatch(f.container.textContent,/9007199254740993/);await old.click();assert.equal(f.calls.length,1);f.view.dispose();}
});

test('late response also checks current consent and address when a host change event was missed',async()=>{
  for(const change of [f=>f.setConsent(false),f=>f.setAddress(OTHER)]){const gate=deferred(),f=fixture({handler:()=>gate.promise});await f.click('load');change(f);gate.resolve(response());await flush();assert.equal(f.root().getAttribute('data-ton-jettons-state'),'idle');assert.doesNotMatch(f.container.textContent,/9007199254740993/);assert.equal(f.calls.length,1);f.view.dispose();}
});

test('expiry hides rows exactly at thirty seconds with no automatic reload in all four languages',async()=>{
  const f=fixture();await f.click('load');for(const locale of ['en','it','es','ru']){f.setLocale(locale);f.view.refresh();assert.equal(f.root().getAttribute('lang'),locale);assert.doesNotMatch(f.container.textContent,/undefined/);assert.equal(f.calls.length,1);assert.equal(f.timers.size,1);}
  f.advance(30000);f.fire(30000);assert.equal(f.root().getAttribute('data-ton-jettons-state'),'error');assert.match(f.container.textContent,/актуальности.*истёк/);assert.doesNotMatch(f.container.textContent,/9007199254740993/);assert.equal(f.calls.length,1);assert.equal(f.timers.size,0);f.view.dispose();
});

test('8.5-second deadline settles an ignored abort and a late first response cannot replace a manual retry',async()=>{
  const gate=deferred(),f=fixture({handler:()=>f.calls.length===1?gate.promise:response()});await f.click('load');f.fire(8500);await flush();assert.equal(f.root().getAttribute('data-ton-jettons-state'),'error');assert.equal(f.calls[0][1].signal.aborted,true);assert.equal(f.timers.size,0);await f.click('load');const text=f.container.textContent;gate.resolve(response(envelope([])));await flush();assert.equal(f.root().getAttribute('data-ton-jettons-state'),'ready');assert.equal(f.container.textContent,text);assert.equal(f.calls.length,2);f.view.dispose();
});

test('failed refresh removes earlier quantities and never reveals diagnostics or substitutes zero',async()=>{
  let broken=false;const f=fixture({handler:()=>broken?Promise.reject(Error('PRIVATE_PROVIDER_DIAGNOSTIC')):response()});await f.click('load');assert.match(f.container.textContent,/9007199254740993/);broken=true;await f.click('load');assert.equal(f.root().getAttribute('data-ton-jettons-state'),'error');assert.doesNotMatch(f.container.textContent,/9007199254740993|PRIVATE_PROVIDER|Token quantity: 0/);assert.match(f.container.textContent,/No zero balance is assumed/);f.view.dispose();
});

test('bounded UTF8 JSON rejects provider failures, wrong content type, excessive bytes and invalid text',async()=>{
  for(const make of [()=>new Response('PRIVATE_MESSAGE',{status:429}),()=>response(envelope(),{'content-type':'text/html'}),()=>response(envelope(),{'content-length':'65537'}),()=>response(envelope(),{'content-length':'invalid'}),()=>new Response('x'.repeat(65537),{headers:{'content-type':'application/json'}}),()=>new Response(new Uint8Array([0xff]),{headers:{'content-type':'application/json'}}),()=>new Response('{PRIVATE_MESSAGE',{headers:{'content-type':'application/json'}})]){const f=fixture({handler:make});await f.click('load');assert.equal(f.root().getAttribute('data-ton-jettons-state'),'error');assert.doesNotMatch(f.container.textContent,/PRIVATE_MESSAGE|9007199254740993/);assert.equal(f.timers.size,0);f.view.dispose();}
});

function walletFixture(locale='en'){
  const win=new Element(),doc={createElement:tag=>new Element(tag)},calls=[],timers=new Map();let n=0,sheet=null,reads=0,saves=0,factories=0;
  win.location={origin:'https://wallet.yldx.ai'};win.setTimeout=(fn,ms)=>{timers.set(++n,{fn,ms});return n;};win.clearTimeout=id=>timers.delete(id);win.fetch=async(...args)=>{calls.push(args);return response();};
  const view=createAppWallet({document:doc,window:win,getLocale:()=>locale,now:()=>START,journal:{load(){reads++;return null;},save(){saves++;}},createPort:()=>{factories++;throw Error('SDK must not load');},showSheet(options){sheet={container:new Element(),options};options.render(sheet.container);return()=>options.onClose?.();}});
  return {view,win,calls,timers,open(){view.openMainnetBalance();return sheet;},get sheet(){return sheet;},get saves(){return saves;},get factories(){return factories;},walletAction:id=>all(sheet.container).find(el=>el.getAttribute('data-wallet-action')===id),tokenAction:id=>action(sheet.container,id)};
}
async function allowWallet(f){const input=f.walletAction('watch-address');input.value=OWNER;await input.emit('input');const check=f.walletAction('watch-consent');check.checked=true;await check.emit('change');}

test('wallet integration shares the existing address and consent, with separate manual token and balance reads',async()=>{
  const f=walletFixture();f.open();assert.equal(f.calls.length,0);assert.equal(all(f.sheet.container).filter(el=>el.tagName==='INPUT'&&el.type==='checkbox').length,1);assert.equal(f.tokenAction('load').disabled,true);await allowWallet(f);await f.tokenAction('load').click();await flush();assert.equal(f.calls.length,1);assert.equal(new URL(f.calls[0][0]).pathname,'/api/ton/mainnet/jettons');assert.match(f.sheet.container.textContent,/9007199254740993/);assert.equal(f.view.snapshot().account,null);assert.equal(f.view.snapshot().balance,null);assert.equal(f.factories,0);assert.equal(f.saves,0);f.view.dispose();assert.equal(f.timers.size,0);
});

test('wallet input and consent edits clear and abort tokens; closing the dialog fences its late response',async()=>{
  for(const ending of ['address','consent','close']){const f=walletFixture(),gate=deferred();f.win.fetch=async(...args)=>{f.calls.push(args);return gate.promise;};f.open();await allowWallet(f);await f.tokenAction('load').click();assert.equal(f.calls.length,1);const old=f.sheet;
    if(ending==='address'){const input=f.walletAction('watch-address');input.value=OTHER;await input.emit('input');}if(ending==='consent'){const check=f.walletAction('watch-consent');check.checked=false;await check.emit('change');}if(ending==='close'){old.options.onClose();f.view.openReceive();}
    assert.equal(f.calls[0][1].signal.aborted,true);assert.equal(f.timers.size,0);gate.resolve(response());await flush();assert.doesNotMatch(f.sheet.container.textContent,/9007199254740993/);assert.equal(f.factories,0);assert.equal(f.saves,0);f.view.dispose();}
});

test('wallet repaint disposes the old token view before clearing its DOM, with no background token refresh',async()=>{
  const f=walletFixture();f.open();await allowWallet(f);await f.tokenAction('load').click();await flush();assert.equal(f.timers.size,1);const old=f.tokenAction('load');f.win.fetch=async(...args)=>{f.calls.push(args);return new Response(JSON.stringify({network:'-239',address:OWNER,nanoTon:'0'}),{headers:{'content-type':'application/json'}});};await f.walletAction('watch-balance').click();await flush();assert.equal(f.calls.length,2);assert.equal(f.timers.size,0);assert.doesNotMatch(f.sheet.container.textContent,/9007199254740993/);assert.match(f.sheet.container.textContent,/0 TON/);await old.click();assert.equal(f.calls.length,2);assert.equal(f.factories,0);f.view.dispose();
});

test('wallet token controls and shared disclosure are functional in every supported language',async()=>{
  for(const [locale,load,token]of [['en','Load tokens','tokens'],['it','Carica token','token'],['es','Cargar tokens','tokens'],['ru','Загрузить токены','токены']]){const f=walletFixture(locale);f.open();assert.equal(f.tokenAction('load').textContent,load);assert.ok(f.walletAction('watch-consent').checked===false);assert.ok(f.sheet.container.textContent.includes(token));await allowWallet(f);await f.tokenAction('load').click();await flush();assert.ok(f.sheet.container.textContent.includes('9007199254740993.000000001'));assert.equal(f.calls.length,1);assert.equal(f.saves,0);assert.equal(f.factories,0);f.view.dispose();}
});
