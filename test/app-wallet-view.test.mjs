// SPDX-License-Identifier: Apache-2.0
// Public synthetic identifiers, pure DOM/port mocks. NEVER FUND these fixtures.
import test from 'node:test';
import assert from 'node:assert/strict';
import {setImmediate as nextTurn} from 'node:timers/promises';
import {createAppWallet} from '../web/app-wallet-view.mjs';
import {parseTonAccount} from '../web/ton-domain.mjs';

const OWNER='0:'+'1'.repeat(64),OTHER='0:'+'2'.repeat(64),ACCOUNT={chain:'-3',address:OWNER};
const FRIENDLY=parseTonAccount(ACCOUNT).friendly,RECIPIENT=parseTonAccount({chain:'-3',address:OTHER}).friendly;
const BOC=Buffer.from([0xb5,0xee,0x9c,0x72,0,1,2]).toString('base64');
const NOW=1700000000000;
function deferred(){let resolve,reject;const promise=new Promise((yes,no)=>{resolve=yes;reject=no;});return {promise,resolve,reject};}
async function flush(){await nextTurn();await nextTurn();}
class Target{
  listeners=new Map();
  addEventListener(type,fn){if(!this.listeners.has(type))this.listeners.set(type,new Set());this.listeners.get(type).add(fn);}
  removeEventListener(type,fn){this.listeners.get(type)?.delete(fn);}
  emit(type,extra={}){const event={type,preventDefault(){},...extra};return Promise.all([...(this.listeners.get(type)??[])].map(fn=>fn(event)));}
}
class Element extends Target{
  children=[];_text='';disabled=false;checked=false;value='';attributes=new Map();className='';
  constructor(tag='div'){super();this.tagName=tag.toUpperCase();}
  set textContent(value){this._text=String(value??'');this.children=[];}
  get textContent(){return this._text+this.children.map(child=>typeof child==='string'?child:child.textContent).join('');}
  append(...children){this.children.push(...children);}
  replaceChildren(...children){this._text='';this.children=[...children];}
  setAttribute(name,value){this.attributes.set(name,String(value));}
  getAttribute(name){return this.attributes.get(name)??null;}
  removeAttribute(name){this.attributes.delete(name);}
  click(){return this.disabled?Promise.resolve():this.emit('click');}
}
function journal(initial=null){let value=structuredClone(initial),locked=false;return {
  loads:0,saves:0,load(){this.loads++;return structuredClone(value);},save(next){this.saves++;value=structuredClone(next);},
  async exclusive(operation){if(locked)throw new Error('Other fixture tab');locked=true;try{return await operation();}finally{locked=false;}},
  get raw(){return structuredClone(value);},
};}
class Port{
  account=null;listeners=new Set();calls=[];handlers=new Map();link=null;
  subscribe(fn){this.listeners.add(fn);return()=>this.listeners.delete(fn);}
  notify(){for(const fn of this.listeners)fn(this.account);}
  async run(method,argument){this.calls.push({method,argument:structuredClone(argument)});if(this.handlers.has(method))return this.handlers.get(method)(argument);
    if(method==='listWallets')return [{key:'available',name:'Fixture Wallet',available:true,reason:''},{key:'unsupported',name:'Unsupported fixture',available:false,reason:'Unavailable here'}];
    if(method==='connect'){this.account={...ACCOUNT};this.notify();return this.account;}
    if(method==='disconnect'){this.account=null;this.notify();return;}
    if(method==='readBalance')return {units:10000000000n,observedAt:NOW};
    if(method==='sendTransaction')return {boc:BOC};
    if(method==='messageIdentity')return 'a'.repeat(64);
    if(method==='reconcile')return {status:'UNCONFIRMED',reason:'NO_OBSERVATION'};
    throw new Error('Unexpected public fixture operation');
  }
  listWallets(){return this.run('listWallets');}connect(key){return this.run('connect',key);}disconnect(){return this.run('disconnect');}
  readBalance(raw){return this.run('readBalance',raw);}sendTransaction(request){return this.run('sendTransaction',request);}
  messageIdentity(boc,request){return this.run('messageIdentity',{boc,request});}reconcile(record){return this.run('reconcile',record);}
  isUserRejected(){return false;}
  dispose(){this.account=null;this.listeners.clear();this.calls.push({method:'dispose'});}
  count(method){return this.calls.filter(call=>call.method===method).length;}
}
function all(node){return [node,...node.children.filter(child=>typeof child!=='string').flatMap(all)];}
function fixture({store=journal(),port=new Port(),factory,locale='ru'}={}){
  const win=new Target(),created=[],clipboard=[],changes=[],sheets=[];
  const doc={createElement(tag){const element=new Element(tag);created.push(element);return element;}};
  win.location={origin:'https://wallet.yldx.ai'};win.navigator={clipboard:{async writeText(value){clipboard.push(value);}}};
  let factories=0,currentSheet=null;
  const view=createAppWallet({document:doc,window:win,journal:store,now:()=>NOW,...(locale===null?{}:{getLocale:()=>locale}),
    createPort:async onLink=>{factories++;port.link=onLink;return factory?factory(onLink):port;},
    showSheet(options){const container=new Element(),sheet={options,container,closed:false};sheets.push(sheet);currentSheet=sheet;options.render(container);return()=>{if(sheet.closed)return;sheet.closed=true;options.onClose?.();};},
    onChange:state=>changes.push(structuredClone(state)),
  });
  const byAction=action=>{const matches=all(currentSheet.container).filter(el=>el.getAttribute('data-wallet-action')===action);assert.equal(matches.length,1,'Expected one action '+action);return matches[0];};
  return {view,port,store,win,created,clipboard,changes,sheets,byAction,get factories(){return factories;},get sheet(){return currentSheet;},close(){currentSheet.closed=true;currentSheet.options.onClose?.();},
    setLocale(value){locale=value;},async consent(value=true){const el=byAction('consent');el.checked=value;await el.emit('change');await flush();},
  };
}
async function connect(f){f.view.openConnect();await f.consent();await f.byAction('load').click();await f.byAction('connect').click();await flush();}
async function prepare(f,amount='1'){f.view.openSend();const recipient=f.byAction('recipient'),value=f.byAction('amount');recipient.value=RECIPIENT;value.value=amount;await recipient.emit('input');await value.emit('input');await f.byAction('transfer-form').emit('submit');await flush();}

test('construction and opening every sheet perform no SDK/registry/account/balance calls',async()=>{
  const f=fixture();assert.equal(f.factories,0);assert.deepEqual(f.port.calls,[]);assert.deepEqual(f.view.snapshot(),{account:null,balance:null,history:[],busy:false,balanceReadFailed:false});
  for(const name of ['openReceive','openSend','openHistory','openConnect'])f.view[name]();
  assert.equal(f.factories,0);assert.deepEqual(f.port.calls,[]);assert.equal(f.byAction('load').disabled,true);
  await f.byAction('load').emit('click');assert.equal(f.factories,0);
  await f.consent();assert.equal(f.factories,0);await f.byAction('load').click();assert.equal(f.factories,1);assert.equal(f.port.count('listWallets'),1);assert.equal(f.port.count('connect'),0);assert.equal(f.port.count('readBalance'),0);
  const choices=f.byAction('wallet-choice');assert.equal(choices.children.length,2);assert.equal(choices.children[1].disabled,true);assert.ok(choices.children[1].textContent.includes('Unsupported fixture'));f.view.dispose();
});

test('connection approval is separate from loading and external link navigation requires another user click',async()=>{
  const f=fixture(),gate=deferred(),entered=deferred();f.port.handlers.set('connect',async()=>{f.port.link({url:'https://wallet.example.invalid/connect',name:'Fixture Wallet'});entered.resolve();await gate.promise;f.port.account={...ACCOUNT};f.port.notify();return f.port.account;});
  f.view.openConnect();await f.consent();await f.byAction('load').click();const connecting=f.byAction('connect').click();await entered.promise;
  const link=f.byAction('approval-link');assert.equal(link.href,'https://wallet.example.invalid/connect');assert.equal(link.target,'_blank');assert.equal(link.rel,'noopener noreferrer');assert.equal(f.port.count('connect'),1);assert.equal(f.port.count('readBalance'),0);assert.equal(f.view.snapshot().account,null);
  gate.resolve();await connecting;assert.equal(f.view.snapshot().account.address,OWNER);assert.equal(f.view.snapshot().balance,null);assert.equal(f.port.count('sendTransaction'),0);f.view.dispose();
});

test('receive copies the full public testnet address; balance refresh is explicit and home refresh works with no sheet',async()=>{
  const f=fixture();await connect(f);assert.equal(f.port.count('readBalance'),0);f.view.openReceive();assert.ok(f.sheet.container.textContent.includes(FRIENDLY));assert.deepEqual(f.clipboard,[]);
  await f.byAction('copy-address').click();assert.deepEqual(f.clipboard,[FRIENDLY]);assert.ok(f.sheet.container.textContent.includes('скопирован'));
  await f.byAction('refresh').click();assert.equal(f.port.count('readBalance'),1);assert.deepEqual(f.view.snapshot().balance,{units:10000000000n,observedAt:NOW});
  f.close();await f.view.refreshBalance();assert.equal(f.port.count('readBalance'),2);assert.equal(f.changes.at(-1).balance.observedAt,NOW);assert.equal(f.changes.at(-1).busy,false);f.view.dispose();
});

test('exact review is visible before a send; cancel and a closed sheet cannot dispatch the old confirmation',async()=>{
  const f=fixture();await connect(f);await prepare(f,'1.000000001');const text=f.sheet.container.textContent;
  for(const value of [OWNER,RECIPIENT,'1000000001 nanoTON','1.000000001 test TON','TON testnet','Без payload и stateInit'])assert.ok(text.includes(value),value);
  assert.equal(f.port.count('sendTransaction'),0);assert.equal(f.store.saves,0);await f.byAction('cancel-review').click();assert.ok(f.byAction('transfer-form'));assert.equal(f.port.count('sendTransaction'),0);
  await prepare(f);const old=f.byAction('confirm-send');f.close();await old.emit('click');assert.equal(f.port.count('sendTransaction'),0);assert.equal(f.store.saves,0);f.view.dispose();
});

test('wallet response remains unconfirmed and one saved reservation blocks sending across navigation/disconnect',async()=>{
  const f=fixture();await connect(f);await prepare(f);await f.byAction('confirm-send').click();await flush();
  assert.equal(f.port.count('sendTransaction'),1);assert.equal(f.store.raw.records[0].status,'submitted-unverified');assert.ok(f.sheet.container.textContent.includes('получение ещё не подтверждено')||f.sheet.container.textContent.includes('Получение ещё не подтверждено'));
  f.view.openSend();assert.ok(f.sheet.container.textContent.includes('Новая отправка заблокирована'));assert.equal(all(f.sheet.container).some(el=>el.getAttribute('data-wallet-action')==='transfer-form'),false);
  f.view.openHistory();assert.ok(f.sheet.container.textContent.includes('получение не подтверждено'));await f.byAction('copy-history').click();const exported=f.clipboard.at(-1);assert.equal(exported.includes(BOC),false);assert.equal(exported.includes('"boc"'),false);assert.equal(JSON.parse(exported).records[0].messageHash,'a'.repeat(64));
  await f.view.disconnect();assert.equal(f.view.snapshot().account,null);assert.equal(f.view.snapshot().history.length,1);assert.equal(f.store.raw.records[0].status,'submitted-unverified');assert.equal(f.port.count('sendTransaction'),1);f.view.dispose();
});

test('uncertain send is reserved and never retried automatically; history reconciliation cannot invent receipt',async()=>{
  const f=fixture();f.port.handlers.set('sendTransaction',()=>{throw new Error('Private vendor response must not enter the UI');});await connect(f);await prepare(f);await f.byAction('confirm-send').click();
  assert.equal(f.port.count('sendTransaction'),1);assert.equal(f.store.raw.records[0].status,'unknown');assert.ok(f.sheet.container.textContent.includes('не повторяйте перевод'));assert.equal(f.sheet.container.textContent.includes('Private vendor'),false);f.view.openHistory();assert.ok(f.sheet.container.textContent.includes('повтор заблокирован'));assert.equal(f.port.count('reconcile'),0);f.view.dispose();
  const second=fixture();await connect(second);await prepare(second);await second.byAction('confirm-send').click();second.view.openHistory();const id=second.store.raw.records[0].id;await second.byAction('reconcile-'+id).click();assert.equal(second.port.count('reconcile'),1);assert.equal(second.store.raw.records[0].status,'unknown');assert.equal(second.sheet.container.textContent.includes('Найдены связанные'),false);assert.equal(second.port.count('sendTransaction'),1);second.view.dispose();
});

test('revoking and granting consent during factory loading never revives that obsolete SDK result',async()=>{
  const gate=deferred(),entered=deferred(),port=new Port(),f=fixture({port,factory:()=>{entered.resolve();return gate.promise;}});f.view.openConnect();await f.consent();const loading=f.byAction('load').click();await entered.promise;
  await f.consent(false);await f.consent(true);gate.resolve(port);await loading;assert.equal(port.count('dispose'),1);assert.equal(port.count('listWallets'),0);assert.equal(port.count('connect'),0);assert.equal(f.view.snapshot().account,null);f.view.dispose();
});

test('closed sheet and disposal fence late factories before registry access',async()=>{
  for(const ending of ['close','dispose']){
    const gate=deferred(),entered=deferred(),port=new Port(),f=fixture({port,factory:()=>{entered.resolve();return gate.promise;}});f.view.openConnect();await f.consent();const loading=f.byAction('load').click();await entered.promise;
    if(ending==='close')f.close();else f.view.dispose();gate.resolve(port);await loading;assert.equal(port.count('dispose'),1);assert.equal(port.count('listWallets'),0);assert.equal(port.listeners.size,0);assert.equal(f.view.snapshot().account,null);f.view.dispose();
  }
});

test('registry loading after revocation cannot present a late picker or connect',async()=>{
  const f=fixture(),gate=deferred(),entered=deferred();f.port.handlers.set('listWallets',()=>{entered.resolve();return gate.promise;});f.view.openConnect();await f.consent();const loading=f.byAction('load').click();await entered.promise;await f.consent(false);await f.consent(true);gate.resolve([{key:'late',name:'Late fixture',available:true,reason:''}]);await loading;
  assert.equal(all(f.sheet.container).some(el=>el.getAttribute('data-wallet-action')==='wallet-choice'),false);assert.equal(f.port.count('connect'),0);f.view.dispose();
});

test('closing a permission sheet invalidates the approval epoch and cleans a late connection',async()=>{
  const f=fixture(),gate=deferred(),entered=deferred();f.port.handlers.set('connect',async()=>{entered.resolve();await gate.promise;f.port.account={...ACCOUNT};f.port.notify();return f.port.account;});f.view.openConnect();await f.consent();await f.byAction('load').click();const connecting=f.byAction('connect').click();await entered.promise;
  f.close();f.view.openReceive();gate.resolve();await connecting;await flush();assert.equal(f.view.snapshot().account,null);assert.equal(f.port.account,null);assert.ok(f.sheet.container.textContent.includes('не подключён'));assert.equal(f.port.count('readBalance'),0);assert.equal(f.port.count('sendTransaction'),0);assert.equal(f.port.count('disconnect'),1);f.view.dispose();
});

test('closing transfer preparation fences a late balance and no review or signing appears',async()=>{
  const f=fixture();await connect(f);const gate=deferred(),entered=deferred();f.port.handlers.set('readBalance',()=>{entered.resolve();return gate.promise;});f.view.openSend();f.byAction('recipient').value=RECIPIENT;f.byAction('amount').value='1';const preparing=f.byAction('transfer-form').emit('submit');await entered.promise;f.close();f.view.openHistory();gate.resolve({units:10000000000n,observedAt:NOW});await preparing;
  assert.equal(f.port.count('sendTransaction'),0);assert.equal(f.store.saves,0);assert.equal(all(f.sheet.container).some(el=>el.getAttribute('data-wallet-action')==='confirm-send'),false);f.view.openSend();assert.ok(f.byAction('transfer-form'));f.view.dispose();
});

test('wrong network never becomes a connected account; malformed history is preserved without loading the SDK',async()=>{
  const wrong=fixture();wrong.port.handlers.set('connect',()=>{wrong.port.account={chain:'-239',address:OWNER};return wrong.port.account;});wrong.view.openConnect();await wrong.consent();await wrong.byAction('load').click();await wrong.byAction('connect').click();assert.equal(wrong.view.snapshot().account,null);assert.equal(wrong.port.count('readBalance'),0);assert.equal(wrong.port.count('sendTransaction'),0);wrong.view.dispose();
  const store=journal({schema:'unsupported-public-format',records:[]}),f=fixture({store});f.view.openConnect();await f.consent();assert.equal(f.byAction('load').disabled,true);await f.byAction('load').emit('click');assert.equal(f.factories,0);assert.equal(store.saves,0);assert.equal(store.raw.schema,'unsupported-public-format');assert.ok(f.sheet.container.textContent.includes('сохранённые записи не удалены'));f.view.dispose();
});

test('invalid recipient/amount cannot reach the wallet; errors are localized without raw SDK details',async()=>{
  const f=fixture();await connect(f);f.view.openSend();f.byAction('recipient').value='0xnot-ton';f.byAction('amount').value='1';await f.byAction('transfer-form').emit('submit');assert.ok(f.sheet.container.textContent.includes('контрольную сумму'));assert.equal(f.port.count('readBalance'),0);assert.equal(f.port.count('sendTransaction'),0);
  f.byAction('recipient').value=RECIPIENT;f.byAction('amount').value='0.0000000001';await f.byAction('transfer-form').emit('submit');assert.ok(f.sheet.container.textContent.includes('не более 9'));assert.equal(f.port.count('sendTransaction'),0);f.view.dispose();
  const en=fixture({locale:'en'});en.view.openConnect();assert.equal(en.sheet.options.title,'Connect wallet');assert.ok(en.sheet.container.textContent.includes('recovery phrase'));await connect(en);en.view.openReceive();assert.equal(en.sheet.options.title,'Receive test TON');assert.ok(en.sheet.container.textContent.includes('Do not send real assets'));en.view.dispose();
});

test('bfcache cancels review but retains connection; ordinary pagehide disposes transport once',async()=>{
  const f=fixture();await connect(f);await prepare(f);assert.ok(f.byAction('confirm-send'));await f.win.emit('pagehide',{persisted:true});assert.ok(f.byAction('transfer-form'));assert.equal(f.view.snapshot().account.address,OWNER);assert.equal(f.port.count('dispose'),0);
  await f.win.emit('pagehide',{persisted:false});assert.equal(f.port.count('dispose'),1);const calls=f.port.calls.length;await f.view.refreshBalance();f.view.openConnect();f.view.dispose();assert.equal(f.port.calls.length,calls);assert.equal(f.port.listeners.size,0);
});

// Mainnet observation is a separate public read and never a connected signer.
async function watchConsent(f,address=OWNER){f.view.openMainnetBalance();const input=f.byAction('watch-address');input.value=address;await input.emit('input');const check=f.byAction('watch-consent');check.checked=true;await check.emit('change');}
const mainnetResponse=(overrides={})=>new Response(JSON.stringify({network:'-239',address:OWNER,nanoTon:'0',...overrides}),{headers:{'content-type':'application/json'}});
test('mainnet viewer requires explicit address and separate public-read consent without SDK authority',async()=>{
 const f=fixture();let reads=0;f.win.fetch=async()=>{reads++;return mainnetResponse();};f.view.openMainnetBalance();assert.match(f.sheet.options.description,/mainnet.*просмотр/);assert.equal(reads,0);await f.byAction('watch-balance').emit('click');assert.equal(reads,0);
 const check=f.byAction('watch-consent');check.checked=true;await check.emit('change');for(const invalid of ['','secret recovery phrase',FRIENDLY,'https://example.com']){const input=f.byAction('watch-address');input.value=invalid;await input.emit('input');await f.byAction('watch-balance').emit('click');assert.equal(reads,0);}
 assert.equal(f.factories,0);assert.deepEqual(f.port.calls,[]);assert.equal(f.store.saves,0);f.view.dispose();
});
test('mainnet observation preserves exact units and observed zero without changing testnet account or journal',async()=>{
 const f=fixture(),calls=[];f.win.fetch=async(u,o)=>{calls.push({u:new URL(u),o});return mainnetResponse({nanoTon:'9007199254740993'});};await watchConsent(f);await f.byAction('watch-balance').click();
 assert.match(f.sheet.container.textContent,/9007199\.254740993 TON/);assert.match(f.sheet.container.textContent,/Toncenter/);assert.match(f.sheet.container.textContent,/2023-/);assert.equal(calls.length,1);assert.equal(calls[0].u.origin,'https://wallet.yldx.ai');assert.equal(calls[0].u.pathname,'/api/ton/mainnet/balance');assert.deepEqual([...calls[0].u.searchParams],[['address',OWNER]]);assert.equal(calls[0].o.credentials,'omit');assert.equal(calls[0].o.redirect,'error');assert.equal(calls[0].o.body,undefined);
 assert.equal(f.view.snapshot().account,null);assert.equal(f.view.snapshot().balance,null);assert.equal(f.store.saves,0);assert.equal(f.factories,0);
 f.win.fetch=async()=>mainnetResponse();await f.byAction('watch-balance').click();assert.match(f.sheet.container.textContent,/0 TON/);assert.match(f.sheet.container.textContent,/2023-/);f.view.dispose();
});
test('wrong network, address, provider failure, overflow and excessive bodies remain unavailable',async()=>{
 for(const response of [mainnetResponse({network:'-3'}),mainnetResponse({address:OTHER}),mainnetResponse({nanoTon:'18446744073709551616'}),mainnetResponse({nanoTon:0}),mainnetResponse({nanoTon:'01'}),new Response('provider secret',{status:429}),new Response('x'.repeat(4097),{headers:{'content-type':'application/json'}})]){
  const f=fixture({locale:'en'});f.win.fetch=async()=>response;await watchConsent(f);await f.byAction('watch-balance').click();assert.match(f.sheet.container.textContent,/Balance unavailable/);assert.doesNotMatch(f.sheet.container.textContent,/0 TON|provider secret/);assert.equal(f.view.snapshot().balance,null);assert.equal(f.store.saves,0);f.view.dispose();
 }
});
test('closing or changing a mainnet lookup aborts and fences late data without retry or hidden requests',async()=>{
 const gate=deferred(),f=fixture();let reads=0,signal;f.win.fetch=async(u,o)=>{reads++;signal=o.signal;return gate.promise;};await watchConsent(f);const pending=f.byAction('watch-balance').click();await flush();const oldSheet=f.sheet;f.close();assert.equal(signal.aborted,true);f.view.openReceive();gate.resolve(mainnetResponse({nanoTon:'5000000000'}));await pending;assert.doesNotMatch(f.sheet.container.textContent,/5 TON/);assert.equal(reads,1);assert.equal(f.factories,0);assert.equal(f.store.saves,0);assert.equal(oldSheet.closed,true);f.view.dispose();
 const g=fixture(),late=deferred();let count=0;g.win.fetch=async()=>{count++;return late.promise;};await watchConsent(g);const request=g.byAction('watch-balance').click();const input=g.byAction('watch-address');input.value=OTHER;await input.emit('input');late.resolve(mainnetResponse());await request;assert.doesNotMatch(g.sheet.container.textContent,/0 TON/);assert.equal(count,1);g.view.dispose();
});


test('failed explicit refresh retains the dated observation with a failure state until a genuine new success',async()=>{
  const f=fixture();await connect(f);f.close();await f.view.refreshBalance();const observed=f.view.snapshot().balance;
  f.port.handlers.set('readBalance',()=>{throw new Error('SYNTHETIC_OFFLINE_FAILURE');});await f.view.refreshBalance();
  assert.deepEqual(f.view.snapshot().balance,observed);assert.equal(f.view.snapshot().balanceReadFailed,true);assert.equal(f.view.snapshot().busy,false);assert.equal(f.port.count('sendTransaction'),0);
  f.view.openReceive();assert.match(f.sheet.container.textContent,/прежнее наблюдение/);f.close();assert.equal(f.view.snapshot().balanceReadFailed,true);
  f.port.handlers.delete('readBalance');await f.view.refreshBalance();assert.equal(f.view.snapshot().balanceReadFailed,false);await f.view.disconnect();assert.equal(f.view.snapshot().balanceReadFailed,false);f.view.dispose();
});

test('full public history identifies sender, local id and timestamps and offers explicit connection after disconnect',async()=>{
  const f=fixture();await connect(f);await prepare(f);await f.byAction('confirm-send').click();const saved=f.store.raw.records[0];await f.view.disconnect();f.view.openHistory();
  for(const text of [saved.owner,saved.recipient,saved.id,new Date(saved.createdAt*1000).toISOString(),new Date(saved.updatedAt*1000).toISOString()])assert.ok(f.sheet.container.textContent.includes(text),text);
  assert.ok(f.byAction('history-connect'));assert.equal(f.port.count('sendTransaction'),1);await f.byAction('history-connect').click();assert.equal(f.sheet.options.title,'Подключить кошелёк');assert.equal(f.port.count('connect'),1);f.view.dispose();
});

const LANGUAGE_EXPECTATIONS={
  en:{connect:'Connect wallet',load:'Show wallets',scope:'Do not enter a recovery phrase',receive:'Receive test TON',receiveNote:'Do not send real assets',review:'Review the transfer',cancel:'Cancel review',badAddress:'checksum',badAmount:'at most 9 decimal places',balanceFailure:'previous one, not a fresh check',history:'TON history',owner:'Sender:',created:'Created:',manual:'no verified message hash',connection:'Saved records remain readable without connecting',uncertain:'Unknown outcome · retry blocked',unknown:'Balance unavailable. This is not a zero balance.',mainnet:'TON mainnet · read only'},
  it:{connect:'Collega portafoglio',load:'Mostra portafogli',scope:'Non inserire qui una frase di recupero',receive:'Ricevi test TON',receiveNote:'Non inviare asset reali',review:'Verifica il trasferimento',cancel:'Annulla verifica',badAddress:'checksum',badAmount:'al massimo 9 cifre decimali',balanceFailure:'non è una verifica aggiornata né un saldo pari a zero',history:'Cronologia TON',owner:'Mittente:',created:'Creato:',manual:'non ha un hash del messaggio verificato',connection:'I dati salvati restano leggibili senza collegamento',uncertain:'Esito sconosciuto · nuovo tentativo bloccato',unknown:'Saldo non disponibile. Non significa che sia zero.',mainnet:'TON mainnet · sola lettura'},
  es:{connect:'Conectar cartera',load:'Mostrar carteras',scope:'No introduzcas aquí una frase de recuperación',receive:'Recibir test TON',receiveNote:'No envíes activos reales',review:'Revisa la transferencia',cancel:'Cancelar revisión',badAddress:'suma de comprobación',badAmount:'un máximo de 9 decimales',balanceFailure:'no es una comprobación reciente ni un saldo cero',history:'Historial TON',owner:'Remitente:',created:'Creado:',manual:'no tiene un hash de mensaje verificado',connection:'Los registros guardados se pueden leer sin conexión',uncertain:'Resultado desconocido · reintento bloqueado',unknown:'Saldo no disponible. Esto no significa que sea cero.',mainnet:'TON mainnet · solo lectura'},
  ru:{connect:'Подключить кошелёк',load:'Показать кошельки',scope:'Seed-фразу сюда вводить не нужно',receive:'Получить test TON',receiveNote:'Не отправляйте реальные активы',review:'Проверьте перевод',cancel:'Отменить проверку',badAddress:'контрольную сумму',badAmount:'не более 9 знаков',balanceFailure:'это не свежая проверка и не нулевой баланс',history:'История TON',owner:'Отправитель:',created:'Создано:',manual:'нет проверенного хэша сообщения',connection:'Записи доступны без подключения',uncertain:'Результат неизвестен · повтор заблокирован',unknown:'Баланс недоступен. Это не нулевой баланс.',mainnet:'TON mainnet · только просмотр'},
};

test('English is the default and unsupported runtime locales fall back to English without initiating authority',()=>{
  for(const locale of [null,'de','en-US','toString',undefined]){
    const f=fixture({locale:locale===undefined?'unsupported':locale});f.view.openConnect();assert.equal(f.sheet.options.title,'Connect wallet');assert.equal(f.byAction('load').textContent,'Show wallets');assert.equal(f.byAction('load').disabled,true);assert.match(f.sheet.container.textContent,/Do not enter a recovery phrase/);assert.equal(f.factories,0);assert.deepEqual(f.port.calls,[]);assert.equal(f.store.saves,0);f.view.dispose();
  }
});

test('four languages cover consent, receive, exact review, validation and stale-balance warnings with identical safety boundaries',async()=>{
  for(const [locale,copy]of Object.entries(LANGUAGE_EXPECTATIONS)){
    const f=fixture({locale});f.view.openConnect();assert.equal(f.sheet.options.title,copy.connect);assert.equal(f.byAction('load').textContent,copy.load);assert.ok(f.sheet.container.textContent.includes(copy.scope));assert.equal(f.factories,0);assert.equal(f.byAction('load').disabled,true);await connect(f);
    f.view.openReceive();assert.equal(f.sheet.options.title,copy.receive);assert.ok(f.sheet.container.textContent.includes(copy.receiveNote));assert.match(f.sheet.container.textContent,/—/);assert.equal(f.port.count('readBalance'),0);
    f.view.openSend();f.byAction('recipient').value='invalid';f.byAction('amount').value='1';await f.byAction('transfer-form').emit('submit');assert.ok(f.sheet.container.textContent.includes(copy.badAddress));assert.equal(f.port.count('readBalance'),0);
    f.byAction('recipient').value=RECIPIENT;f.byAction('amount').value='0.0000000001';await f.byAction('transfer-form').emit('submit');assert.ok(f.sheet.container.textContent.includes(copy.badAmount));assert.equal(f.port.count('sendTransaction'),0);
    await prepare(f,'1.000000001');assert.ok(f.sheet.container.textContent.includes(copy.review));assert.ok(f.sheet.container.textContent.includes('1000000001 nanoTON'));assert.ok(f.sheet.container.textContent.includes(OWNER));assert.ok(f.sheet.container.textContent.includes(RECIPIENT));assert.equal(f.byAction('cancel-review').textContent,copy.cancel);assert.equal(f.port.count('sendTransaction'),0);assert.equal(f.store.saves,0);await f.byAction('cancel-review').click();
    await f.view.refreshBalance();const observed=f.view.snapshot().balance;f.port.handlers.set('readBalance',()=>{throw new Error('PRIVATE_VENDOR_DETAIL');});await f.view.refreshBalance();f.view.openReceive();assert.deepEqual(f.view.snapshot().balance,observed);assert.equal(f.view.snapshot().balanceReadFailed,true);assert.ok(f.sheet.container.textContent.includes(copy.balanceFailure));assert.equal(f.sheet.container.textContent.includes('PRIVATE_VENDOR_DETAIL'),false);assert.equal(f.port.count('sendTransaction'),0);assert.equal(f.store.saves,0);f.view.dispose();
  }
});

test('all four localized histories preserve unknown reservations, public record identity and manual-review gates',async()=>{
  for(const [locale,copy]of Object.entries(LANGUAGE_EXPECTATIONS)){
    const f=fixture({locale});f.port.handlers.set('sendTransaction',()=>{throw new Error('PRIVATE_UNKNOWN_RESULT');});await connect(f);await prepare(f);await f.byAction('confirm-send').click();const saved=f.store.raw.records[0];assert.equal(saved.status,'unknown');assert.equal(f.port.count('sendTransaction'),1);await f.view.disconnect();f.view.openHistory();
    assert.equal(f.sheet.options.title,copy.history);for(const text of [copy.owner,copy.created,copy.manual,copy.connection,copy.uncertain,saved.owner,saved.recipient,saved.id])assert.ok(f.sheet.container.textContent.includes(text),locale+': '+text);assert.equal(f.sheet.container.textContent.includes('PRIVATE_UNKNOWN_RESULT'),false);assert.ok(f.byAction('history-connect'));assert.equal(f.port.count('reconcile'),0);assert.equal(f.store.raw.records[0].status,'unknown');assert.equal(f.port.count('sendTransaction'),1);f.view.dispose();
  }
});

test('localized mainnet public reads distinguish failed lookups from observed zero without signer or journal authority',async()=>{
  for(const [locale,copy]of Object.entries(LANGUAGE_EXPECTATIONS)){
    const f=fixture({locale});let reads=0;f.win.fetch=async()=>{reads++;throw new Error('PRIVATE_VENDOR_DETAIL');};f.view.openMainnetBalance();assert.equal(f.sheet.options.description,copy.mainnet);assert.equal(reads,0);await watchConsent(f);await f.byAction('watch-balance').click();assert.ok(f.sheet.container.textContent.includes(copy.unknown));assert.doesNotMatch(f.sheet.container.textContent,/0 TON|PRIVATE_VENDOR_DETAIL/);
    f.win.fetch=async()=>{reads++;return mainnetResponse();};await f.byAction('watch-balance').click();assert.match(f.sheet.container.textContent,/0 TON/);assert.match(f.sheet.container.textContent,/2023-/);assert.equal(reads,2);assert.equal(f.view.snapshot().account,null);assert.equal(f.view.snapshot().balance,null);assert.equal(f.factories,0);assert.equal(f.store.saves,0);assert.deepEqual(f.port.calls,[]);f.view.dispose();
  }
});
