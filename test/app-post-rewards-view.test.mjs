// SPDX-License-Identifier: Apache-2.0
// Offline UI preparation; mock claims never represent funded rewards.
import test from 'node:test';
import assert from 'node:assert/strict';
import {setImmediate as nextTurn} from 'node:timers/promises';
import {mountAppPostRewards} from '../web/app-post-rewards-view.mjs';
import {createPostRewardDraftStore,POST_REWARD_DRAFT_KEY,postRewardReadiness} from '../web/app-post-rewards-domain.mjs';
const POST='https://t.me/example_public/123',flush=async()=>{await nextTurn();await nextTurn();};
const deferred=()=>{let resolve;const promise=new Promise(done=>{resolve=done;});return {promise,resolve};};
const catalogue=()=>({status:'catalogue',campaigns:[{id:'campaign-example',title:{en:'Example campaign',it:'Campagna di esempio',es:'Campaña de ejemplo',ru:'Пример кампании'},format:'tutorial',platform:'telegram'}]});
class Element{
  constructor(tag='div'){this.tagName=tag.toUpperCase();this.attributes=new Map();this.children=[];this.listeners=new Map();this._text='';this.value='';this.disabled=false;}
  set textContent(value){this._text=String(value);this.children=[];}get textContent(){return this._text+this.children.map(item=>item.textContent).join('');}
  set innerHTML(_){assert.fail('Public proof must use safe DOM text');}
  append(...items){this.children.push(...items);}replaceChildren(...items){this._text='';this.children=[...items];}
  setAttribute(name,value){this.attributes.set(name,String(value));}getAttribute(name){return this.attributes.get(name)??null;}
  addEventListener(type,fn){if(!this.listeners.has(type))this.listeners.set(type,new Set());this.listeners.get(type).add(fn);}removeEventListener(type,fn){this.listeners.get(type)?.delete(fn);}
  fire(type='click'){if(this.disabled)return;for(const fn of [...this.listeners.get(type)??[]])fn({preventDefault(){}});}
}
const all=node=>[node,...node.children.flatMap(all)],action=(host,id)=>all(host).find(item=>item.getAttribute('data-post-reward-action')===id),field=(host,name)=>all(host).find(item=>item.getAttribute('data-post-reward-field')===name);
function fixture({locale='en',provider,injectStore=true,storageUnavailable=false}={}){
  let back=0,reads=0;const map=new Map([['ton-transfer-journal','KEEP_UNKNOWN'],['evm-journal','KEEP_EVM']]),failures={write:false},storage={getItem:key=>map.get(key)??null,setItem(key,value){if(failures.write)throw Error('PRIVATE_QUOTA');map.set(key,value);},removeItem:key=>map.delete(key),clear(){assert.fail('No global clear');}},store=createPostRewardDraftStore(storage),container=new Element();
  const doc={activeElement:null,createElement(tag){assert.ok(!['a','script','iframe','textarea'].includes(tag));const item=new Element(tag);item.focus=()=>{doc.activeElement=item;};return item;}},win={};
  for(const key of ['fetch','Telegram','navigator','open','sessionStorage'])Object.defineProperty(win,key,{get(){assert.fail('No ambient authority: '+key);}});Object.defineProperty(win,'localStorage',{get(){reads++;if(storageUnavailable)throw Error('PRIVATE_STORAGE');return storage;}});
  const view=mountAppPostRewards({document:doc,window:win,container,getLocale:()=>locale,onBack:()=>{back++;},...(provider?{provider}:{}),...(injectStore?{store}:{})});
  return {view,container,doc,map,store,failures,setLocale:value=>{locale=value;},get reads(){return reads;},get back(){return back;},root:()=>container.children[0],click:id=>{const target=action(container,id);assert.ok(target,id);target.fire();},choose(name,value){const target=field(container,name);assert.ok(target,name);target.value=value;target.fire('change');},type(value){const target=field(container,'publicPostUrl');target.value=value;target.fire('input');}};
}
function review(f,url=POST){f.type(url);f.click('review');assert.equal(f.root().getAttribute('data-post-reward-stage'),'review');}

test('opening, translating and preparing a local proof never read identity, network or storage',()=>{
  const f=fixture({injectStore:false});assert.equal(f.reads,0);assert.equal(field(f.container,'publicPostUrl').type,'url');assert.equal(f.root().getAttribute('data-financial-credit'),'false');assert.equal(field(f.container,'campaign'),undefined);
  for(const locale of ['en','it','es','ru','unsupported']){f.setLocale(locale);f.view.refresh();assert.equal(f.root().getAttribute('lang'),locale==='unsupported'?'en':locale);assert.equal(f.reads,0);}f.setLocale('en');f.view.refresh();review(f);assert.match(f.container.textContent,/Only the link format was checked/);assert.match(f.container.textContent,/not a submitted claim/);assert.equal(f.reads,0);f.view.dispose();
});
test('unbound campaign and proof submission checks create no campaign, claim or earned amount',async()=>{
  const f=fixture();f.click('load-campaigns');await flush();assert.match(f.container.textContent,/Campaign API is not connected/);assert.equal(field(f.container,'campaign'),undefined);assert.equal(all(f.container).some(item=>item.getAttribute('data-api-state')==='API_NOT_BOUND'),true);review(f);f.click('submit-proof');await flush();assert.match(f.container.textContent,/Nothing was submitted/);assert.equal(action(f.container,'claim-status'),undefined);assert.equal(f.map.has(POST_REWARD_DRAFT_KEY),false);assert.equal(f.root().getAttribute('data-financial-credit'),'false');f.view.dispose();
});
test('saving, reopening, removing and clearing choices exclude the public post URL and transfer journals',()=>{
  const f=fixture();f.choose('format','tutorial');review(f);f.click('save-choices');assert.match(f.container.textContent,/post link was not saved/);const raw=f.map.get(POST_REWARD_DRAFT_KEY);assert.doesNotMatch(raw,/example_public|https|123|proof|rewardAmount/);const saved=f.store.list()[0];f.view.handleBack();f.click('drafts');f.click('open-'+saved.id);assert.equal(field(f.container,'format').value,'tutorial');assert.equal(field(f.container,'publicPostUrl').value,'');f.click('drafts');f.click('remove-'+saved.id);assert.deepEqual(f.store.list(),[]);assert.match(f.container.textContent,/No saved choices yet/);
  f.store.save({format:'experience',platform:'x'});f.view.refresh();f.click('clear-drafts');assert.equal(f.store.list().length,1);f.click('cancel-clear');assert.equal(f.store.list().length,1);f.click('clear-drafts');f.click('confirm-clear');assert.deepEqual(f.store.list(),[]);assert.equal(f.map.get('ton-transfer-journal'),'KEEP_UNKNOWN');assert.equal(f.map.get('evm-journal'),'KEEP_EVM');f.view.dispose();
});
test('all four languages cover review, default API status and non-credit boundaries',async()=>{
  const expected={en:['Rewards for posts','Only the link format was checked','Campaign API is not connected'],it:['Ricompense per i post','È stato controllato solo il formato del link','L’API delle campagne non è collegata'],es:['Recompensas por publicaciones','Solo se ha comprobado el formato del enlace','La API de campañas no está conectada'],ru:['Награды за публикации','Проверен только формат ссылки','API кампаний не подключён']};
  for(const [locale,copy]of Object.entries(expected)){const f=fixture({locale});assert.ok(f.container.textContent.includes(copy[0]));review(f);assert.ok(f.container.textContent.includes(copy[1]));f.click('submit-proof');await flush();assert.ok(f.container.textContent.includes(copy[2]));assert.equal(f.root().getAttribute('data-financial-credit'),'false');assert.equal(f.container.textContent.includes('undefined'),false);assert.equal(f.map.has(POST_REWARD_DRAFT_KEY),false);f.view.dispose();}
});
test('malformed post link never reaches an injected provider or persistence',()=>{
  let calls=0;const f=fixture({provider:{listCampaigns(){calls++;},submitProof(){calls++;}}});for(const url of ['secret recovery phrase','https://t.me/+PRIVATE','https://evil.invalid/post/1','https://t.me/example_public/1?username=private']){f.type(url);f.click('review');assert.equal(f.root().getAttribute('data-post-reward-stage'),'edit');assert.match(f.container.textContent,/Check the full public post URL/);assert.equal(calls,0);assert.equal(f.map.has(POST_REWARD_DRAFT_KEY),false);}f.view.dispose();
});
test('an injected public campaign binds choices while receipt/status remain nonfinancial and duplicate clicks are blocked',async()=>{
  let submissions=0,statusReads=0;const f=fixture({provider:{async listCampaigns(){return catalogue();},async submitProof(){submissions++;return {status:'verification_pending',claimId:'claim-example',financialCredit:false};},async getStatus(){statusReads++;return {status:'needs_review',claimId:'claim-example',financialCredit:false};}}});f.click('load-campaigns');await flush();assert.equal(f.container.textContent.includes('Could not verify'),false);f.choose('campaign','campaign-example');assert.equal(field(f.container,'format').value,'tutorial');review(f);const submit=action(f.container,'submit-proof');submit.fire();submit.fire();await flush();assert.equal(submissions,1);assert.match(f.container.textContent,/not an earned reward or wallet credit/);assert.match(f.container.textContent,/claim-example/);f.click('submit-proof');await flush();assert.equal(submissions,1);f.click('claim-status');await flush();assert.equal(statusReads,1);assert.match(f.container.textContent,/requires manual review/);assert.equal(f.root().getAttribute('data-financial-credit'),'false');assert.equal(f.map.has(POST_REWARD_DRAFT_KEY),false);f.view.dispose();
});
test('unknown outcome remains separate from reward credit and cannot dispatch another submission',async()=>{
  let submissions=0;const f=fixture({provider:{async listCampaigns(){return catalogue();},async submitProof(){submissions++;throw Error('PRIVATE_UNKNOWN_RESULT');},async getStatus(){return postRewardReadiness();}}});f.click('load-campaigns');await flush();f.choose('campaign','campaign-example');review(f);f.click('submit-proof');await flush();assert.match(f.container.textContent,/Submission outcome is unknown/);assert.doesNotMatch(f.container.textContent,/PRIVATE_UNKNOWN/);f.click('submit-proof');await flush();assert.equal(submissions,1);assert.match(f.container.textContent,/duplicate request is blocked/);f.click('claim-status');await flush();assert.match(f.container.textContent,/Submission outcome is unknown/);assert.equal(f.root().getAttribute('data-financial-credit'),'false');f.view.dispose();
});
test('cancel and disposal fence late API results and detached controls',async()=>{
  for(const ending of ['back','dispose']){const gate=deferred();let calls=0,signal;const f=fixture({provider:{async listCampaigns(options){calls++;signal=options.signal;return gate.promise;}}}),old=action(f.container,'load-campaigns');old.fire();old.fire();assert.equal(calls,1);if(ending==='back')f.view.handleBack();else f.view.dispose();assert.equal(signal.aborted,true);gate.resolve(catalogue());await flush();if(ending==='back')assert.equal(field(f.container,'campaign'),undefined);else assert.equal(f.container.children.length,0);old.fire();assert.equal(calls,1);f.view.dispose();}
});
test('corrupt or unavailable local drafts stay unavailable until explicit own-key recovery',()=>{
  const f=fixture();f.map.set(POST_REWARD_DRAFT_KEY,'BROKEN');f.click('drafts');assert.match(f.container.textContent,/could not be read or saved/);assert.equal(f.container.textContent.includes('No saved choices yet'),false);assert.equal(f.map.get(POST_REWARD_DRAFT_KEY),'BROKEN');f.click('clear-drafts');assert.equal(f.map.get(POST_REWARD_DRAFT_KEY),'BROKEN');f.click('confirm-clear');assert.equal(f.map.has(POST_REWARD_DRAFT_KEY),false);assert.match(f.container.textContent,/No saved choices yet/);assert.equal(f.map.get('ton-transfer-journal'),'KEEP_UNKNOWN');f.view.dispose();
  const g=fixture({injectStore:false,storageUnavailable:true});review(g);g.click('save-choices');assert.equal(g.reads,1);assert.match(g.container.textContent,/could not be read or saved/);assert.doesNotMatch(g.container.textContent,/PRIVATE_STORAGE|post link was not saved/);g.view.dispose();
});
test('cancel preparation erases the proof from the next editing screen and never saves it',()=>{
  const f=fixture();review(f);f.click('cancel-preparation');assert.equal(field(f.container,'publicPostUrl').value,'');assert.equal(f.map.has(POST_REWARD_DRAFT_KEY),false);assert.equal(f.view.handleBack(),true);assert.equal(f.back,1);assert.equal(f.container.children.length,0);assert.equal(f.view.handleBack(),false);f.view.dispose();
});
