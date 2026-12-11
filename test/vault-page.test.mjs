// SPDX-License-Identifier: Apache-2.0
// DOM lifecycle tests with non-BIP39 marker text; no generated keys or network.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {mountVaultPage} from '../web/vault-page.mjs';
import {writeVaultLaunch,readVaultLaunch,VAULT_LAUNCH_KEY} from '../web/vault-launch.mjs';
class Target{constructor(){this.handlers=new Map();}addEventListener(k,f){const a=this.handlers.get(k)??new Set();a.add(f);this.handlers.set(k,a);}removeEventListener(k,f){this.handlers.get(k)?.delete(f);}fire(k){const e={preventDefault(){this.defaultPrevented=true;}};for(const f of this.handlers.get(k)??[])f(e);return e;}}
class El extends Target{constructor(tag){super();this.tagName=tag.toUpperCase();this.children=[];this._text='';this.attrs={};this.checked=false;if(['INPUT','TEXTAREA'].includes(this.tagName))this.value='';}append(...rows){this.children.push(...rows);}replaceChildren(...rows){this.children=[...rows];}set textContent(v){this._text=String(v);this.children=[];}get textContent(){return this._text+this.children.map(n=>n.textContent).join('');}setAttribute(k,v){this.attrs[k]=String(v);}getContext(){return {fillRect(){},fillStyle:''};}}
const walk=e=>[e,...e.children.flatMap(walk)];
function fixture({locale='en',ticket=true,opener=null}={}){
 const root=new El('main'),doc=new Target(),win=new Target(),map=new Map();doc.documentElement={};doc.visibilityState='visible';doc.getElementById=()=>root;doc.createElement=t=>new El(t);win.isSecureContext=true;win.opener=opener;win.sessionStorage={getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,v),removeItem:k=>map.delete(k)};win.navigator={clipboard:{writeText:async()=>{}}};
 if(ticket)writeVaultLaunch({window:win,account:{status:'browser'},locale});const calls=[];let configuration;
 const state={phase:'empty',address:null,busy:false,error:null,challenge:[]},controller={snapshot:()=>state,hydrate(){configuration.onChange({...state});},prepare(opts){calls.push(['prepare',opts]);return Promise.resolve(true);},backupWords:()=>Array.from({length:24},(_,i)=>'marker'+i),confirmBackup(...a){calls.push(['confirm',...a]);return Promise.resolve(true);},unlock(p){calls.push(['unlock',p]);return Promise.resolve(true);},verifyCurrent:async()=>true,lock(){calls.push(['lock']);},dispose(){calls.push(['dispose']);}};
 const app=mountVaultPage({document:doc,window:win,crypto:{canUseVaultCrypto:()=>true,encodeReceiveQrMatrix:()=>[[true]]},storeFactory:()=>({close:async()=>{},subscribe:()=>()=>{}}),controllerFactory:options=>{configuration=options;return controller;}});
 return {app,root,doc,win,map,calls,all:()=>walk(root),button:text=>walk(root).find(e=>e.tagName==='BUTTON'&&e.textContent===text),emit(next){Object.assign(state,next);configuration.onChange({...state});}};
}
test('launch tickets accept only fresh verified local profile contexts, never launch credentials or an unverified identity',()=>{
 const map=new Map(),win={sessionStorage:{getItem:k=>map.get(k),setItem:(k,v)=>map.set(k,v)}};
 assert.throws(()=>writeVaultLaunch({window:win,account:{status:'checking'},now:1000}));assert.equal(map.size,0);
 writeVaultLaunch({window:win,account:{status:'verified',accountId:'wa_'+'a'.repeat(32)},locale:'ru',now:1000});const raw=map.get(VAULT_LAUNCH_KEY);assert.ok(!raw.includes('initData'));assert.equal(readVaultLaunch({window:win,now:1001}).profileId,'wa_'+'a'.repeat(32));assert.throws(()=>readVaultLaunch({window:win,now:301001}));
 const bad=JSON.parse(raw);bad.extra='authority';map.set(VAULT_LAUNCH_KEY,JSON.stringify(bad));assert.throws(()=>readVaultLaunch({window:win,now:1001}));
});
test('dedicated document loads no Telegram SDK, remote script, form action or Mini App code',()=>{
 const html=readFileSync(new URL('../web/wallet-vault.html',import.meta.url),'utf8'),js=readFileSync(new URL('../web/vault-page.mjs',import.meta.url),'utf8');assert.equal((html.match(/<script/g)??[]).length,1);assert.match(html,/src="\/vault-page.mjs"/);assert.doesNotMatch(html,/https?:|telegram|miniapp\.mjs|iframe|form/i);assert.doesNotMatch(js,/\bfetch\s*\(|XMLHttpRequest|sendBeacon|\.innerHTML\s*=/);
});
test('all four locales offer actual local creation/import only after a valid launch context',()=>{
 for(const [locale,create,importText]of [['en','Create wallet','Import or restore'],['ru','Создать кошелёк','Импорт или восстановление'],['it','Crea portafoglio','Importa o ripristina'],['es','Crear cartera','Importar o restaurar']]){const f=fixture({locale});assert.ok(f.button(create));assert.ok(f.button(importText));assert.equal(f.calls.length,0);f.app.dispose();}
 const invalid=fixture({ticket:false});assert.equal(invalid.calls.length,0);assert.match(invalid.root.textContent,/Open this screen from YLDX/);assert.equal(invalid.all().filter(n=>n.tagName==='INPUT').length,0);invalid.app.dispose();
});
test('cancel scrubs detached password nodes and invalidates their stale submit handlers',()=>{
 const f=fixture();f.button('Create wallet').fire('click');const form=f.all().find(n=>n.tagName==='FORM'),inputs=f.all().filter(n=>n.tagName==='INPUT');inputs.forEach(n=>n.value='public-unit-password');f.button('Back').fire('click');assert.ok(inputs.every(n=>n.value===''));form.fire('submit');assert.equal(f.calls.length,0);f.app.dispose();
});
test('submit passes marker credentials once then clears DOM; invalid detached submit cannot repeat it',()=>{
 const f=fixture();f.button('Create wallet').fire('click');const form=f.all().find(n=>n.tagName==='FORM'),inputs=f.all().filter(n=>n.tagName==='INPUT');inputs.forEach(n=>n.value='public-unit-password');form.fire('submit');assert.equal(f.calls.length,1);assert.ok(inputs.every(n=>n.value===''));f.emit({phase:'preparing',busy:true});form.fire('submit');assert.equal(f.calls.length,1);f.app.dispose();
});
test('backup next/suspend/dispose scrub detached word nodes and fence old handlers',()=>{
 const f=fixture();f.emit({phase:'backup',address:'0x'+'1'.repeat(40),challenge:[0,1,2],busy:false});const words=f.all().filter(n=>n.tagName==='SPAN'&&/^marker/.test(n.textContent)),next=f.button('I wrote down my words');assert.equal(words.length,24);next.fire('click');assert.ok(words.every(n=>n.textContent===''));const form=f.all().find(n=>n.tagName==='FORM'),inputs=f.all().filter(n=>n.tagName==='INPUT'&&n.type==='password');inputs.forEach(n=>n.value='marker');f.win.fire('blur');assert.ok(inputs.every(n=>n.value===''));assert.match(f.root.textContent,/Open this screen from YLDX/);assert.equal(f.map.has(VAULT_LAUNCH_KEY),false);form.fire('submit');assert.equal(f.calls.filter(v=>v[0]==='confirm').length,0);next.fire('click');assert.match(f.root.textContent,/Open this screen from YLDX/);f.app.dispose();assert.equal(f.root.textContent,'');
});
test('hidden document hides saved address and always needs a fresh launch rather than another Telegram user fallback',()=>{
 const f=fixture();f.emit({phase:'ready',address:'0x'+'1'.repeat(40),busy:false});assert.match(f.root.textContent,/0x1111/);f.doc.visibilityState='hidden';f.doc.fire('visibilitychange');assert.doesNotMatch(f.root.textContent,/0x1111/);assert.equal(f.map.has(VAULT_LAUNCH_KEY),false);f.doc.visibilityState='visible';f.doc.fire('visibilitychange');assert.match(f.root.textContent,/Open this screen from YLDX/);f.app.dispose();
});

test('opener-bearing entry never mounts a secret form or a controller',()=>{const f=fixture({opener:{}});assert.equal(f.calls.length,0);assert.equal(f.all().filter(n=>n.tagName==='INPUT').length,0);assert.match(f.root.textContent,/Open this screen from YLDX/);f.app.dispose();});
