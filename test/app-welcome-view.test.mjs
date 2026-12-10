// SPDX-License-Identifier: Apache-2.0
// Candidate-only tests. No production source, SDK, network or wallet authority.
import test from 'node:test';
import assert from 'node:assert/strict';
import {APP_WELCOME_COPY,mountAppWelcome} from '../web/app-welcome-view.mjs';
class Target{
  constructor(){this.listeners=new Map();}
  addEventListener(type,fn){if(!this.listeners.has(type))this.listeners.set(type,new Set());this.listeners.get(type).add(fn);}
  removeEventListener(type,fn){this.listeners.get(type)?.delete(fn);}
  fire(type,extra={}){const event={type,detail:1,preventDefault(){},...extra};for(const fn of [...this.listeners.get(type)??[]])fn(event);}
}
class Element extends Target{
  constructor(tag,doc){super();this.tagName=tag.toUpperCase();this.doc=doc;this.children=[];this.parentNode=null;this.attributes=new Map();this._text='';this.complete=false;this.naturalWidth=0;this.style={values:new Map(),setProperty:(name,value)=>this.style.values.set(name,String(value))};}
  append(...items){for(const item of items){item.parentNode=this;this.children.push(item);}}
  replaceChildren(...items){for(const item of this.children)item.parentNode=null;this.children=[];this._text='';this.append(...items);}
  remove(){if(!this.parentNode)return;this.parentNode.children=this.parentNode.children.filter(item=>item!==this);this.parentNode=null;}
  get textContent(){return this._text+this.children.map(item=>item.textContent).join('');}
  set textContent(value){this.replaceChildren();this._text=String(value);}
  set innerHTML(_){assert.fail('Only safe native DOM text');}
  setAttribute(name,value){this.attributes.set(name,String(value));}getAttribute(name){return this.attributes.get(name)??null;}removeAttribute(name){this.attributes.delete(name);}
  getBoundingClientRect(){return {left:20,top:30,width:200,height:200};}
}
const all=node=>[node,...node.children.flatMap(all)],action=(host,id)=>all(host).find(item=>item.getAttribute('data-welcome-action')===id),image=(host,name)=>all(host).find(item=>item.className==='app-intro-'+name),message=host=>all(host).find(item=>item.className==='app-intro-message'),handlers=host=>all(host).reduce((sum,item)=>sum+[...item.listeners.values()].reduce((n,set)=>n+set.size,0),0);
function fixture(options={}){
  const media=new Target();media.matches=options.systemReduce===true;const timers=new Map();let sequence=0,locale=options.locale??'en',motion=options.motion??'system';const creates=[],enters=[];
  const doc={createElement(tag){assert.equal(['input','form','iframe','script','a','canvas'].includes(tag),false);creates.push(tag);const element=new Element(tag,doc);if(tag==='img'&&options.cached!==undefined){element.complete=true;element.naturalWidth=options.cached?900:0;}return element;},createElementNS(namespace,tag){assert.equal(namespace,'http://www.w3.org/2000/svg');assert.ok(['svg','circle','polyline'].includes(tag));return new Element(tag,doc);}},scope={matchMedia(query){assert.equal(query,'(prefers-reduced-motion: reduce)');return media;},setTimeout(fn,delay){assert.equal(delay,850);const id=++sequence;timers.set(id,fn);return id;},clearTimeout(id){timers.delete(id);}};
  for(const name of ['fetch','localStorage','sessionStorage','Telegram','open','navigator'])Object.defineProperty(scope,name,{get(){assert.fail('No ambient I/O or authority: '+name);}});
  const host=new Element('dialog',doc);host.setAttribute('aria-labelledby','original-title');const view=mountAppWelcome({document:doc,window:scope,container:host,getLocale:()=>locale,getReducedMotion:()=>motion,shellReady:options.shellReady===true,onEnter:()=>{enters.push('enter');options.onEnter?.();}});
  return {host,doc,scope,media,timers,enters,creates,view,act:id=>action(host,id),image:name=>image(host,name),setLocale:value=>{locale=value;},setMotion:value=>{motion=value;}};
}
test('all four complete locales use English fallback without balance, earnings or security claims',()=>{
  for(const language of ['en','it','es','ru']){const c=APP_WELCOME_COPY[language];assert.deepEqual(Object.keys(c).sort(),Object.keys(APP_WELCOME_COPY.en).sort());assert.ok(Object.values(c).every(value=>typeof value==='string'&&value.length));const f=fixture({locale:language});assert.equal(f.host.children[0].getAttribute('lang'),language);assert.ok(f.host.textContent.includes(c.title));assert.ok(f.host.textContent.includes(c.boundary));assert.equal(/100%|USDT|guaranteed|защищён|гарант/i.test(f.host.textContent),false);if(language!=='ru')assert.equal(/[А-Яа-яЁё]/.test(f.host.textContent),false);f.view.dispose();}
  const f=fixture({locale:'unknown'});assert.equal(f.host.children[0].getAttribute('lang'),'en');assert.ok(f.host.textContent.includes(APP_WELCOME_COPY.en.title));f.view.dispose();
});
test('mount requests no authority, SDK, network API or storage and uses only the existing original artwork',()=>{
  const f=fixture();assert.deepEqual(f.enters,[]);assert.equal(f.timers.size,0);assert.equal(f.image('mage').src,'./defiguru-strategist.webp');assert.equal(f.image('brain').src,'./defiguru-brain.webp');assert.equal(all(f.host).filter(item=>item.tagName==='IMG').length,2);assert.equal(all(f.host).filter(item=>item.tagName==='SVG').length,1);assert.equal(f.image('mage').getAttribute('aria-hidden'),'true');assert.equal(f.host.getAttribute('aria-labelledby'),'app-intro-title');f.view.dispose();
});
test('readiness follows only the real shell and image events, never an elapsed fake percentage',()=>{
  const f=fixture();assert.equal(message(f.host).textContent,APP_WELCOME_COPY.en.preparing);assert.equal(f.view.snapshot().shell,'loading');f.view.setShellReady(true);assert.equal(message(f.host).textContent,APP_WELCOME_COPY.en.artLoading);
  f.image('mage').naturalWidth=900;f.image('mage').fire('load');assert.equal(f.view.snapshot().mage,'ready');assert.equal(message(f.host).textContent,APP_WELCOME_COPY.en.artLoading);
  f.image('brain').naturalWidth=1000;f.image('brain').fire('load');assert.equal(message(f.host).textContent,APP_WELCOME_COPY.en.ready);assert.equal(f.timers.size,0);assert.equal(f.host.textContent.includes('%'),false);f.view.setShellReady('true');assert.equal(f.view.snapshot().shell,'ready');f.view.setShellReady(false);assert.equal(message(f.host).textContent,APP_WELCOME_COPY.en.preparing);f.view.dispose();
});
test('cached successful and failed images are actual observations with a usable immediate entry',()=>{
  for(const cached of [true,false]){const f=fixture({cached,shellReady:true});assert.equal(f.view.snapshot().mage,cached?'ready':'unavailable');assert.equal(f.view.snapshot().brain,cached?'ready':'unavailable');assert.equal(message(f.host).textContent,APP_WELCOME_COPY.en[cached?'ready':'artUnavailable']);assert.equal(f.act('enter').disabled,undefined);f.act('enter').fire('click');assert.deepEqual(f.enters,['enter']);assert.equal(f.view.snapshot().disposed,true);assert.equal(f.host.children.length,0);}
});
test('quick entry stays available during artwork loading and fires once without wallet or consent actions',()=>{
  const f=fixture(),old=f.host.children[0],entry=f.act('enter');entry.fire('click');entry.fire('click');assert.equal(f.view.enter(),false);assert.deepEqual(f.enters,['enter']);assert.equal(handlers(old),0);assert.equal(f.host.getAttribute('aria-labelledby'),'original-title');f.view.dispose();
});
test('failed artwork is honest and cannot block entry or invent security success',()=>{
  const f=fixture({shellReady:true});f.image('mage').fire('error');f.image('brain').fire('error');assert.equal(message(f.host).textContent,APP_WELCOME_COPY.en.artUnavailable);assert.equal(f.view.snapshot().mage,'unavailable');assert.equal(all(f.host).find(item=>item.className==='app-intro-status').getAttribute('data-state'),'partial');f.view.enter();assert.deepEqual(f.enters,['enter']);
});
test('repeated taps have a hard three-burst bound and purely visual cleanup timers',()=>{
  const f=fixture(),scene=f.act('constellation');for(let i=0;i<30;i++)scene.fire('click',{clientX:i%2?Infinity:-900,clientY:999999});assert.equal(f.view.snapshot().activeBursts,3);assert.equal(f.timers.size,3);assert.equal(all(f.host).filter(item=>item.className==='app-intro-spark').length,18);
  for(const burst of all(f.host).filter(item=>item.className==='app-intro-burst')){assert.ok(['50%','4%'].includes(burst.style.values.get('--spark-x')));assert.equal(burst.style.values.get('--spark-y'),'96%');}for(const fn of [...f.timers.values()])fn();assert.equal(f.view.snapshot().activeBursts,0);assert.equal(f.timers.size,0);assert.deepEqual(f.enters,[]);assert.equal(f.view.snapshot().shell,'loading');f.view.dispose();
});
test('keyboard interaction lights the same constellation at its centre with no navigation side effect',()=>{
  const f=fixture();f.act('constellation').fire('click',{detail:0,clientX:0,clientY:0});const burst=all(f.host).find(item=>item.className==='app-intro-burst');assert.equal(burst.style.values.get('--spark-x'),'50%');assert.equal(burst.style.values.get('--spark-y'),'50%');assert.equal(f.act('constellation').getAttribute('data-engaged'),'true');assert.deepEqual(f.enters,[]);f.view.dispose();
});
test('explicit and system reduced motion use a static interactive constellation with no effect timers',()=>{
  for(const option of [{motion:'reduce'},{systemReduce:true}]){const f=fixture(option);f.act('constellation').fire('click');assert.equal(f.view.snapshot().reducedMotion,true);assert.equal(f.view.snapshot().activeBursts,0);assert.equal(f.timers.size,0);assert.equal(f.act('constellation').getAttribute('data-engaged'),'true');assert.equal(f.host.children[0].getAttribute('data-reduced-motion'),'true');f.view.dispose();}
});
test('changing motion or language preserves real image readiness and removes active effects without reloading artwork',()=>{
  const f=fixture({shellReady:true});f.image('mage').naturalWidth=900;f.image('mage').fire('load');const image=f.image('mage');f.act('constellation').fire('click');assert.equal(f.timers.size,1);f.media.matches=true;f.media.fire('change');assert.equal(f.timers.size,0);assert.equal(f.view.snapshot().activeBursts,0);f.setLocale('it');f.view.refresh();assert.equal(f.image('mage'),image);assert.equal(f.view.snapshot().mage,'ready');assert.ok(f.host.textContent.includes(APP_WELCOME_COPY.it.title));assert.equal(message(f.host).textContent,APP_WELCOME_COPY.it.artLoading);f.setMotion('reduce');f.media.matches=false;f.view.refresh();assert.equal(f.view.snapshot().reducedMotion,true);f.view.dispose();
});
test('dispose cancels timers and presentation listeners; late image events and stale taps cannot change state or enter',()=>{
  const f=fixture(),root=f.host.children[0],mage=f.image('mage'),scene=f.act('constellation'),entry=f.act('enter');scene.fire('click');const stale=[...f.timers.values()];f.view.dispose();const before=f.view.snapshot();assert.equal(f.timers.size,0);assert.equal(handlers(root),0);assert.equal(f.media.listeners.get('change').size,0);mage.naturalWidth=900;mage.fire('load');scene.fire('click');entry.fire('click');for(const fn of stale)fn();f.view.refresh();f.view.setShellReady(true);assert.deepEqual(f.view.snapshot(),before);assert.deepEqual(f.enters,[]);assert.equal(f.host.children.length,0);
});
test('failed local entry callback shows a retry message and does not leave a permanent disabled gate',()=>{
  let attempts=0;const f=fixture({onEnter(){if(++attempts===1)throw new Error('synthetic local navigation failure');}});assert.equal(f.view.enter(),false);assert.equal(message(f.host).textContent,APP_WELCOME_COPY.en.failed);assert.equal(f.view.snapshot().entered,false);assert.equal(f.view.enter(),true);assert.equal(attempts,2);assert.equal(f.view.snapshot().disposed,true);
});
test('missing capabilities keep the quick-entry fallback and disposal preserves unrelated later content',()=>{
  const f=fixture();const extra=new Element('p',f.doc);extra.textContent='Other owner';f.host.append(extra);f.host.setAttribute('aria-labelledby','new-owner');f.view.dispose();assert.equal(f.host.children[0],extra);assert.equal(f.host.getAttribute('aria-labelledby'),'new-owner');const inert=mountAppWelcome();assert.equal(inert.enter(),false);assert.equal(inert.snapshot(),null);inert.dispose();
});
