// SPDX-License-Identifier: Apache-2.0
// Pure DOM/port mocks, public synthetic identifiers only. NEVER FUND.
// No browser, external SDK download, wallet, network, key or signing action.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {setImmediate as nextTurn} from 'node:timers/promises';
import {mountTonWallet} from '../web/ton-wallet-app.mjs';
import {parseTonAccount} from '../web/ton-domain.mjs';
const HTML=readFileSync(new URL('../web/ton-wallet.html',import.meta.url),'utf8');
const OWNER='0:'+'1'.repeat(64),OTHER='0:'+'2'.repeat(64),ACCOUNT={chain:'-3',address:OWNER};
const FRIENDLY=parseTonAccount(ACCOUNT).friendly,RECIPIENT=parseTonAccount({chain:'-3',address:OTHER}).friendly;
const BOC=Buffer.from([0xb5,0xee,0x9c,0x72,0,1,2]).toString('base64');
function deferred(){let resolve,reject;const promise=new Promise((yes,no)=>{resolve=yes;reject=no;});return {promise,resolve,reject};}
async function flush(){await nextTurn();await nextTurn();}
class Target{
  listeners=new Map();
  addEventListener(type,fn){if(!this.listeners.has(type))this.listeners.set(type,new Set());this.listeners.get(type).add(fn);}
  removeEventListener(type,fn){this.listeners.get(type)?.delete(fn);}
  emit(type,extra={}){const event={type,defaultPrevented:false,preventDefault(){this.defaultPrevented=true;},...extra};const pending=[...(this.listeners.get(type)??[])].map(fn=>fn(event));return Promise.all(pending);}
}
class Element extends Target{
  children=[];_text='';hidden=false;disabled=false;checked=false;value='';open=false;className='';attributes=new Map();
  constructor(tag='div',id=''){super();this.tagName=tag.toUpperCase();this.id=id;}
  set textContent(value){this._text=String(value??'');this.children=[];}
  get textContent(){return this._text+this.children.map(child=>typeof child==='string'?child:child.textContent).join('');}
  append(...children){this.children.push(...children);}
  replaceChildren(...children){this._text='';this.children=[...children];}
  removeAttribute(name){this.attributes.delete(name);delete this[name];}
  setAttribute(name,value){this.attributes.set(name,String(value));}
  getAttribute(name){return this.attributes.get(name)??null;}
  showModal(){this.open=true;}
  close(){this.open=false;}
  click(){return this.disabled?Promise.resolve():this.emit('click');}
}
function journal(initial=null){
  let value=structuredClone(initial),locked=false;
  return {loads:0,saves:0,load(){this.loads++;return structuredClone(value);},save(next){this.saves++;value=structuredClone(next);},async exclusive(operation){if(locked)throw new Error('Other fixture tab');locked=true;try{return await operation();}finally{locked=false;}},get raw(){return structuredClone(value);}};
}
class Port{
  account=null;listeners=new Set();calls=[];handlers=new Map();disposed=false;
  subscribe(fn){this.listeners.add(fn);return ()=>this.listeners.delete(fn);}
  notify(){for(const fn of this.listeners)fn(this.account);}
  async run(method,argument){this.calls.push({method,argument:structuredClone(argument)});if(this.handlers.has(method))return this.handlers.get(method)(argument);
    if(method==='listWallets')return [{key:'available',name:'Fixture Wallet',available:true,reason:''},{key:'unsupported',name:'Unsupported fixture',available:false,reason:'Unavailable here'}];
    if(method==='connect'){this.account={...ACCOUNT};this.notify();return this.account;}
    if(method==='disconnect'){this.account=null;this.notify();return;}
    if(method==='readBalance')return {units:10000000000n,observedAt:Date.now()};
    if(method==='sendTransaction')return {boc:BOC};
    if(method==='messageIdentity')return 'a'.repeat(64);
    if(method==='reconcile')return {status:'UNCONFIRMED',reason:'NO_OBSERVATION'};
    throw new Error('Unexpected public fixture operation');
  }
  listWallets(){return this.run('listWallets');}
  connect(key){return this.run('connect',key);}
  disconnect(){return this.run('disconnect');}
  readBalance(raw){return this.run('readBalance',raw);}
  sendTransaction(request){return this.run('sendTransaction',request);}
  messageIdentity(boc,request){return this.run('messageIdentity',{boc,request});}
  reconcile(record){return this.run('reconcile',record);}
  isUserRejected(){return false;}
  dispose(){this.disposed=true;this.account=null;this.listeners.clear();this.calls.push({method:'dispose'});}
  count(method){return this.calls.filter(call=>call.method===method).length;}
}
function fixture({store=journal(),port=new Port(),factory}={}){
  const elements=new Map(),created=[],blobs=[],revoked=[],clipboard=[],win=new Target();
  for(const [,tag,attrs,id] of HTML.matchAll(/<([a-z][a-z0-9-]*)\b([^>]*\bid="([^"]+)"[^>]*)>/gi)){
    const element=new Element(tag,id);element.hidden=/\bhidden(?:\s|>|$)/.test(attrs);element.disabled=/\bdisabled(?:\s|>|$)/.test(attrs);element.checked=/\bchecked(?:\s|>|$)/.test(attrs);elements.set(id,element);
  }
  const doc={getElementById:id=>elements.get(id)??null,createElement(tag){const element=new Element(tag);created.push(element);return element;}};
  win.location={origin:'https://wallet.yldx.ai'};win.navigator={clipboard:{async writeText(value){clipboard.push(value);}}};win.Blob=Blob;win.URL={createObjectURL(blob){blobs.push(blob);return 'blob:public-fixture-'+blobs.length;},revokeObjectURL(url){revoked.push(url);}};win.setTimeout=setTimeout;
  let factories=0;
  const dispose=mountTonWallet({document:doc,window:win,journal:store,makePort:async onLink=>{factories++;return factory?factory(onLink):port;}});
  const byId=id=>{assert.ok(elements.has(id),'Actual wallet entry must contain '+id);return elements.get(id);};
  return {doc,win,port,store,elements,created,blobs,revoked,clipboard,dispose,byId,get factories(){return factories;},async consent(value=true){byId('ton-consent').checked=value;await byId('ton-consent').emit('change');await flush();}};
}
async function connectUI(f){await f.consent();await f.byId('ton-load-wallets').click();await flush();await f.byId('ton-connect').click();await flush();}
async function reviewUI(f,amount='1'){f.byId('ton-recipient').value=RECIPIENT;f.byId('ton-amount').value=amount;await f.byId('ton-transfer').emit('submit');await flush();}

test('mount and consent alone never start SDK/registry/wallet/data access; load and connect are separate actions',async()=>{
  const f=fixture();assert.equal(f.factories,0);assert.deepEqual(f.port.calls,[]);assert.equal(f.byId('ton-load-wallets').disabled,true);assert.equal(f.byId('ton-balance').textContent,'—');assert.deepEqual(f.clipboard,[]);
  // Even direct handler dispatch, bypassing native disabled-button behavior, is guarded.
  await f.byId('ton-load-wallets').emit('click');assert.equal(f.factories,0);
  await f.consent();assert.equal(f.factories,0);assert.equal(f.byId('ton-load-wallets').disabled,false);
  await f.byId('ton-load-wallets').click();assert.equal(f.factories,1);assert.equal(f.port.count('listWallets'),1);assert.equal(f.port.count('connect'),0);assert.equal(f.port.count('readBalance'),0);assert.equal(f.byId('ton-wallet-choice').children.length,2);assert.equal(f.byId('ton-wallet-choice').children[1].disabled,true);assert.equal(f.byId('ton-wallet-picker').hidden,false);
  await f.byId('ton-connect').click();assert.equal(f.port.count('connect'),1);assert.equal(f.port.count('readBalance'),0);assert.equal(f.port.count('sendTransaction'),0);f.dispose();
});

test('revoking consent while SDK factory is pending disposes its late result and never lists/connects',async()=>{
  const gate=deferred(),entered=deferred(),port=new Port(),f=fixture({port,factory:()=>{entered.resolve();return gate.promise;}});
  await f.consent();const loading=f.byId('ton-load-wallets').click();await entered.promise;await f.consent(false);gate.resolve(port);await loading;await flush();
  assert.equal(port.count('dispose'),1);assert.equal(port.count('listWallets'),0);assert.equal(port.count('connect'),0);assert.equal(f.byId('ton-connection-state').textContent,'Не подключён');assert.equal(f.byId('ton-load-wallets').disabled,true);f.dispose();
});

test('revoking consent during registry loading prevents a late picker or wallet connection',async()=>{
  const port=new Port(),gate=deferred(),entered=deferred();port.handlers.set('listWallets',()=>{entered.resolve();return gate.promise;});const f=fixture({port});await f.consent();
  const loading=f.byId('ton-load-wallets').click();await entered.promise;await f.consent(false);gate.resolve([{key:'late',name:'Late fixture',available:true,reason:''}]);await loading;await flush();
  assert.equal(port.count('connect'),0);assert.equal(f.byId('ton-wallet-picker').hidden,true);assert.equal(f.byId('ton-connect').disabled,true);assert.equal(f.byId('ton-address').textContent,'Кошелёк не подключён');f.dispose();
});

test('connected address/balance are explicit; review displays exact public intent and input/escape cancels it',async()=>{
  const f=fixture();await connectUI(f);assert.equal(f.byId('ton-address').textContent,FRIENDLY);assert.equal(f.byId('ton-connection-state').textContent,'Подключён · testnet');assert.equal(f.byId('ton-balance').textContent,'—');assert.deepEqual(f.clipboard,[]);
  await f.byId('ton-refresh').click();assert.equal(f.byId('ton-balance').textContent,'10');assert.equal(f.port.count('readBalance'),1);
  await f.byId('ton-copy').click();assert.deepEqual(f.clipboard,[FRIENDLY]);
  await reviewUI(f,'1.000000001');const fields=f.byId('ton-review-fields').textContent;
  assert.equal(f.byId('ton-review-dialog').open,true);for(const value of [OWNER,RECIPIENT,'1000000001 nanoTON','1.000000001 test TON','TON testnet','без payload и stateInit'])assert.ok(fields.includes(value),value);assert.equal(f.port.count('sendTransaction'),0);assert.equal(f.store.saves,0);
  f.byId('ton-amount').value='2';await f.byId('ton-amount').emit('input');assert.equal(f.byId('ton-review-dialog').open,false);assert.equal(f.port.count('sendTransaction'),0);
  await reviewUI(f,'2');await f.byId('ton-review-dialog').emit('cancel');assert.equal(f.byId('ton-review-dialog').open,false);assert.equal(f.port.count('sendTransaction'),0);assert.equal(f.byId('ton-address').textContent,FRIENDLY);f.dispose();
});

test('wallet response is visibly unconfirmed, retry stays disabled and history survives disconnect/export',async()=>{
  const f=fixture();await connectUI(f);await reviewUI(f);await f.byId('ton-confirm-send').click();await flush();
  assert.equal(f.port.count('sendTransaction'),1);assert.equal(f.byId('ton-review-dialog').open,false);assert.equal(f.store.raw.records[0].status,'submitted-unverified');assert.ok(f.byId('ton-status').textContent.includes('ещё не подтверждено'));assert.ok(f.byId('ton-history').textContent.includes('получение не подтверждено'));assert.equal(f.byId('ton-history').textContent.includes('Найдены связанные'),false);assert.equal(f.byId('ton-review').disabled,true);assert.equal(f.byId('ton-amount').disabled,true);
  const before=f.byId('ton-history').textContent;await f.byId('ton-disconnect').click();await flush();assert.equal(f.byId('ton-address').textContent,'Кошелёк не подключён');assert.equal(f.byId('ton-history').textContent,before);assert.equal(f.store.raw.records.length,1);
  await f.byId('ton-export-history').click();await flush();assert.equal(f.blobs.length,1);const exported=await f.blobs[0].text();assert.equal(JSON.parse(exported).records[0].status,'submitted-unverified');assert.equal(exported.includes(BOC),false);assert.equal(exported.includes('"boc"'),false);assert.equal(exported.includes('"messageHash"'),true);
  await f.byId('ton-connect').click();await flush();assert.equal(f.byId('ton-address').textContent,FRIENDLY);assert.equal(f.byId('ton-review').disabled,true);assert.equal(f.port.count('sendTransaction'),1);f.dispose();
});

test('malformed public history disables normal send controls and never overwrites stored bytes',async()=>{
  const store=journal({schema:'unsupported-public-format',records:[]}),f=fixture({store});assert.equal(f.byId('ton-status').textContent.includes('Отправка отключена'),true);await f.consent();
  assert.equal(f.byId('ton-load-wallets').disabled,true);assert.equal(f.byId('ton-review').disabled,true);await f.byId('ton-load-wallets').click();await f.byId('ton-review').click();assert.equal(f.factories,0);assert.equal(f.port.count('sendTransaction'),0);assert.equal(store.saves,0);assert.equal(store.raw.schema,'unsupported-public-format');f.dispose();
});

test('consent revocation during permission approval cannot restore a connected UI',async()=>{
  const port=new Port(),gate=deferred(),entered=deferred();port.handlers.set('connect',async()=>{entered.resolve();await gate.promise;port.account={...ACCOUNT};port.notify();return port.account;});const f=fixture({port});await f.consent();await f.byId('ton-load-wallets').click();
  const connecting=f.byId('ton-connect').click();await entered.promise;await f.consent(false);gate.resolve();await connecting;await flush();assert.equal(f.byId('ton-address').textContent,'Кошелёк не подключён');assert.equal(f.byId('ton-connection-state').textContent,'Не подключён');assert.equal(f.byId('ton-review').disabled,true);assert.equal(port.count('sendTransaction'),0);f.dispose();
});

test('consent revocation during balance preparation cannot open a late transaction review',async()=>{
  const f=fixture();await connectUI(f);const gate=deferred(),entered=deferred();f.port.handlers.set('readBalance',()=>{entered.resolve();return gate.promise;});
  f.byId('ton-recipient').value=RECIPIENT;f.byId('ton-amount').value='1';await f.byId('ton-transfer').emit('submit');await entered.promise;await f.consent(false);gate.resolve({units:10000000000n,observedAt:Date.now()});await flush();
  assert.equal(f.byId('ton-review-dialog').open,false);assert.equal(f.byId('ton-address').textContent,'Кошелёк не подключён');assert.equal(f.port.count('sendTransaction'),0);assert.equal(f.store.saves,0);f.dispose();
});

test('bfcache pagehide cancels an open review while preserving live controls; normal pagehide disposes once',async()=>{
  const f=fixture();await connectUI(f);await reviewUI(f);assert.equal(f.byId('ton-review-dialog').open,true);
  await f.win.emit('pagehide',{persisted:true});assert.equal(f.byId('ton-review-dialog').open,false);assert.equal(f.port.count('dispose'),0);assert.equal(f.byId('ton-address').textContent,FRIENDLY);
  const before=f.port.count('readBalance');await f.byId('ton-refresh').click();assert.equal(f.port.count('readBalance'),before+1);assert.equal(f.port.count('sendTransaction'),0);
  await f.win.emit('pagehide',{persisted:false});assert.equal(f.port.count('dispose'),1);const calls=f.port.calls.length;await f.byId('ton-refresh').click();assert.equal(f.port.calls.length,calls);f.dispose();assert.equal(f.port.count('dispose'),1);
});

test('a late factory result after normal pagehide is disposed without starting registry or account work',async()=>{
  const gate=deferred(),entered=deferred(),port=new Port(),f=fixture({port,factory:()=>{entered.resolve();return gate.promise;}});await f.consent();const loading=f.byId('ton-load-wallets').click();await entered.promise;
  await f.win.emit('pagehide',{persisted:false});gate.resolve(port);await loading;await flush();assert.equal(port.count('dispose'),1);assert.equal(port.count('listWallets'),0);assert.equal(port.count('connect'),0);assert.equal(port.listeners.size,0);f.dispose();
});
