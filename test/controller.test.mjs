// SPDX-License-Identifier: Apache-2.0
import test from 'node:test';
import assert from 'node:assert/strict';
import {EventEmitter} from 'node:events';
import {WalletController} from '../web/controller.mjs';
import {CHAIN} from '../web/domain.mjs';

const OWNER=`0x${'1'.repeat(40)}`, RECIPIENT=`0x${'2'.repeat(40)}`, CONTRACT=`0x${'3'.repeat(40)}`, HASH=`0x${'a'.repeat(64)}`;
const word=n=>`0x${BigInt(n).toString(16).padStart(64,'0')}`;
function deferred(){let resolve,reject;const promise=new Promise((a,b)=>{resolve=a;reject=b;});return {promise,resolve,reject};}
class FakeProvider extends EventEmitter {
  calls=[];handlers=new Map();
  async request({method,params=[]}){
    this.calls.push({method,params:structuredClone(params)});if(this.handlers.has(method))return this.handlers.get(method)(params);
    switch(method){case 'eth_requestAccounts':case 'eth_accounts':return [OWNER];case 'eth_chainId':return CHAIN.id;case 'eth_getBalance':return '0xde0b6b3a7640000';case 'eth_getCode':return '0x6000';case 'eth_call':return params[0].data==='0x313ce567'?word(18):params[0].data.startsWith('0xa9059cbb')?word(1):word(100n*10n**18n);case 'eth_getTransactionCount':return '0x0';case 'eth_blockNumber':return '0x64';case 'eth_estimateGas':return '0x11170';case 'eth_gasPrice':return '0x2';case 'eth_sendTransaction':return HASH;default:throw new Error('Unexpected fake method');}
  }
}
function journal(){let record=null,locked=false;return {load:()=>structuredClone(record),save(value){record=structuredClone(value);},async exclusive(operation){if(locked)throw new Error('Another wallet tab is processing a transfer.');locked=true;try{return await operation();}finally{locked=false;}},get value(){return structuredClone(record?.schema==='yldx.wallet.history.v2'?record.records.at(-1):record);}};}
function setup(store=null){const renders=[];const provider=new FakeProvider();const controller=new WalletController((state,providers)=>renders.push({state,providers}),store);controller.addProvider({info:{uuid:'fake',name:'Test wallet'},provider});return {controller,provider,renders};}
async function prepared(store=null){const f=setup(store);f.controller.setConsent(true);await f.controller.connect('fake');await f.controller.addToken({contract:CONTRACT,label:'LP'});await f.controller.prepare({contract:CONTRACT,recipient:RECIPIENT,amount:'1'});assert.equal(f.controller.state.pending?.status,'review');return f;}

test('provider discovery performs no startup calls and exposes only bounded public identity data',()=>{
  const {controller,provider}=setup();assert.equal(provider.calls.length,0);
  controller.addProvider({info:{uuid:'fake',name:'Duplicate'},provider});assert.equal(controller.providers.length,1);
  controller.addProvider({info:{uuid:'hostile',name:'<img src=x>\n'+'x'.repeat(80)},provider});
  assert.equal(controller.providers[1].name.length,40);assert.equal(controller.providers[1].name.includes('\n'),false);
  assert.deepEqual(Object.keys(controller.providers[1]),['uuid','name']);
  for(let i=0;i<20;i++)controller.addProvider({info:{uuid:`fake-${i}`,name:'Wallet'},provider});assert.equal(controller.providers.length,10);assert.equal(provider.calls.length,0);
});

test('the controller consent boundary blocks direct calls as well as disabled UI controls',async()=>{
  const {controller,provider}=setup();
  for(const invoke of [()=>controller.connect('fake'),()=>controller.refresh(),()=>controller.addToken({contract:CONTRACT,label:'LP'}),()=>controller.prepare({contract:CONTRACT,recipient:RECIPIENT,amount:'1'}),()=>controller.send()]){await invoke();assert.equal(controller.state.error,true);assert.match(controller.state.message,/Allow public-data/);}
  assert.equal(provider.calls.length,0);controller.setConsent(true);await controller.connect('fake');assert.equal(controller.state.account,OWNER);assert.equal(controller.state.connected,true);
  await controller.refresh();assert.equal(controller.state.balance,10n**18n);controller.setConsent(false);const count=provider.calls.length;await controller.refresh();await controller.connect('fake');assert.equal(provider.calls.length,count);assert.equal(controller.state.account,null);assert.equal(controller.state.balance,null);
});

test('consent revoked while connection is pending cannot restore a connected session',async()=>{
  const {controller,provider}=setup();const gate=deferred(),entered=deferred();provider.handlers.set('eth_requestAccounts',()=>{entered.resolve();return gate.promise;});
  controller.setConsent(true);const connecting=controller.connect('fake');await entered.promise;controller.setConsent(false);gate.resolve([OWNER]);await connecting;
  assert.equal(controller.state.account,null);assert.equal(controller.state.connected,false);assert.equal(controller.state.balance,null);assert.equal(provider.calls.length,1);
});

test('synchronous consent revocation before a queued permission call prevents physical provider entry',async()=>{
  const {controller,provider}=setup();controller.setConsent(true);const connecting=controller.connect('fake');controller.setConsent(false);await connecting;
  assert.equal(provider.calls.length,0);assert.equal(controller.state.account,null);assert.equal(controller.state.connected,false);
});

test('revocation while a balance reply is pending discards its late public result',async()=>{
  const {controller,provider}=setup();controller.setConsent(true);await controller.connect('fake');const gate=deferred(),entered=deferred();
  provider.handlers.set('eth_getBalance',()=>{entered.resolve();return gate.promise;});const refreshing=controller.refresh();await entered.promise;controller.setConsent(false);const count=provider.calls.length;gate.resolve('0x123');await refreshing;
  assert.equal(controller.state.balance,null);assert.equal(controller.state.account,null);assert.equal(controller.state.connected,false);assert.equal(provider.calls.length,count);
});

test('the controller retains unknown submissions and blocks token-import, reconnect and disconnect bypasses',async()=>{
  const store=journal();const {controller,provider}=await prepared(store);provider.handlers.set('eth_sendTransaction',()=>{throw new Error('untrusted provider diagnostic with secret-looking text');});
  await controller.send();assert.equal(controller.state.pending.status,'unknown');assert.equal(controller.state.error,true);assert.match(controller.state.message,/unknown/);assert.equal(controller.state.message.includes('secret-looking'),false);
  const count=provider.calls.length;await controller.addToken({contract:CONTRACT,label:'Again'});await controller.connect('fake');controller.disconnect();controller.cancel();await controller.send();
  assert.equal(controller.state.pending.status,'unknown');assert.equal(provider.calls.length,count);assert.equal(store.value.status,'unknown');
});

test('revoking consent after provider submission preserves the entered record and late transaction hash',async()=>{
  const store=journal();const {controller,provider}=await prepared(store);const gate=deferred(),entered=deferred();provider.handlers.set('eth_sendTransaction',()=>{entered.resolve();return gate.promise;});
  const sending=controller.send();await entered.promise;const count=provider.calls.length;
  try {assert.equal(controller.state.pending.status,'awaiting-wallet');controller.setConsent(false);assert.equal(controller.state.pending.status,'awaiting-wallet');}
  finally {gate.resolve(HASH);await sending;}
  assert.equal(controller.state.pending.status,'submitted');assert.equal(controller.state.pending.hash,HASH);assert.equal(controller.state.connected,false);assert.equal(controller.state.account,null);assert.equal(provider.calls.length,count);
  controller.setConsent(true);await controller.connect('fake');assert.equal(controller.state.pending.hash,HASH);assert.equal(provider.calls.length,count);
});

test('a reopened controller restores a durable unresolved submission without requesting accounts',async()=>{
  const store=journal();const first=await prepared(store);first.provider.handlers.set('eth_sendTransaction',()=>{throw new Error('reply lost');});await first.controller.send();
  const next=setup(store);next.controller.setConsent(true);await next.controller.connect('fake');assert.equal(next.controller.state.pending.status,'unknown');assert.equal(next.provider.calls.length,0);assert.equal(next.controller.state.connected,false);
});
