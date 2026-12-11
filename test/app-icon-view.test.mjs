// SPDX-License-Identifier: Apache-2.0
import test from 'node:test';
import assert from 'node:assert/strict';
import {APP_ICON_SLOTS,mountAppIcon} from '../web/app-icon-view.mjs';
class Element{
  constructor(tag='span'){this.tagName=tag.toUpperCase();this.attributes=new Map();this.children=[];this.listeners=new Map();this.className='';}
  setAttribute(k,v){this.attributes.set(k,String(v));}getAttribute(k){return this.attributes.get(k)??null;}removeAttribute(k){this.attributes.delete(k);}
  append(...items){this.children.push(...items);}replaceChildren(...items){this.children=[...items];}
  addEventListener(k,f){if(!this.listeners.has(k))this.listeners.set(k,new Set());this.listeners.get(k).add(f);}removeEventListener(k,f){this.listeners.get(k)?.delete(f);}
  fire(k){for(const f of [...this.listeners.get(k)??[]])f();}
}
function fixture(id='cards',imageDefaults={},fallback='▰'){
 const frame=new Element();frame.className='existing';const doc={createElement(tag){const el=new Element(tag);if(tag==='img')Object.assign(el,imageDefaults);return el;}};
 for(const name of ['cookie','defaultView','location'])Object.defineProperty(doc,name,{get(){assert.fail('No account, identity or network context access');}});
 const dispose=mountAppIcon({document:doc,container:frame,id,fallback});return {frame,dispose,image:frame.children[0].children[1],symbol:frame.children[0].children[0]};
}
test('all fifteen original atlas slots and fixed aliases use only one exact first-party asset',()=>{
 assert.equal(Object.keys(APP_ICON_SLOTS).length,15);
 assert.deepEqual(APP_ICON_SLOTS.vpn,[4,2]);
 for(const id of Object.keys(APP_ICON_SLOTS)){const f=fixture(id);assert.equal(f.frame.getAttribute('data-icon-sprite'),id);assert.equal(f.image.getAttribute('src'),'./service-icons-3d.png');assert.equal(f.image.getAttribute('alt'),'');assert.equal(f.frame.getAttribute('aria-hidden'),'true');assert.equal(f.frame.getAttribute('data-icon-state'),'loading');assert.ok(f.symbol.textContent);f.dispose();}
 for(const [id,resolved]of Object.entries({premium:'stars','bank-topup':'receive',qr:'cards','post-rewards':'stars'})){const f=fixture(id);assert.equal(f.frame.getAttribute('data-icon-sprite'),resolved);f.dispose();}
});
test('unknown or hostile identifiers cannot become an image path or HTML and retain a visible fallback',()=>{
 for(const id of ['https://untrusted.invalid/a.png','../secret','__proto__','constructor',null,{}]){const f=fixture(id,{},'<unsafe>');assert.equal(f.image,undefined);assert.equal(f.frame.getAttribute('data-icon-state'),'fallback');assert.equal(f.symbol.textContent,'<unsafe>');assert.equal(f.frame.getAttribute('data-icon-sprite'),null);f.dispose();}
});
test('only an exact decoded atlas hides fallback and blocked, malformed and cached errors stay visible',()=>{
 const ready=fixture();Object.assign(ready.image,{naturalWidth:1619,naturalHeight:971});ready.image.fire('load');assert.equal(ready.frame.getAttribute('data-icon-state'),'ready');
 for(const event of ['load','error'])assert.equal(ready.image.listeners.get(event).size,0);
 const failed=fixture();failed.image.fire('error');assert.equal(failed.frame.getAttribute('data-icon-state'),'fallback');
 const wrong=fixture();Object.assign(wrong.image,{naturalWidth:1,naturalHeight:1});wrong.image.fire('load');assert.equal(wrong.frame.getAttribute('data-icon-state'),'fallback');
 const cached=fixture('stars',{complete:true,naturalWidth:1619,naturalHeight:971});assert.equal(cached.frame.getAttribute('data-icon-state'),'ready');
 const missing=fixture('stars',{complete:true,naturalWidth:0,naturalHeight:0});assert.equal(missing.frame.getAttribute('data-icon-state'),'fallback');
 for(const f of [ready,failed,wrong,cached,missing])f.dispose();
});
test('disposal removes both pending handlers and prevents stale completion without retry or ambient APIs',()=>{
 const f=fixture();f.dispose();f.dispose();Object.assign(f.image,{naturalWidth:1619,naturalHeight:971});f.image.fire('load');f.image.fire('error');assert.equal(f.frame.getAttribute('data-icon-state'),'loading');
 for(const event of ['load','error'])assert.equal(f.image.listeners.get(event).size,0);
 assert.equal(f.image.getAttribute('src'),'./service-icons-3d.png');assert.equal(f.frame.className,'existing app-art-icon');assert.doesNotThrow(()=>mountAppIcon()());
});
