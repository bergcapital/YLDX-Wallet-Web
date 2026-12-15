// SPDX-License-Identifier: Apache-2.0
// Local shell lifecycle tests with injected feature boundaries. No SDK, network,
// wallet connection, signing, transfer submission or Telegram identity access.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {mountMiniApp} from '../web/miniapp.mjs';
import {createAppProfileStore,DEFAULT_APP_PREFERENCES,APP_PROFILE_SCHEMA,APP_PROFILE_STORAGE_KEY} from '../web/app-profile-domain.mjs';

const HTML=readFileSync(new URL('../web/miniapp.html',import.meta.url),'utf8');
const INDEX=readFileSync(new URL('../web/index.html',import.meta.url),'utf8');
const CSS=readFileSync(new URL('../web/miniapp.css',import.meta.url),'utf8');
class Target{
  constructor(){this.listeners=new Map();}
  addEventListener(type,fn){if(!this.listeners.has(type))this.listeners.set(type,new Set());this.listeners.get(type).add(fn);}
  removeEventListener(type,fn){this.listeners.get(type)?.delete(fn);}
  dispatchEvent(event){for(const fn of [...this.listeners.get(event.type)??[]])fn(event);return !event.defaultPrevented;}
  fire(type,extra={}){const event={type,preventDefault(){this.defaultPrevented=true;},...extra};for(const fn of [...this.listeners.get(type)??[]])fn(event);return event;}
}
class Element extends Target{
  constructor(tag,doc){super();this.tagName=tag.toUpperCase();this.doc=doc;this.children=[];this.attributes=new Map();this.dataset={};this.hidden=false;this.disabled=false;this.open=false;this._text='';}
  get textContent(){return this._text+this.children.map(child=>child.textContent).join('');}
  set textContent(value){this._text=String(value);this.replaceChildren();}
  get isConnected(){return this.connected===true||this.parent?.isConnected===true;}
  setAttribute(name,value){this.attributes.set(name,String(value));if(name.startsWith('data-'))this.dataset[name.slice(5).replace(/-([a-z])/g,(_,letter)=>letter.toUpperCase())]=String(value);}
  getAttribute(name){return this.attributes.get(name)??null;}
  removeAttribute(name){this.attributes.delete(name);}
  append(...children){for(const child of children){child.parent=this;this.children.push(child);}}
  appendChild(child){this.append(child);return child;}
  replaceChildren(...children){for(const child of this.children)child.parent=null;this.children=[];this.append(...children);}
  querySelectorAll(selector){const key=({'[data-action]':'action','[data-jump]':'jump'})[selector];if(key)return this.children.filter(child=>Object.hasOwn(child.dataset,key));throw new Error('Unsupported test selector '+selector);}
  focus(){if(this.isConnected){this.doc.activeElement=this;this.doc.focusLog.push(this);}}
  click(){if(!this.disabled)this.fire('click');}
  showModal(){if(this.open)throw new Error('Dialog is already open');this.open=true;this.showCount=(this.showCount??0)+1;}
  close(){if(!this.open)return;this.open=false;this.closeCount=(this.closeCount??0)+1;this.fire('close');}
}
function dom(html=HTML){
  const doc={focusLog:[],ids:new Map(),tabs:new Map(),jumps:new Map(),labels:new Map(),ecosystem:new Map(),spriteFrames:[],activeElement:null};
  doc.documentElement=new Element('html',doc);doc.documentElement.connected=true;doc.createElement=tag=>new Element(tag,doc);
  for(const match of html.matchAll(/<([a-z][a-z0-9-]*)\b[^>]*\bid="([^"]+)"[^>]*>/gi)){
    const el=doc.createElement(match[1]);el.id=match[2];if(/\bhidden(?:\s|>|=)/.test(match[0]))el.hidden=true;doc.ids.set(el.id,el);doc.documentElement.append(el);
    for(const attribute of match[0].matchAll(/\b(data-balance-(?:state|currency))="([^"]*)"/g))el.setAttribute(attribute[1],attribute[2]);
  }
  for(const match of html.matchAll(/data-tab="([^"]+)"/g)){
    const el=doc.createElement('button');el.setAttribute('data-tab',match[1]);if(match[1]==='home')el.setAttribute('aria-current','page');doc.tabs.set(match[1],el);doc.documentElement.append(el);
  }
  for(const match of html.matchAll(/data-jump="([^"]+)"/g)){
    const el=doc.createElement('button');el.setAttribute('data-jump',match[1]);if(match[1]==='home')el.setAttribute('aria-current','page');doc.jumps.set(match[1],el);doc.ids.get('app-desktop-nav').append(el);
  }
  for(const match of html.matchAll(/data-nav-label="([^"]+)"/g)){
    const el=doc.createElement('span');el.setAttribute('data-nav-label',match[1]);doc.labels.set(match[1],el);doc.documentElement.append(el);
  }
  for(const match of html.matchAll(/data-action="([^"]+)"/g)){
    const el=doc.createElement('button');el.setAttribute('data-action',match[1]);doc.ids.get('app-quick-actions').append(el);
    const icon=new RegExp('data-action="'+match[1]+'"><span data-icon-sprite="([^"]+)"[^>]*>([^<]*)<').exec(html);
    if(icon){const frame=doc.createElement('span');frame.setAttribute('data-icon-sprite',icon[1]);frame.textContent=icon[2];el.append(frame);doc.spriteFrames.push(frame);}
  }
  for(const match of html.matchAll(/<(button|a)\b[^>]*data-ecosystem="([^"]+)"[^>]*>/g)){const el=doc.createElement(match[1]);el.setAttribute('data-ecosystem',match[2]);doc.ecosystem.set(match[2],el);doc.documentElement.append(el);}
  doc.querySelectorAll=selector=>selector==='[data-ecosystem]'?[...doc.ecosystem.values()]:selector==='[data-icon-sprite]'?doc.spriteFrames:[];
  doc.getElementById=id=>doc.ids.get(id)??null;
  doc.querySelector=selector=>{const match=/^\[data-(tab|nav-label)="([^"]+)"\]$/.exec(selector);if(!match)throw new Error('Unsupported test selector '+selector);return (match[1]==='tab'?doc.tabs:doc.labels).get(match[2])??null;};
  return doc;
}
function fixture(options={}){
  const document=dom(options.html??HTML),window=new Target(),map=new Map([['yldx-ton-testnet-transfer-v1','TON_FENCE'],['yldx-transfer-journal','EVM_FENCE']]),reads=[],writes=[];
  if(options.imageDefaults){const create=document.createElement;document.createElement=tag=>{const el=create(tag);if(tag==='img')Object.assign(el,options.imageDefaults);return el;};}
  const storage={getItem(key){reads.push(key);return map.get(key)??null;},setItem(key,value){writes.push(key);map.set(key,value);},removeItem(key){writes.push(key);map.delete(key);},clear(){assert.fail('The shell must never clear site data.');}};
  window.localStorage=storage;window.sessionStorage=storage;window.location={origin:'https://wallet.yldx.ai'};if(options.topLevel)window.parent=window;window.scrolls=[];window.scrollTo=target=>window.scrolls.push(target);window.navigator={clipboard:{writeText:async()=>{}}};
  window.fetch=options.fetch??(()=>assert.fail('The shell must never automatically fetch except signed account bootstrap.'));window.open=()=>assert.fail('The shell must never automatically open a wallet.');
  Object.defineProperty(window,'Telegram',{get(){return options.telegram;}});
  const calls={wallet:[],services:[],profile:[],ecosystem:[],disposed:{wallet:0,services:0,profile:0}};let walletOptions,profileOptions,serviceOptions,ecosystemOptions;
  let state={account:null,balance:null,history:[],busy:false,...options.state};
  const walletFactory=configuration=>{
    calls.wallet.push('mount');walletOptions=configuration;
    return {snapshot:()=>state,openConnect(){calls.wallet.push('connect');configuration.showSheet({title:'Connect',render:host=>host.append(document.createElement('p'))});},openReceive(){calls.wallet.push('receive');},openSend(){calls.wallet.push('send');},openHistory(){calls.wallet.push('history');},openMainnetBalance(){calls.wallet.push('watch-mainnet');},refreshBalance(){calls.wallet.push('refresh');return options.refresh?.();},dispose(){calls.disposed.wallet++;}};
  };
  const servicesFactory=configuration=>{serviceOptions=configuration;calls.services.push('mount');return {open(id){calls.services.push(id);configuration.showSheet({title:'Service '+id});},handleBack(){return options.serviceBack?.()===true;},dispose(){calls.disposed.services++;}};};
  const profileMount=configuration=>{profileOptions=configuration;calls.profile.push('mount');const dispose=()=>{calls.disposed.profile++;};dispose.refresh=()=>{};return dispose;};
  const ecosystemFactory=configuration=>{ecosystemOptions=configuration;let opened=false;return {open(id){opened=true;calls.ecosystem.push('open:'+id);configuration.container.hidden=false;return true;},setLocale(locale){calls.ecosystem.push('locale:'+locale);},close(){opened=false;configuration.container.hidden=true;},handleBack(){if(!opened)return false;opened=false;configuration.onBack();return true;},isOpen:()=>opened,dispose(){opened=false;calls.ecosystem.push('dispose');}};};
  if(!options.emptyProfile&&!options.noProfileStore)map.set(APP_PROFILE_STORAGE_KEY,JSON.stringify({schema:APP_PROFILE_SCHEMA,preferences:{...DEFAULT_APP_PREFERENCES,locale:options.locale??'ru'},addresses:[]}));
  for(const [key,value]of options.stored??[])map.set(key,value);
  const suppliedStore=options.noProfileStore?undefined:options.profileStore??createAppProfileStore(storage);
  const app=mountMiniApp({document,window,profileStore:suppliedStore,walletFactory,servicesFactory,ecosystemFactory,profileMount,welcome:options.welcome===true,portfolioMount:options.portfolioMount,now:options.now??(()=>1800000000000)});
  const walk=node=>[node,...node.children.flatMap(walk)];
  return {document,window,map,reads,writes,calls,app,store:suppliedStore,tool:id=>walk(document.getElementById('app-profile-content')).find(el=>el.getAttribute('data-profile-tool')===id),ecosystem:id=>document.ecosystem.get(id),ecosystemOptions:()=>ecosystemOptions,by:id=>document.getElementById(id),tab:id=>document.tabs.get(id),jump:id=>document.jumps.get(id),quick:id=>document.getElementById('app-quick-actions').children.find(el=>el.dataset.action===id),walletOptions:()=>walletOptions,profileOptions:()=>profileOptions,serviceOptions:()=>serviceOptions,setState(next){state={...state,...next};walletOptions.onChange();}};
}
const walk=node=>[node,...node.children.flatMap(walk)];
function enableDeveloper(f){f.tab('profile').click();f.tool('developer').click();walk(f.by('app-sheet-content')).find(row=>row.getAttribute('data-developer-action')==='enable').click();f.by('app-sheet-close').click();}
const ACCOUNT={chain:'-3',address:'0:'+'1'.repeat(64),friendly:'0Q'+'A'.repeat(46)};

test('local wallet entry requires an explicit action and carries only fresh local context, never a launch credential',()=>{
 for(const html of [HTML,INDEX]){
  const f=fixture({html,locale:'en'}),paths=[];f.window.location.assign=value=>paths.push(value);
  assert.equal(f.map.has('yldx:local-vault:launch:v1'),false);assert.equal(paths.length,0);
  f.by('app-local-wallet').click();assert.deepEqual(paths,['/wallet-vault.html']);
  const value=JSON.parse(f.map.get('yldx:local-vault:launch:v1'));
  assert.equal(value.profileId,'browser-v1');assert.equal(value.locale,'en');assert.ok(!JSON.stringify(value).includes('initData'));f.app.dispose();
 }
});

test('browser mount does not request wallet authority, balances or provider services before a user action',()=>{
  const f=fixture();assert.deepEqual(f.calls.wallet,['mount']);assert.deepEqual(f.calls.services,[]);assert.deepEqual(f.calls.profile,[]);assert.equal(f.by('app-balance-value').textContent,'$0.00');assert.equal(f.by('app-refresh').disabled,true);
  assert.match(f.by('app-account').textContent,/Добавить адрес/);assert.equal(f.writes.length,0);assert.equal(f.map.get('yldx-ton-testnet-transfer-v1'),'TON_FENCE');assert.equal(f.map.get('yldx-transfer-journal'),'EVM_FENCE');f.app.dispose();
});

test('disconnected USD zero is an empty portfolio display, separate from native TON, on both entry pages',()=>{
  for(const html of [HTML,INDEX]){
    const f=fixture({html});
    for(const id of ['app-balance-value','app-asset-amount','app-context-balance'])assert.equal(f.by(id).getAttribute('data-balance-state'),'disconnected');
    assert.equal(f.by('app-balance-value').textContent,'$0.00');assert.equal(f.by('app-balance-value').getAttribute('data-balance-currency'),'USD');assert.equal(f.by('app-asset-amount').textContent,'0 TON');assert.equal(f.by('app-context-balance').textContent,'0 TON');
    for(const id of ['app-asset-amount','app-context-balance'])assert.equal(f.by(id).getAttribute('data-balance-currency'),'TON');
    assert.equal(f.by('app-balance-context').textContent,'Добавьте адрес, чтобы увидеть активы.');assert.equal(f.app.snapshot().account,null);assert.equal(f.app.snapshot().balance,null);assert.deepEqual(f.calls.wallet,['mount']);assert.equal(f.writes.length,0);
    f.tab('profile').click();f.profileOptions().onPreferences({...DEFAULT_APP_PREFERENCES,locale:'en'});assert.equal(f.by('app-balance-context').textContent,'Add an address to view your assets.');
    // A stale amount without a connected account cannot become an observation.
    f.setState({balance:{units:7000000000n,observedAt:1800000000000}});assert.equal(f.by('app-balance-value').textContent,'$0.00');assert.equal(f.by('app-balance-value').getAttribute('data-balance-state'),'disconnected');f.app.dispose();
  }
});

test('connected USD valuation stays unavailable while a genuine native zero has its own timestamp',()=>{const f=fixture({state:{account:ACCOUNT,balance:{units:0n,observedAt:1800000000000}}});assert.equal(f.by('app-balance-value').textContent,'$0.00');assert.equal(f.by('app-asset-amount').textContent,'0 TON');assert.equal(f.by('app-asset-amount').getAttribute('data-balance-state'),'observed');assert.equal(f.by('app-testnet-assets').hidden,true);assert.equal(f.by('app-home-history').hidden,true);assert.deepEqual(f.calls.wallet,['mount']);f.app.dispose();});

test('hidden balance conceals disconnected zero and connected unknown without changing their meaning',()=>{const f=fixture();f.by('app-hide-balance').click();assert.equal(f.by('app-balance-value').textContent,'••••');f.setState({account:ACCOUNT,balance:null});assert.equal(f.by('app-balance-value').textContent,'••••');f.by('app-hide-balance').click();assert.equal(f.by('app-balance-value').textContent,'$0.00');assert.equal(f.by('app-balance-value').getAttribute('data-balance-state'),'disconnected');assert.equal(f.by('app-testnet-assets').hidden,true);f.app.dispose();});

test('all four locales keep a USD total independent of native testnet quantity, observation and failure',()=>{for(const locale of ['en','it','es','ru']){const f=fixture({locale,state:{account:ACCOUNT,balance:{units:1234567890n,observedAt:1800000000000},usdBalance:'1234567890'}});assert.equal(f.by('app-balance-value').textContent,'$0.00');assert.equal(f.by('app-asset-amount').textContent,'1.23456789 TON');assert.equal(f.by('app-testnet-assets').hidden,true);f.setState({balanceReadFailed:true});assert.equal(f.by('app-balance-value').textContent,'$0.00');assert.equal(f.by('app-asset-amount').getAttribute('data-balance-state'),'stale');assert.equal(f.document.documentElement.lang,locale);assert.deepEqual(f.calls.wallet,['mount']);f.app.dispose();}});

test('both static entry pages identify the headline as USD and keep native TON in the asset and network panel',()=>{
  for(const html of [HTML,INDEX]){
    assert.match(html,/<span id="app-balance-label">Total balance<\/span>/);
    assert.match(html,/<span id="app-balance-value"[^>]*data-balance-currency="USD"[^>]*>\$0\.00<\/span><small>USD<\/small>/);
    for(const id of ['app-asset-amount','app-context-balance'])assert.match(html,new RegExp('id="'+id+'"[^>]*data-balance-currency="TON"[^>]*>0 TON<'));
    assert.ok(html.includes('id="app-asset-context"'));assert.ok(html.includes('id="app-context-balance-observation"'));
  }
});

test('ten compact home services use bilingual fixed identities without availability or reward badges',()=>{
  const f=fixture(),tiles=()=>f.by('app-tools').children,labels=()=>tiles().map(tile=>tile.children.find(child=>child.tagName==='STRONG').textContent);
  assert.deepEqual(tiles().map(tile=>tile.getAttribute('data-service-id')),['cards','sbp','esim','stars','bank-withdraw','play','steam','referrals','onchain','promo']);
  assert.deepEqual(labels(),['Карты','СБП','eSIM','Stars','На карту','Play','Steam','Друзья','В блокчейн','Промокод']);
  assert.equal(tiles().some(tile=>tile.children.some(child=>child.tagName==='SMALL')),false);assert.equal(f.by('app-tools').textContent.includes('Не подключено'),false);assert.deepEqual(f.calls.services,[]);
  f.tab('profile').click();f.profileOptions().onPreferences({...DEFAULT_APP_PREFERENCES,locale:'en'});assert.deepEqual(labels(),['Cards','SBP','eSIM','Stars','To card','Play','Steam','Friends','Onchain','Promo']);assert.equal(f.by('app-tools').textContent.includes('Not connected'),false);assert.deepEqual(f.calls.wallet,['mount']);f.app.dispose();
});

test('service and quick-action art keeps visible fallback until exact local image load and on blocked or invalid images',()=>{
  const f=fixture(),frames=f.by('app-tools').children.map(tile=>tile.children[0]),image=frame=>frame.children[0].children.find(el=>el.tagName==='IMG');
  for(const frame of [...frames,...f.document.spriteFrames]){
    assert.equal(frame.getAttribute('data-icon-state'),'loading');assert.ok(frame.children[0].children[0].textContent.length>0);
    assert.equal(image(frame).getAttribute('src'),'./service-icons-3d.png');assert.equal(image(frame).getAttribute('alt'),'');assert.equal(frame.getAttribute('aria-hidden'),'true');
  }
  Object.assign(image(frames[0]),{naturalWidth:1619,naturalHeight:971});image(frames[0]).fire('load');assert.equal(frames[0].getAttribute('data-icon-state'),'ready');
  image(frames[1]).fire('error');assert.equal(frames[1].getAttribute('data-icon-state'),'fallback');assert.ok(frames[1].children[0].children[0].textContent);
  Object.assign(image(frames[2]),{naturalWidth:1,naturalHeight:1});image(frames[2]).fire('load');assert.equal(frames[2].getAttribute('data-icon-state'),'fallback');
  for(const frame of frames.slice(0,3))for(const event of ['load','error'])assert.equal(image(frame).listeners.get(event).size,0);
  assert.deepEqual(f.calls.wallet,['mount']);assert.deepEqual(f.calls.services,[]);assert.deepEqual(f.writes,[]);
  f.quick('send').click();assert.equal(f.calls.wallet.at(-1),'mount');f.app.dispose();
});

test('cached image readiness is checked without retry and pending art handlers are removed on locale change and teardown',()=>{
  const ready=fixture({imageDefaults:{complete:true,naturalWidth:1619,naturalHeight:971}});
  for(const frame of [...ready.by('app-tools').children.map(tile=>tile.children[0]),...ready.document.spriteFrames])assert.equal(frame.getAttribute('data-icon-state'),'ready');ready.app.dispose();
  const failed=fixture({imageDefaults:{complete:true,naturalWidth:0,naturalHeight:0}});for(const tile of failed.by('app-tools').children)assert.equal(tile.children[0].getAttribute('data-icon-state'),'fallback');failed.app.dispose();
  const f=fixture(),oldFrame=f.by('app-tools').children[0].children[0],oldImage=oldFrame.children[0].children[1];
  f.tab('profile').click();f.profileOptions().onPreferences({...DEFAULT_APP_PREFERENCES,locale:'en'});
  for(const event of ['load','error'])assert.equal(oldImage.listeners.get(event).size,0);
  Object.assign(oldImage,{naturalWidth:1619,naturalHeight:971});oldImage.fire('load');assert.equal(oldFrame.getAttribute('data-icon-state'),'loading');
  const current=[...f.by('app-tools').children.map(tile=>tile.children[0].children[0].children[1]),...f.document.spriteFrames.map(frame=>frame.children[0].children[1])];
  f.app.dispose();for(const image of current)for(const event of ['load','error'])assert.equal(image.listeners.get(event).size,0);
});

test('both entries expose all quick-action sprite slots and compatibility CSS uses real cropped images with fallback',()=>{
  for(const html of [HTML,INDEX])for(const id of ['send','receive','exchange','services'])assert.ok(html.includes('data-icon-sprite="'+id+'"'));
  const compatibility=CSS.slice(CSS.indexOf('/* Native WebKit: real image sprites'));
  assert.match(compatibility,/background-image:none;filter:none/);assert.match(compatibility,/\.app-sprite-crop\{[^}]*overflow:hidden/);
  assert.match(compatibility,/\.app-sprite-image\{[^}]*width:500%;height:300%;[^}]*opacity:0/);
  assert.match(compatibility,/\[data-icon-state=ready\] \.app-sprite-image\{opacity:1\}/);
  assert.match(compatibility,/\[data-icon-state=ready\] \.app-sprite-fallback\{visibility:hidden\}/);
  for(const id of ['sbp','esim','stars','bank-withdraw','play','steam','referrals','onchain','promo','send','receive','exchange','services'])assert.ok(compatibility.includes('[data-icon-sprite='+id+']'));
  assert.doesNotMatch(HTML+INDEX,/on(?:load|error)=/i);
});

test('tab clicks select one actual screen, update navigation and lazily mount each feature',()=>{
  const f=fixture();f.tab('services').click();assert.equal(f.by('app-services').hidden,false);assert.equal(f.by('app-home').hidden,true);assert.equal(f.tab('services').getAttribute('aria-current'),'page');assert.equal(f.tab('home').getAttribute('aria-current'),null);assert.deepEqual(f.calls.services,['mount']);
  f.tab('profile').click();assert.equal(f.by('app-profile').hidden,false);assert.equal(f.by('app-services').hidden,true);assert.deepEqual(f.calls.profile,['mount']);
  f.app.navigate('unknown');assert.equal(f.by('app-profile').hidden,false);f.tab('home').click();assert.equal(f.by('app-home').hidden,false);assert.deepEqual(f.calls.wallet,['mount']);assert.ok(f.window.scrolls.length>=3);f.app.dispose();
});

test('desktop rail and mobile navigation share the same active screen and close sheets for both entry pages',()=>{
  for(const html of [HTML,INDEX]){
    const f=fixture({html});assert.deepEqual([...f.document.jumps.keys()],['home','services','activity','profile']);
    let closed=0;f.app.showSheet({title:'Before navigation',onClose:()=>closed++});f.jump('services').click();
    assert.equal(closed,1);assert.equal(f.by('app-sheet').open,false);assert.equal(f.by('app-services').hidden,false);
    for(const id of ['home','services','activity','profile']){assert.equal(f.jump(id).getAttribute('aria-current'),id==='services'?'page':null);assert.equal(f.tab(id).getAttribute('aria-current'),id==='services'?'page':null);}
    f.tab('activity').click();assert.equal(f.jump('activity').getAttribute('aria-current'),'page');assert.equal(f.jump('services').getAttribute('aria-current'),null);assert.equal(f.by('app-activity').hidden,false);
    f.jump('profile').click();assert.equal(f.tab('profile').getAttribute('aria-current'),'page');assert.equal(f.by('app-profile').hidden,false);assert.equal(f.calls.profile.length,1);
    f.jump('home').click();assert.equal(f.by('app-home').hidden,false);assert.equal(f.tab('home').getAttribute('aria-current'),'page');assert.deepEqual(f.calls.wallet,['mount']);
    f.app.dispose();const count=f.calls.services.length;f.jump('services').click();assert.equal(f.calls.services.length,count);
  }
});

test('website exposes its prototype link before the balance and shares the responsive application instead of a fictional demo embed',()=>{
  const link=/<a\b[^>]*id="app-open-prototype"[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/.exec(INDEX);
  assert.ok(link,'The website has a normal usable prototype anchor.');assert.equal(link[1],'./miniapp.html');assert.match(link[2],/Посмотреть прототип/);
  assert.ok(INDEX.indexOf('id="app-open-prototype"')<INDEX.indexOf('id="app-balance-value"'));
  for(const html of [INDEX,HTML]){assert.match(html,/<script type="module" src="\.\/miniapp\.mjs"/);assert.match(html,/<link rel="stylesheet" href="\.\/miniapp\.css"/);assert.match(html,/class="app-layout"/);assert.match(html,/class="app-context-panel"/);assert.doesNotMatch(html,/<iframe|yldx-wallet-flutter|main\.dart\.js/i);}
  assert.doesNotMatch(INDEX,/telegram-web-app\.js|src="\.\/telegram-app\.mjs"/);assert.match(HTML,/telegram-web-app\.js/);
  // Source composition only. Actual breakpoint layout/overflow is reviewed in a browser.
  assert.match(CSS,/\.app-rail,\.app-context-panel\{display:none\}/);assert.match(CSS,/@media\(min-width:1120px\)/);assert.match(CSS,/grid-template-columns:[^;}]*minmax\(0,/);assert.match(CSS,/\.app-bottom-nav\{display:none\}/);
  const f=fixture({html:INDEX});assert.equal(f.by('app-prototype-label').textContent,'Посмотреть прототип');f.jump('profile').click();f.profileOptions().onPreferences({...DEFAULT_APP_PREFERENCES,locale:'en'});assert.equal(f.by('app-prototype-label').textContent,'Explore the prototype');assert.equal(f.by('app-rail-services').textContent,'Services');assert.equal(f.by('app-context-custody').textContent,'External wallet');f.app.dispose();
});

test('four primary actions keep public receive, scoped local ETH send, exchange and services separate',()=>{const f=fixture(),paths=[];f.window.location.assign=value=>paths.push(value);assert.deepEqual(f.by('app-quick-actions').children.map(button=>button.dataset.action),['send','receive','exchange','services']);f.quick('send').click();assert.deepEqual(paths,[]);
  const assets=walk(f.by('app-sheet-content')).filter(row=>row.getAttribute('data-send-asset'));
  assert.deepEqual(assets.map(row=>row.getAttribute('data-send-asset')),['TON','ETH']);
  assets[1].click();assert.deepEqual(paths,['/ethereum-transfer.html']);const launch=JSON.parse(f.map.get('yldx:ethereum-transfer:launch:v1'));assert.equal(launch.profileId,'browser-v1');assert.equal(launch.attemptId,null);assert.ok(!JSON.stringify(launch).includes('initData'));assert.deepEqual(f.calls.wallet,['mount']);f.quick('receive').click();assert.ok(f.by('app-sheet-content').children.some(row=>row.tagName==='FORM'));f.quick('exchange').click();assert.ok(f.by('app-sheet-content').textContent.length>20);f.quick('services').click();assert.equal(f.by('app-services').hidden,false);assert.deepEqual(f.calls.services,['mount']);f.app.dispose();});

test('primary Add address accurately opens an empty public observer in four languages on both entries, preserving explicit testnet receive',()=>{
  const locales=[
    ['en','Add address','Public address only. Read-only; no wallet signature or recovery phrase.','Receive test TON'],
    ['ru','Добавить адрес','Только публичный адрес. Без подписи и seed-фразы.','Получить тестовый TON'],
    ['it','Aggiungi indirizzo','Solo indirizzo pubblico. Nessuna firma o frase di recupero.','Ricevi TON di test'],
    ['es','Añadir dirección','Solo dirección pública. Sin firma ni frase de recuperación.','Recibir TON de prueba']
  ];
  for(const html of [HTML,INDEX]){
    assert.match(html,/<span id="app-receive-label">Add address<\/span>/);
    for(const [locale,label,description,testReceive]of locales){
      const f=fixture({html,locale});assert.equal(f.by('app-receive-label').textContent,label);
      f.quick('receive').click();assert.equal(f.by('app-sheet-title').textContent,label);assert.equal(f.by('app-sheet-description').textContent,description);
      const form=f.by('app-sheet-content').children.find(row=>row.tagName==='FORM');assert.ok(form);
      const address=form.children.find(row=>row.tagName==='INPUT');assert.equal(address.name,'address');assert.equal(address.value,'');assert.equal(address.type,'text');
      assert.equal(f.app.portfolioSnapshot().selection,null);assert.equal(f.app.snapshot().account,null);assert.deepEqual(f.calls.wallet,['mount']);assert.deepEqual(f.writes,[]);
      form.fire('submit');assert.equal(f.app.portfolioSnapshot().selection,null);assert.equal(form.children.find(row=>row.getAttribute('role')==='alert').hidden,false);assert.deepEqual(f.calls.wallet,['mount']);assert.deepEqual(f.writes,[]);
      f.by('app-sheet-close').click();enableDeveloper(f);f.tab('profile').click();f.tool('developer').click();
      const receive=walk(f.by('app-sheet-content')).find(row=>row.getAttribute('data-developer-action')==='receive');assert.equal(receive.textContent,testReceive);receive.click();assert.deepEqual(f.calls.wallet,['mount','receive']);assert.equal(f.by('app-receive-label').textContent,label);f.app.dispose();
    }
  }
});

test('Play and Steam remain reachable through services while shortcut instructions live in Profile',()=>{
  const f=fixture();f.by('app-tools').children[5].click();assert.equal(f.calls.services.at(-1),'play');f.by('app-sheet-close').click();f.by('app-tools').children[6].click();assert.equal(f.calls.services.at(-1),'steam');f.by('app-sheet-close').click();
  f.tab('profile').click();f.tool('install').click();assert.equal(f.by('app-sheet-title').textContent,'Кошелёк на главном экране');assert.match(f.by('app-sheet-content').textContent,/Нативные приложения пока не опубликованы/);assert.deepEqual(f.calls.wallet,['mount']);assert.equal(f.writes.length,0);f.app.dispose();
});

test('supported Telegram shortcut capability is read only after opening instructions and prompts exactly once on a separate click',()=>{
  const calls=[],api={isVersionAtLeast(version){calls.push('version:'+version);return true;},addToHomeScreen(){assert.equal(this,api);calls.push('prompt');}};
  for(const field of ['initData','initDataUnsafe','DeviceStorage','SecureStorage','CloudStorage','checkHomeScreenStatus'])Object.defineProperty(api,field,{get(){assert.fail('Shortcut UI must not access '+field);}});
  const f=fixture({telegram:{WebApp:api}});assert.deepEqual(calls,[]);f.tab('profile').click();f.tool('install').click();assert.deepEqual(calls,['version:8.0']);
  const add=f.by('app-sheet-content').children.find(child=>child.getAttribute('data-install-action')==='add-shortcut');assert.ok(add);assert.equal(add.textContent,'Добавить на главный экран');assert.deepEqual(f.calls.wallet,['mount']);
  add.click();add.click();assert.deepEqual(calls,['version:8.0','prompt']);assert.equal(add.disabled,true);assert.match(f.by('app-sheet-content').textContent,/Наличие ярлыка здесь не проверяется/);assert.match(f.by('app-sheet-content').textContent,/Нативные приложения пока не опубликованы/);assert.equal(f.writes.length,0);f.app.dispose();
});

test('unsupported, missing or throwing Telegram capabilities keep manual shortcut instructions usable',()=>{
  const old={isVersionAtLeast:()=>false};Object.defineProperty(old,'addToHomeScreen',{get(){assert.fail('Old clients must not access the newer shortcut API.');}});
  for(const telegram of [undefined,{}, {WebApp:old},{WebApp:{isVersionAtLeast:()=>true}},{WebApp:{isVersionAtLeast(){throw new Error('Unsupported client');}}}]){
    const f=fixture({telegram});f.tab('profile').click();f.tool('install').click();assert.equal(f.by('app-sheet-content').children.some(child=>child.getAttribute('data-install-action')==='add-shortcut'),false);assert.match(f.by('app-sheet-content').textContent,/Если клиент поддерживает ярлыки/);assert.match(f.by('app-sheet-content').textContent,/закладки/);assert.deepEqual(f.calls.wallet,['mount']);f.app.dispose();
  }
  let prompts=0;const f=fixture({telegram:{WebApp:{isVersionAtLeast:()=>true,addToHomeScreen(){prompts++;throw new Error('Private native message must not enter the UI');}}}});f.tab('profile').click();f.tool('install').click();const add=f.by('app-sheet-content').children.find(child=>child.getAttribute('data-install-action')==='add-shortcut');add.click();assert.equal(prompts,1);assert.match(f.by('app-sheet-content').textContent,/Используйте инструкцию выше/);assert.equal(f.by('app-sheet-content').textContent.includes('Private native'),false);assert.match(f.by('app-sheet-content').textContent,/добавить эту страницу в закладки/);f.app.dispose();
});

test('closed shortcut sheet cannot prompt Telegram and the supported action is localized',()=>{
  let prompts=0;const f=fixture({telegram:{WebApp:{isVersionAtLeast:()=>true,addToHomeScreen(){prompts++;}}}});f.tab('profile').click();f.profileOptions().onPreferences({...DEFAULT_APP_PREFERENCES,locale:'en'});f.tab('home').click();f.tab('profile').click();f.tool('install').click();const add=f.by('app-sheet-content').children.find(child=>child.getAttribute('data-install-action')==='add-shortcut');assert.equal(add.textContent,'Add to Home Screen');f.by('app-sheet-close').click();add.click();assert.equal(prompts,0);f.app.dispose();
});

test('home history stays local and truthful, renders only bounded status/time summaries and opens the full journal',()=>{
  const f=fixture();assert.match(f.by('app-home-history-content').textContent,/Пока нет переводов/);assert.match(f.by('app-home-history-note').textContent,/не полная история блокчейна/);
  const privateMarker='<script>never render signer data</script>',records=[{status:'rejected',createdAt:1800000000},{status:'unknown',createdAt:1800000001},{status:'submitted-unverified',createdAt:1800000002},{status:'observed-testnet-receipt',createdAt:1800000003}].map(item=>({...item,owner:privateMarker,recipient:privateMarker,messageHash:privateMarker,amount:'9000000000',boc:privateMarker}));
  f.setState({history:records});const content=f.by('app-home-history-content');assert.match(content.textContent,/Локальных записей: 4/);assert.equal(content.children.filter(child=>child.tagName==='ARTICLE').length,3);assert.equal(content.textContent.includes(privateMarker),false);assert.equal(content.textContent.includes('9000000000'),false);assert.match(content.textContent,/Наблюдались testnet-транзакции/);assert.match(content.textContent,/Получение не подтверждено/);assert.match(content.textContent,/Исход неизвестен/);assert.equal(content.textContent.includes('Отклонено'),false);
  assert.equal(f.by('app-home-history').hidden,true);enableDeveloper(f);f.by('app-home-history-open').click();assert.deepEqual(f.calls.wallet,['mount','history']);f.setState({history:{records:[]}});assert.match(content.textContent,/Пока нет переводов/);assert.equal(f.writes.length,0);f.app.dispose();
});

test('new home labels and local install/exchange disclosures follow the saved language',()=>{
  const f=fixture();f.tab('profile').click();f.profileOptions().onPreferences({...DEFAULT_APP_PREFERENCES,locale:'en'});
  assert.equal(f.by('app-receive-label').textContent,'Add address');assert.equal(f.by('app-exchange-label').textContent,'Exchange');assert.equal(f.by('app-services-label').textContent,'Services');assert.equal(f.by('app-home-history-title').textContent,'Activity');assert.match(f.by('app-secondary-summary').textContent,/Assets/);
  f.tab('home').click();f.tab('profile').click();f.tool('install').click();assert.match(f.by('app-sheet-content').textContent,/Native apps have not been published/);f.by('app-sheet-close').click();f.quick('exchange').click();assert.equal(f.by('app-sheet-title').textContent,'Exchange');assert.match(f.by('app-sheet-content').textContent,/no live quotes or exchange provider/);assert.deepEqual(f.calls.wallet,['mount']);f.app.dispose();
});

test('only explicit account, receive, send and refresh actions cross the injected wallet boundary',()=>{const f=fixture();for(const id of ['app-account','app-refresh'])f.by(id).click();f.quick('receive').click();f.quick('send').click();assert.deepEqual(f.calls.wallet,['mount']);f.by('app-watch-ton').click();assert.deepEqual(f.calls.wallet,['mount','watch-mainnet']);f.app.dispose();});

test('connected account management stays reachable after closing its sheet while receive remains a separate action',()=>{const f=fixture({state:{account:ACCOUNT}});f.by('app-account').click();assert.ok(f.by('app-sheet-content').children.some(row=>row.tagName==='FORM'));f.by('app-sheet-close').click();f.by('app-account').click();assert.equal(f.by('app-sheet').open,true);f.quick('receive').click();assert.equal(f.calls.wallet.includes('connect'),false);assert.equal(f.calls.wallet.includes('receive'),false);f.app.dispose();});

test('a rejected balance refresh shows unknown and never invents a zero or requests a signature',()=>{const f=fixture({state:{account:ACCOUNT},refresh:()=>Promise.reject(new Error('unavailable'))});f.by('app-refresh').click();assert.equal(f.by('app-refresh').disabled,true);assert.equal(f.by('app-balance-value').textContent,'$0.00');assert.deepEqual(f.calls.wallet,['mount']);f.app.dispose();});

test('hide balance conceals mobile and desktop balance representations across updates and changes its accessible state',()=>{
  const f=fixture({state:{account:ACCOUNT,balance:{units:2000000001n,observedAt:1800000000000}}});f.by('app-hide-balance').click();assert.equal(f.by('app-balance-value').textContent,'••••');assert.equal(f.by('app-asset-amount').textContent,'••••');assert.equal(f.by('app-context-balance').textContent,'••••');assert.equal(f.by('app-hide-balance').getAttribute('aria-pressed'),'true');assert.match(f.by('app-hide-balance').getAttribute('aria-label'),/Показать/);
  f.setState({balance:{units:9999999999n,observedAt:1800000000001}});assert.equal(f.by('app-balance-value').textContent,'••••');assert.equal(f.by('app-asset-amount').textContent,'••••');assert.equal(f.by('app-context-balance').textContent,'••••');
  f.by('app-hide-balance').click();assert.equal(f.by('app-balance-value').textContent,'$0.00');assert.equal(f.by('app-context-balance').textContent,'9.999999999 TON');assert.equal(f.by('app-hide-balance').getAttribute('aria-pressed'),'false');assert.equal(f.writes.length,0);f.app.dispose();
});

test('settings callback applies locale, real theme/motion attributes, alias and feature locale without automatic approval',()=>{
  const f=fixture();f.tab('profile').click();const preferences={...DEFAULT_APP_PREFERENCES,locale:'en',theme:'light',reducedMotion:'reduce',displayCurrency:'EUR',alias:'Alice'};f.profileOptions().onPreferences(preferences);
  assert.equal(f.document.documentElement.lang,'en');assert.equal(f.document.documentElement.dataset.theme,'light');assert.equal(f.document.documentElement.dataset.motion,'reduce');assert.equal(f.by('app-home-title').textContent,'Wallet.');assert.equal(f.document.labels.get('activity').textContent,'Activity');assert.equal(f.by('app-profile-shortcut').textContent,'A');assert.equal(f.walletOptions().getLocale(),'en');assert.deepEqual(f.calls.wallet,['mount']);
  f.tab('services').click();assert.equal(f.serviceOptions().getLocale(),'en');f.app.dispose();
});

test('sheet cancellation cleans the active feature exactly once, restores focus, and allows a fresh sheet',()=>{
  const f=fixture();const previous=f.by('app-account');previous.focus();let firstClosed=0,secondClosed=0;
  const first=f.app.showSheet({title:'First',description:'Read this',render:host=>host.append(f.document.createElement('p')),onClose:()=>firstClosed++});
  assert.equal(f.by('app-sheet').open,true);assert.equal(f.by('app-sheet-description').hidden,false);assert.equal(f.document.activeElement,f.by('app-sheet-close'));assert.equal(f.by('app-sheet-content').children.length,1);
  const event=f.by('app-sheet').fire('cancel');assert.equal(event.defaultPrevented,true);assert.equal(firstClosed,1);assert.equal(f.by('app-sheet').open,false);assert.equal(f.document.activeElement,previous);first();assert.equal(firstClosed,1);
  const second=f.app.showSheet({title:'Second',onClose:()=>secondClosed++});assert.equal(f.by('app-sheet-title').textContent,'Second');assert.equal(f.by('app-sheet-description').hidden,true);assert.equal(f.by('app-sheet-content').children.length,0);f.by('app-sheet-close').click();second();assert.equal(secondClosed,1);f.app.dispose();
});

test('replacing a sheet or navigating closes the former feature and prevents cleanup reuse',()=>{
  const f=fixture();let first=0,second=0;f.app.showSheet({title:'First',onClose:()=>first++});f.app.showSheet({title:'Second',onClose:()=>second++});assert.equal(first,1);assert.equal(second,0);assert.equal(f.by('app-sheet').open,true);
  f.tab('activity').click();assert.equal(second,1);assert.equal(f.by('app-sheet').open,false);f.tab('home').click();assert.equal(first,1);assert.equal(second,1);f.app.dispose();
});

test('reusing a sheet clears closed feature classes, busy state and screen identity before rendering the next feature',()=>{
  const f=fixture(),host=f.by('app-sheet-content');
  f.app.showSheet({title:'Pending wallet',render:content=>{content.className='app-wallet-panel app-wallet-connect';content.setAttribute('aria-busy','true');content.setAttribute('data-service-screen','old-screen');content.append(f.document.createElement('input'));}});
  assert.equal(host.getAttribute('aria-busy'),'true');f.by('app-sheet-close').click();
  assert.equal(host.children.length,0);assert.equal(host.className,'');assert.equal(host.getAttribute('aria-busy'),null);assert.equal(host.getAttribute('data-service-screen'),null);
  f.app.showSheet({title:'Service',render:content=>{assert.equal(content.className,'');assert.equal(content.getAttribute('aria-busy'),null);assert.equal(content.getAttribute('data-service-screen'),null);content.className='app-services-stack';content.setAttribute('data-service-screen','esim');}});
  f.app.showSheet({title:'Receive',render:content=>{assert.equal(content.className,'');assert.equal(content.getAttribute('aria-busy'),null);assert.equal(content.getAttribute('data-service-screen'),null);}});f.app.dispose();
});

test('activity accepts both snapshot-array and persisted journal records, without claiming complete blockchain history',()=>{const f=fixture({state:{history:[{status:'unknown'},{status:'rejected'}]}});f.tab('activity').click();assert.equal(f.by('app-activity').hidden,false);assert.equal(f.by('app-activity-content').textContent.includes('2 '),false);assert.deepEqual(f.calls.wallet,['mount']);enableDeveloper(f);f.tab('activity').click();assert.match(f.by('app-activity-content').textContent,/2 /);f.by('app-activity-content').children[0].children.find(el=>el.tagName==='BUTTON').click();assert.equal(f.calls.wallet.at(-1),'history');f.app.dispose();});

test('service entry points open feature sheets and never issue a payment or transfer request',()=>{
  const f=fixture();f.by('app-card-details').click();assert.deepEqual(f.calls.services,['mount','cards']);assert.match(f.by('app-sheet-title').textContent,/cards/);f.by('app-sheet-close').click();
  f.by('app-card-offer').click();assert.deepEqual(f.calls.services,['mount','cards','cards']);f.by('app-sheet-close').click();
  for(const [index,family] of ['cards','sbp','esim','stars','bank-withdraw','play','steam','referrals','onchain','promo'].entries()){f.by('app-tools').children[index].click();assert.equal(f.calls.services.at(-1),family);f.by('app-sheet-close').click();}assert.deepEqual(f.calls.wallet,['mount']);
  f.by('app-all-services').click();assert.equal(f.by('app-services').hidden,false);assert.equal(f.calls.disposed.services,1);f.app.dispose();
});

test('public address view is watch-only and cannot impersonate the connected signer',()=>{const f=fixture();f.tab('profile').click();f.profileOptions().onWatchAddress({network:'base',displayAddress:'0x'+'2'.repeat(40),address:'0x'+'2'.repeat(40)});const form=f.by('app-sheet-content').children.find(row=>row.tagName==='FORM');assert.ok(form);assert.equal(form.children.find(row=>row.tagName==='SELECT').value,'base');assert.equal(form.children.find(row=>row.tagName==='INPUT').value,'0x'+'2'.repeat(40));assert.equal(f.app.snapshot().account,null);assert.deepEqual(f.calls.wallet,['mount']);assert.equal(f.writes.length,0);f.app.dispose();});

test('failed local settings retain a reachable profile recovery boundary while wallet UI stays usable and journals remain intact',()=>{
  const profileStore={readPreferences(){throw new Error('blocked');}};const f=fixture({profileStore});assert.match(f.by('app-status').textContent,/transfer journals were not changed/);f.tab('profile').click();assert.deepEqual(f.calls.profile,['mount']);assert.equal(f.profileOptions().store,profileStore);assert.throws(()=>f.profileOptions().store.readPreferences(),/blocked/);
  f.tab('home').click();f.quick('receive').click();assert.deepEqual(f.calls.wallet,['mount']);assert.equal(f.map.get('yldx-ton-testnet-transfer-v1'),'TON_FENCE');assert.equal(f.map.get('yldx-transfer-journal'),'EVM_FENCE');assert.equal(f.writes.length,0);f.app.dispose();
});

test('bfcache pagehide preserves the live shell; permanent unload disposes each feature and listener once',()=>{
  const f=fixture();f.tab('services').click();f.tab('profile').click();let closed=0;f.app.showSheet({title:'Review',onClose:()=>closed++});
  f.window.fire('pagehide',{persisted:true});assert.equal(f.by('app-sheet').open,true);assert.equal(f.calls.disposed.wallet,0);
  f.window.fire('pagehide',{persisted:false});assert.equal(closed,1);assert.equal(f.by('app-sheet').open,false);assert.deepEqual(f.calls.disposed,{wallet:1,services:1,profile:1});
  const actions=f.calls.wallet.length;f.by('app-account').click();f.quick('send').click();f.app.navigate('home');f.app.showSheet({title:'Disposed',onClose:()=>assert.fail('Disposed sheet must not mount')});assert.equal(f.calls.wallet.length,actions);assert.equal(f.by('app-sheet').open,false);f.app.dispose();assert.deepEqual(f.calls.disposed,{wallet:1,services:1,profile:1});assert.equal(f.window.listeners.get('pagehide').size,0);
});


test('branded welcome is a local presentation gate, never wallet consent or an artificial loading timer',()=>{const f=fixture({welcome:true});assert.equal(f.by('app-welcome').open,false);assert.deepEqual(f.calls.wallet,['mount']);f.tab('profile').click();f.tool('intro').click();assert.equal(f.by('app-welcome').open,true);const enter=walk(f.by('app-welcome')).find(row=>row.getAttribute('data-welcome-action')==='enter');assert.ok(enter);enter.click();assert.equal(f.by('app-welcome').open,false);assert.deepEqual(f.calls.wallet,['mount']);assert.equal(f.writes.length,0);f.app.dispose();});

test('welcome can be dismissed with native cancel and closes on permanent unload without reopening',()=>{const f=fixture({welcome:true});assert.equal(f.by('app-welcome').open,false);f.tab('profile').click();f.tool('intro').click();assert.equal(f.by('app-welcome').open,true);f.by('app-welcome').fire('cancel');assert.equal(f.by('app-welcome').open,false);f.tool('intro').click();f.window.fire('pagehide',{persisted:false});assert.equal(f.by('app-welcome').open,false);assert.equal(f.calls.disposed.wallet,1);f.app.dispose();});

test('website keeps the prototype CTA directly available while the Mini App uses the same fixed local brain artwork',()=>{
  const f=fixture({html:INDEX});assert.notEqual(f.by('app-welcome').open,true);f.app.dispose();
  for(const html of [INDEX,HTML]){assert.match(html,/src=".\/defiguru-brain\.webp"/);assert.doesNotMatch(html,/gorilla|apewallet_web_bot|secret.*input|Visa|Apple Pay/);}
});

test('home mainnet balance entry opens a separate explicit public observer without connecting or sending',()=>{const f=fixture();assert.deepEqual(f.calls.wallet,['mount']);f.by('app-watch-ton').click();assert.deepEqual(f.calls.wallet,['mount','watch-mainnet']);assert.equal(f.app.snapshot().account,null);assert.equal(f.app.snapshot().balance,null);f.app.dispose();});


test('last observed balance is explicitly stale after a failed actual-view refresh and only a new observation clears it',()=>{
  const f=fixture({state:{account:ACCOUNT,balance:{units:2000000000n,observedAt:1800000000000},balanceReadFailed:true}});
  assert.equal(f.by('app-balance-value').textContent,'$0.00');assert.equal(f.by('app-balance-value').getAttribute('data-balance-state'),'disconnected');assert.equal(f.by('app-asset-amount').textContent,'2 TON');assert.equal(f.by('app-asset-amount').getAttribute('data-balance-state'),'stale');assert.match(f.by('app-asset-context').textContent,/запрос недоступен/);
  f.setState({balance:null,balanceReadFailed:true});assert.equal(f.by('app-balance-value').textContent,'$0.00');assert.match(f.by('app-asset-context').textContent,/это не ноль/);
  f.setState({balance:{units:0n,observedAt:1800000000001},balanceReadFailed:false});assert.equal(f.by('app-asset-amount').getAttribute('data-balance-state'),'observed');assert.equal(f.by('app-asset-amount').textContent,'0 TON');assert.equal(f.by('app-balance-value').getAttribute('data-balance-state'),'disconnected');f.app.dispose();
});

test('saved address actions keep network and address bound, using a local nonconsenting EVM prefill or a fixed testnet explorer',()=>{const f=fixture();f.tab('profile').click();const owner='0x'+'2'.repeat(40);f.profileOptions().onWatchAddress({network:'ethereum',address:owner,displayAddress:owner});let form=f.by('app-sheet-content').children.find(el=>el.tagName==='FORM');assert.equal(form.children.find(el=>el.tagName==='SELECT').value,'ethereum');assert.equal(form.children.find(el=>el.tagName==='INPUT').value,owner);assert.deepEqual(f.calls.wallet,['mount']);f.by('app-sheet-close').click();f.profileOptions().onWatchAddress({network:'ton-testnet',address:'0:'+'1'.repeat(64),displayAddress:ACCOUNT.friendly});assert.ok(walk(f.by('app-sheet-content')).some(el=>el.getAttribute('data-developer-action')==='enable'));assert.deepEqual(f.calls.wallet,['mount']);f.app.dispose();});

test('presentation back closes the innermost sheet before changing tabs and listeners are removed on disposal',()=>{
  let inner=0;const f=fixture({serviceBack:()=>{inner++;return inner===1;}});f.tab('services').click();f.app.showSheet({title:'Service review'});
  const first=new Event('yldx-app-back',{cancelable:true});f.window.dispatchEvent(first);assert.equal(first.defaultPrevented,true);assert.equal(f.by('app-sheet').open,true);assert.equal(f.by('app-services').hidden,false);
  f.window.dispatchEvent(new Event('yldx-app-back',{cancelable:true}));assert.equal(f.by('app-sheet').open,false);assert.equal(f.by('app-services').hidden,false);
  f.window.dispatchEvent(new Event('yldx-app-back',{cancelable:true}));assert.equal(f.by('app-home').hidden,false);const last=new Event('yldx-app-back',{cancelable:true});f.window.dispatchEvent(last);assert.equal(last.defaultPrevented,false);f.app.dispose();assert.equal(f.window.listeners.get('yldx-app-back').size,0);
});

test('native ecosystem route opens internally, closes a modal first, and restores Home scroll and focus',()=>{
  const html=HTML+(HTML.includes('id="app-ecosystem-detail"')?'':'<section id="app-ecosystem-detail" hidden></section>'),f=fixture({html});
  f.window.scrollY=321;const trigger=f.ecosystem('alpha');trigger.focus();trigger.click();assert.equal(f.calls.ecosystem.includes('open:alpha'),true);assert.equal(f.by('app-home').hidden,true);assert.equal(f.by('app-ecosystem-detail').hidden,false);
  f.app.showSheet({title:'Product help'});assert.equal(f.app.handleBack(),true);assert.equal(f.by('app-sheet').open,false);assert.equal(f.by('app-ecosystem-detail').hidden,false);
  assert.equal(f.app.handleBack(),true);assert.equal(f.by('app-home').hidden,false);assert.equal(f.by('app-ecosystem-detail').hidden,true);assert.equal(f.window.scrolls.at(-1).top,321);assert.equal(f.document.activeElement,trigger);f.app.dispose();assert.equal(f.calls.ecosystem.at(-1),'dispose');
});

test('English is the empty-profile base while all four saved locales keep working routes, errors and Back',()=>{
  const base=fixture({emptyProfile:true});assert.equal(base.document.documentElement.lang,'en');assert.equal(base.by('app-home-title').textContent,'Wallet.');assert.equal(base.writes.length,0);base.app.dispose();
  const expected={en:['Wallet.','Wallet on your home screen','Exchange','did not pass validation'],it:['Portafoglio.','Portafoglio sulla schermata Home','Scambio','non validi'],es:['Cartera.','Cartera en tu pantalla de inicio','Cambio','no superaron'],ru:['Кошелёк.','Кошелёк на главном экране','Обмен','не прошли проверку']};
  for(const [locale,labels]of Object.entries(expected)){
    const html=HTML+(HTML.includes('id="app-ecosystem-detail"')?'':'<section id="app-ecosystem-detail" hidden></section>'),f=fixture({locale,html});assert.equal(f.document.documentElement.lang,locale);assert.equal(f.by('app-home-title').textContent,labels[0]);
    f.tab('profile').click();f.tool('install').click();assert.equal(f.by('app-sheet-title').textContent,labels[1]);assert.equal(f.app.handleBack(),true);assert.equal(f.by('app-profile').hidden,false);
    f.profileOptions().onWatchAddress({network:'unsupported',address:'invalid'});assert.ok(f.by('app-sheet-content').textContent.includes(labels[3]));f.app.handleBack();f.app.handleBack();
    f.quick('exchange').click();assert.equal(f.by('app-sheet-title').textContent,labels[2]);f.app.handleBack();f.ecosystem('alpha').click();assert.equal(f.by('app-ecosystem-detail').hidden,false);assert.equal(f.app.handleBack(),true);assert.equal(f.by('app-home').hidden,false);assert.deepEqual(f.calls.wallet,['mount']);assert.equal(f.writes.length,0);f.app.dispose();
  }
  const saved=fixture({locale:'ru'});saved.tab('profile').click();saved.profileOptions().onPreferences({...DEFAULT_APP_PREFERENCES,locale:'unsupported'});assert.equal(saved.document.documentElement.lang,'en');assert.equal(saved.store.readPreferences().locale,'ru');assert.equal(saved.writes.length,0);saved.app.dispose();
});

test('changing interface language closes the current sheet once before applying new labels without authorizing another request',()=>{
  const f=fixture();f.tab('profile').click();let closed=0;f.app.showSheet({title:'Previous locale',onClose(){closed++;}});f.profileOptions().onPreferences({...DEFAULT_APP_PREFERENCES,locale:'it'});assert.equal(closed,1);assert.equal(f.by('app-sheet').open,false);assert.equal(f.document.documentElement.lang,'it');assert.equal(f.tool('install').textContent,'Aggiungi alla schermata Home');assert.deepEqual(f.calls.wallet,['mount']);f.app.dispose();assert.equal(closed,1);
});


test('VPN opened from Services returns to the same Services view with filter context, scroll and focus',()=>{
  const html=HTML+(HTML.includes('id="app-ecosystem-detail"')?'':'<section id="app-ecosystem-detail" hidden></section>'),f=fixture({html});
  f.app.navigate('services');const view=f.by('app-services-content'),marker=f.document.createElement('input');marker.value='saved-filter';view.append(marker);marker.focus();f.window.scrollY=467;
  const mounts=f.calls.services.filter(value=>value==='mount').length;f.serviceOptions().onOpenProduct('vpn');
  assert.equal(f.calls.ecosystem.at(-1),'open:vpn');assert.equal(f.by('app-services').hidden,true);assert.equal(f.by('app-ecosystem-detail').hidden,false);
  assert.equal(f.app.handleBack(),true);assert.equal(f.by('app-services').hidden,false);assert.equal(f.by('app-home').hidden,true);assert.equal(view.children.includes(marker),true);assert.equal(marker.value,'saved-filter');
  assert.equal(f.calls.services.filter(value=>value==='mount').length,mounts);assert.equal(f.window.scrolls.at(-1).top,467);assert.equal(f.document.activeElement,marker);
  assert.equal(f.app.handleBack(),true);assert.equal(f.by('app-home').hidden,false);f.app.dispose();
});

const flushAccount=()=>new Promise(resolve=>setImmediate(resolve));
const accountResponse=id=>new Response(JSON.stringify({schema:'yldx.wallet.account.v1',accountId:id,verified:true,platform:'telegram'}),{headers:{'Content-Type':'application/json'}});
test('signed Telegram bootstrap selects only the verified account profile and changing launch clears the former account immediately',async()=>{
  const first='wa_'+'A'.repeat(32),second='wa_'+'B'.repeat(32),sdk={initData:'SYNTHETIC_LAUNCH_A'},requests=[];
  Object.defineProperty(sdk,'initDataUnsafe',{get(){assert.fail('Unsigned identity is not authentication.');}});
  const profile=alias=>JSON.stringify({schema:APP_PROFILE_SCHEMA,preferences:{...DEFAULT_APP_PREFERENCES,alias},addresses:[]});
  const f=fixture({noProfileStore:true,telegram:{WebApp:sdk},stored:[['yldx:account:v1:'+first+':'+APP_PROFILE_STORAGE_KEY,profile('Alice')],['yldx:account:v1:'+second+':'+APP_PROFILE_STORAGE_KEY,profile('Bob')]],fetch:async(url,options)=>{requests.push({url:String(url),options});return accountResponse(JSON.parse(options.body).initData.endsWith('_A')?first:second);}});
  assert.equal(f.app.accountSnapshot().status,'checking');assert.equal(f.by('app-profile-shortcut').textContent,'Y');assert.equal(f.by('app-welcome').open,false);
  await flushAccount();assert.equal(f.app.accountSnapshot().accountId,first);assert.equal(f.by('app-profile-shortcut').textContent,'A');assert.equal(f.by('app-account-state').getAttribute('data-account-state'),'verified');
  const former=f.walletOptions().window.localStorage;former.setItem('public-watch-marker','FIRST');f.tab('profile').click();assert.equal(f.profileOptions().getAccountState().accountId,first);
  sdk.initData='SYNTHETIC_LAUNCH_B';f.window.fire('focus');assert.equal(f.by('app-profile-shortcut').textContent,'Y');assert.equal(f.app.accountSnapshot().status,'checking');assert.throws(()=>former.getItem('public-watch-marker'),/ACCOUNT_UNAVAILABLE/);
  await flushAccount();assert.equal(f.app.accountSnapshot().accountId,second);assert.equal(f.by('app-profile-shortcut').textContent,'B');assert.equal(f.walletOptions().window.localStorage.getItem('public-watch-marker'),null);assert.equal(f.app.portfolioSnapshot().selection,null);
  assert.equal(requests.length,2);for(const request of requests){assert.equal(request.url,'https://wallet.yldx.ai/api/telegram/wallet/account');assert.equal(request.options.method,'POST');assert.equal(request.options.credentials,'omit');assert.equal(request.options.redirect,'error');}
  assert.equal([...f.map.values()].some(value=>String(value).includes('SYNTHETIC_LAUNCH')),false);assert.equal(f.calls.wallet.includes('connect'),false);assert.equal(f.calls.wallet.includes('send'),false);f.app.dispose();
});
test('failed or missing Telegram launch never loads a prior profile or silently falls back to browser account state',async()=>{
  const id='wa_'+'C'.repeat(32),sdk={initData:'SYNTHETIC_LAUNCH_VALID'};let valid=true,calls=0;
  const f=fixture({noProfileStore:true,telegram:{WebApp:sdk},stored:[['yldx:account:v1:'+id+':'+APP_PROFILE_STORAGE_KEY,JSON.stringify({schema:APP_PROFILE_SCHEMA,preferences:{...DEFAULT_APP_PREFERENCES,alias:'Carol'},addresses:[]})]],fetch:async()=>{calls++;return valid?accountResponse(id):new Response('{"error":"TELEGRAM_AUTH_REQUIRED"}',{status:401,headers:{'Content-Type':'application/json'}});}});
  await flushAccount();assert.equal(f.by('app-profile-shortcut').textContent,'C');valid=false;sdk.initData='SYNTHETIC_LAUNCH_EXPIRED';f.window.fire('focus');await flushAccount();assert.equal(f.app.accountSnapshot().status,'unavailable');assert.equal(f.by('app-profile-shortcut').textContent,'Y');assert.equal(f.by('app-account-retry').hidden,false);assert.equal(f.app.portfolioSnapshot().selection,null);
  sdk.initData='';f.window.fire('focus');await flushAccount();assert.equal(f.app.accountSnapshot().status,'unavailable');assert.equal(calls,2);assert.equal(f.by('app-welcome').open,false);f.quick('send').click();assert.equal(f.calls.wallet.includes('send'),false);f.app.dispose();
});
test('only explicit developer opt-in exposes testnet connection and transfer actions',()=>{
  const f=fixture();f.quick('send').click();assert.deepEqual(f.calls.wallet,['mount']);enableDeveloper(f);assert.equal(f.by('app-testnet-assets').hidden,false);f.tab('profile').click();f.tool('developer').click();assert.match(f.by('app-sheet-description').textContent,/TON testnet/);
  walk(f.by('app-sheet-content')).find(row=>row.getAttribute('data-developer-action')==='connect').click();assert.equal(f.calls.wallet.at(-1),'connect');f.by('app-sheet-close').click();f.tool('developer').click();walk(f.by('app-sheet-content')).find(row=>row.getAttribute('data-developer-action')==='send').click();assert.equal(f.calls.wallet.at(-1),'send');
  f.quick('send').click();assert.equal(f.calls.wallet.filter(value=>value==='send').length,1);f.app.dispose();
});
test('normal website with the actual Telegram SDK outside Telegram opens the direct browser wallet without an unavailable badge',()=>{const f=fixture({noProfileStore:true,topLevel:true,telegram:{WebApp:{platform:'unknown',initData:''}}});assert.equal(f.app.accountSnapshot().status,'browser');assert.equal(f.by('app-account-state').textContent,'Browser mode · local preferences');assert.equal(f.by('app-account-retry').hidden,true);assert.equal(f.by('app-welcome').open,false);assert.equal(f.by('app-home').hidden,false);assert.deepEqual(f.calls.wallet,['mount']);f.app.dispose();});


test('headline shows only approximate priced subset with exact USD formatting in four locales and respects expiry and hide',()=>{
 for(const [locale,label]of [['en','Priced assets'],['ru','Оценка активов'],['it','Asset valutati'],['es','Activos valorados']]){
  let now=1800000000000,configuration;const state={selection:{network:'ethereum',address:'0x'+'1'.repeat(40)},result:{network:'ethereum',address:'0x'+'1'.repeat(40),valuation:{currency:'USD',approximate:true,fullTotalUsd:null,coveredTotalUsd:'9007199254740993.125',observedAt:1800000000000,calculatedAt:1800000000000,assets:[{valueUsd:'9007199254740993.125',observation:{fetchedAt:1800000000000}}],expiresAt:1800000030000}},busy:false,failed:false};
  const f=fixture({locale,now:()=>now,portfolioMount:config=>{configuration=config;return {snapshot:()=>state,render(){},dispose(){},openAddress(){},refresh(){}};}});
  assert.equal(f.by('app-balance-label').textContent,label);assert.match(f.by('app-balance-value').textContent,/^≈ /);assert.equal(f.by('app-balance-value').getAttribute('data-balance-state'),'approximate');assert.match(f.by('app-balance-value').textContent,/993[.,]13/);
  f.by('app-hide-balance').click();assert.equal(f.by('app-balance-value').textContent,'••••');f.by('app-hide-balance').click();now+=30001;configuration.onChange();assert.equal(f.by('app-balance-value').textContent,'—');assert.equal(f.by('app-balance-value').getAttribute('data-balance-state'),'unavailable');f.app.dispose();
 }
});
test('unknown positive valuations and foreign owner bindings never display an invented USD zero or a prior owner value',()=>{
 let configuration;const state={selection:{network:'ethereum',address:'0x'+'1'.repeat(40)},result:{network:'ethereum',address:'0x'+'1'.repeat(40),valuation:{fullTotalUsd:null,coveredTotalUsd:null,observedAt:1800000000000,calculatedAt:1800000000000,assets:[],expiresAt:1800000030000}},busy:false,failed:false};
 const f=fixture({portfolioMount:config=>{configuration=config;return {snapshot:()=>state,render(){},dispose(){},openAddress(){}};}});assert.equal(f.by('app-balance-value').textContent,'—');state.result.valuation.coveredTotalUsd='98765';state.result.address='0x'+'2'.repeat(40);configuration.onChange();assert.equal(f.by('app-balance-value').textContent,'—');f.app.dispose();
});
test('both home pages open localized service shortcuts in the existing account context',()=>{
 for(const html of [HTML,INDEX])for(const [locale,card,plans] of [['ru','Предзаказ','Тарифы'],['en','Preorder','View plans'],['es','Reserva','Ver planes'],['it','Preordina','Tariffe']]){
  const f=fixture({html,locale});
  for(const [id,note] of [['cards',card],['esim',plans]]){
   assert.equal(f.by('app-shortcut-'+id+'-note').textContent,note);
   f.by('app-open-'+id).click();assert.equal(f.calls.services.at(-1),id);f.by('app-sheet-close').click();
  }
  f.app.dispose();
 }
});
