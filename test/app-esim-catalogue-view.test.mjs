// SPDX-License-Identifier: Apache-2.0
import test from 'node:test';
import assert from 'node:assert/strict';
import {mountAppEsimCatalogue,parseAppEsimCatalogue,formatEsimBytes,APP_ESIM_CATALOGUE_COPY} from '../web/app-esim-catalogue-view.mjs';
const T=Date.parse('2026-12-11T01:00:00.000Z');
function catalogue(country='IT',at=T){return {schema:'yldx.esim-retail-catalogue.v1',providerId:'esimaccess',source:'https://api.esimaccess.com/api/v1/open/package/list',country,platform:'web',observedAt:new Date(at).toISOString(),expiresAt:new Date(at+30000).toISOString(),pricingPolicyId:'public-test',plans:[{packageCode:'IT_TEST',name:'Italy · public package',coverage:{country,sourceField:'location',kind:'single-country'},retail:{kind:'fiat',currency:'USD',decimals:2,amount:'1234',chain:null,asset:null},priceBasis:'catalogue-entry-not-a-quote',dataType:'1',dataKind:'total-data',volumeBytes:'1073741824',allowancePeriod:'package',duration:7,durationUnit:'DAY',speed:'4G / 5G',fupPolicy:null,supportTopUpType:1,topupEligibilityVerified:false}],complete:false,truncated:false,quote:false,purchaseEnabled:false};}
class Element{constructor(tag='div'){this.tagName=tag.toUpperCase();this.attributes=new Map();this.children=[];this.listeners=new Map();this._text='';this.className='';this.focused=false;}
 set textContent(value){this._text=String(value);this.children=[];}get textContent(){return this._text+this.children.map(item=>item.textContent).join('');}set innerHTML(_){assert.fail('No HTML injection');}
 setAttribute(k,v){this.attributes.set(k,String(v));}getAttribute(k){return this.attributes.get(k)??null;}append(...items){this.children.push(...items);}replaceChildren(...items){this.children=[];this._text='';this.append(...items);}addEventListener(k,f){if(!this.listeners.has(k))this.listeners.set(k,new Set());this.listeners.get(k).add(f);}removeEventListener(k,f){this.listeners.get(k)?.delete(f);}click(){for(const f of [...this.listeners.get('click')??[]])f();}focus(){this.focused=true;}querySelector(selector){return all(this).find(item=>selector==='.'+item.className);}}
const all=node=>[node,...node.children.flatMap(all)],action=(root,id)=>all(root).find(item=>item.getAttribute('data-esim-action')===id),tick=()=>new Promise(resolve=>setImmediate(resolve));
function fixture({locale='en',country='IT',fetchImpl=async()=>new Response(JSON.stringify(catalogue()),{headers:{'Content-Type':'application/json'}})}={}){
 const doc={createElement(tag){assert.ok(!['img','a','form','iframe','script'].includes(tag));return new Element(tag);}},container=new Element(),calls=[],timers=new Map();let sequence=0,time=T;
 const win={location:{origin:'https://wallet.yldx.ai'},fetch:async(url,options)=>{calls.push({url,options});return fetchImpl(url,options);},setTimeout(fn,ms){const id=++sequence;timers.set(id,{fn,ms});return id;},clearTimeout(id){timers.delete(id);}};
 for(const field of ['localStorage','sessionStorage','Telegram','navigator'])Object.defineProperty(win,field,{get(){assert.fail('No identity/storage/wallet context access');}});
 const view=mountAppEsimCatalogue({document:doc,window:win,container,getLocale:()=>locale,getCountry:()=>country,now:()=>time});
 return {view,container,win,calls,timers,setCountry(value){country=value;},setLocale(value){locale=value;},advance(ms){time+=ms;},setTime(value){time=value;},runExpiry(){for(const [id,value]of [...timers])if(value.ms<=30000){timers.delete(id);value.fn();}},get time(){return time;}};
}
test('country selection and every local repaint remain request-free until explicit Load plans',async()=>{
 const f=fixture();assert.equal(f.calls.length,0);assert.ok(f.container.textContent.includes(APP_ESIM_CATALOGUE_COPY.en.consent));f.view.refresh();f.setCountry('GB');f.view.contextChanged();assert.equal(f.calls.length,0);f.setCountry('IT');f.view.contextChanged();action(f.container,'load').click();assert.equal(f.calls.length,1);const call=f.calls[0];assert.equal(call.url.href,'https://wallet.yldx.ai/api/esim/catalogue?country=IT');assert.equal(call.options.method,'GET');assert.deepEqual(call.options.headers,{Accept:'application/json'});assert.equal(call.options.credentials,'omit');assert.equal(call.options.redirect,'error');assert.equal(call.options.body,undefined);await tick();assert.match(f.container.textContent,/12\.34 USD/);assert.match(f.container.textContent,/1 GiB/);assert.equal(action(f.container,'checkout'),undefined);f.view.dispose();
});
test('all four data kinds keep package/day meaning, FUP and exact price without presenting a quote or top-up eligibility',async()=>{
 const raw=catalogue();raw.plans=[];for(const [index,kind]of ['total-data','daily-speed-reduced','daily-service-cutoff','daily-unlimited'].entries()){const plan=catalogue().plans[0];plan.packageCode='kind-'+index;plan.dataType=String(index+1);plan.dataKind=kind;plan.allowancePeriod=index?'day':'package';if(index===3)plan.volumeBytes='0';plan.fupPolicy=index?'High-speed threshold and reduced speed apply.':null;raw.plans.push(plan);}
 const f=fixture({fetchImpl:async()=>new Response(JSON.stringify(raw),{headers:{'Content-Type':'application/json'}})});action(f.container,'load').click();await tick();const c=APP_ESIM_CATALOGUE_COPY.en;for(const text of [c.total,c.reduced,c.cutoff,c.unlimited,c.daily,c.volume,c.topup,c.notQuote,c.purchase])assert.ok(f.container.textContent.includes(text));assert.equal(all(f.container).filter(n=>n.getAttribute('data-esim-plan')!==null).length,4);const unlimited=all(f.container).find(n=>n.getAttribute('data-esim-plan')==='kind-3');assert.ok(unlimited.textContent.includes(c.unlimitedAmount));assert.equal(unlimited.textContent.includes('0 B'),false);action(f.container,'select-1').click();assert.equal(f.calls.length,1);assert.equal(all(f.container).filter(n=>n.getAttribute('data-esim-plan')!==null).length,1);assert.equal(all(f.container).find(n=>n.tagName==='DETAILS').open,true);assert.equal(f.view.handleBack(),true);assert.equal(f.view.handleBack(),false);assert.equal(all(f.container).filter(n=>n.getAttribute('data-esim-plan')!==null).length,4);f.view.dispose();
});
test('retail cents and byte formatting are integer-exact with explicit binary units and unknown values never become free plans',()=>{
 assert.equal(formatEsimBytes('1073741824'),'1 GiB');assert.equal(formatEsimBytes('1610612736'),'1.5 GiB');assert.match(formatEsimBytes('1073741825'),/^≈ 1 GiB$/);assert.equal(formatEsimBytes('0'),'0 B');
 for(const change of [v=>v.plans[0].retail.amount='0',v=>v.plans[0].retail.amount=null,v=>delete v.plans[0].retail,v=>v.country='GB',v=>v.plans[0].dataKind='daily-unlimited',v=>v.account={},v=>v.plans[0].iccid='private',v=>v.expiresAt=new Date(T).toISOString()]){const raw=catalogue();change(raw);assert.throws(()=>parseAppEsimCatalogue(raw,'IT',T));}
});
test('untrusted package names and FUP render as text only and never create links or remote images',async()=>{
 const raw=catalogue();raw.plans[0].speed=' 4G / 5G ';raw.plans[0].name='<img src=https://untrusted.invalid onerror=alert(1)>';raw.plans[0].fupPolicy='<script>no</script> https://untrusted.invalid';const f=fixture({fetchImpl:async()=>new Response(JSON.stringify(raw),{headers:{'Content-Type':'application/json'}})});action(f.container,'load').click();await tick();assert.ok(f.container.textContent.includes(raw.plans[0].name));assert.ok(f.container.textContent.includes(raw.plans[0].fupPolicy));assert.ok(f.container.textContent.includes(raw.plans[0].speed));assert.equal(all(f.container).some(n=>['IMG','A','SCRIPT','IFRAME'].includes(n.tagName)),false);f.view.dispose();
});
test('TTL keeps selected details and last observed identity while removing every current-price claim without polling',async()=>{
 const f=fixture();action(f.container,'load').click();await tick();action(f.container,'select-0').click();assert.match(f.container.textContent,/12\.34 USD/);f.advance(30000);f.runExpiry();const c=APP_ESIM_CATALOGUE_COPY.en,root=f.container.children[0];assert.ok(f.container.textContent.includes(c.stale));assert.ok(f.container.textContent.includes(c.lastPrice+': 12.34 USD'));assert.equal(root.getAttribute('data-esim-freshness'),'stale');assert.equal(root.getAttribute('data-esim-observed-at'),new Date(T).toISOString());assert.equal(root.getAttribute('data-esim-expires-at'),new Date(T+30000).toISOString());assert.equal(root.getAttribute('data-esim-pricing-policy'),'public-test');assert.equal(root.getAttribute('data-quote'),'false');assert.equal(all(root).find(n=>n.getAttribute('data-purchase-enabled')!==null).getAttribute('data-purchase-enabled'),'false');assert.equal(all(root).some(n=>n.getAttribute('data-esim-price-current')==='true'),false);assert.equal(all(root).find(n=>n.tagName==='DETAILS').open,true);assert.ok(action(f.container,'load'));assert.equal(f.calls.length,1);assert.equal(f.timers.size,0);assert.equal(f.view.handleBack(),true);assert.match(f.container.textContent,/Italy · public package/);assert.equal(f.calls.length,1);f.view.dispose();
});
test('cancel, context changes and teardown abort and fence late responses without automatic retries',async()=>{
 let finish;const f=fixture({fetchImpl:()=>new Promise(resolve=>finish=resolve)});action(f.container,'load').click();const stale=action(f.container,'cancel');assert.equal(f.calls.length,1);stale.click();assert.equal(f.calls[0].options.signal.aborted,true);finish(new Response(JSON.stringify(catalogue()),{headers:{'Content-Type':'application/json'}}));await tick();assert.equal(f.container.textContent.includes('12.34 USD'),false);assert.ok(f.container.textContent.includes(APP_ESIM_CATALOGUE_COPY.en.cancelled));
 action(f.container,'load').click();f.setCountry('GB');f.view.contextChanged();assert.equal(f.calls[1].options.signal.aborted,true);finish(new Response(JSON.stringify(catalogue()),{headers:{'Content-Type':'application/json'}}));await tick();assert.equal(f.container.textContent.includes('12.34 USD'),false);const old=action(f.container,'load');f.view.dispose();old.click();assert.equal(f.calls.length,2);assert.equal(f.container.children.length,0);
});
test('missing config, malformed responses and huge bodies show localized errors with no retained price or leaked provider details',async()=>{
 for(const response of [()=>new Response('provider-key private',{status:503}),()=>new Response('{}',{headers:{'Content-Type':'application/json'}}),()=>new Response('x'.repeat(65537),{headers:{'Content-Type':'application/json'}}),()=>new Response('<html>private</html>',{headers:{'Content-Type':'text/html'}})]){
  const f=fixture({fetchImpl:async()=>response()});action(f.container,'load').click();await tick();assert.ok(f.container.textContent.includes(APP_ESIM_CATALOGUE_COPY.en.failed));assert.equal(/provider-key|private|0\.00 USD/.test(f.container.textContent),false);assert.equal(all(f.container).filter(n=>n.getAttribute('role')==='alert').length,1);assert.ok(action(f.container,'load'));assert.equal(f.calls.length,1);f.view.dispose();
 }
});
test('empty and truncated catalogues are explicitly partial observations, never a coverage or purchase assertion',async()=>{
 for(const truncated of [true,false]){const raw=catalogue();raw.plans=[];raw.truncated=truncated;const f=fixture({fetchImpl:async()=>new Response(JSON.stringify(raw),{headers:{'Content-Type':'application/json'}})});action(f.container,'load').click();await tick();assert.ok(f.container.textContent.includes(APP_ESIM_CATALOGUE_COPY.en.empty));assert.ok(f.container.textContent.includes(APP_ESIM_CATALOGUE_COPY.en[truncated?'truncated':'partial']));assert.ok(f.container.textContent.includes(APP_ESIM_CATALOGUE_COPY.en.purchase));f.view.dispose();}
});
test('four complete languages cover all phases with English fallback, invalid country stays closed and refresh does not fetch',async()=>{
 const keys=Object.keys(APP_ESIM_CATALOGUE_COPY.en).sort();for(const locale of ['en','it','es','ru']){assert.deepEqual(Object.keys(APP_ESIM_CATALOGUE_COPY[locale]).sort(),keys);const f=fixture({locale});assert.ok(f.container.textContent.includes(APP_ESIM_CATALOGUE_COPY[locale].title));action(f.container,'load').click();await tick();assert.ok(f.container.textContent.includes(APP_ESIM_CATALOGUE_COPY[locale].notQuote));f.setLocale(locale==='en'?'it':'en');f.view.refresh();assert.equal(f.calls.length,1);f.view.dispose();}
 const f=fixture({locale:'unknown',country:'it'});assert.ok(f.container.textContent.includes(APP_ESIM_CATALOGUE_COPY.en.chooseCountry));assert.equal(action(f.container,'load'),undefined);assert.equal(f.calls.length,0);f.view.dispose();
});
test('loading and a failed refresh preserve the chosen plan only as visibly labelled history',async()=>{
 let finish;const f=fixture({fetchImpl:async()=>f.calls.length===1?new Response(JSON.stringify(catalogue()),{headers:{'Content-Type':'application/json'}}):new Promise(resolve=>finish=resolve)});action(f.container,'load').click();await tick();action(f.container,'select-0').click();action(f.container,'load').click();const c=APP_ESIM_CATALOGUE_COPY.en;assert.ok(f.container.textContent.includes(c.loading));assert.ok(f.container.textContent.includes(c.lastPrice+': 12.34 USD'));assert.equal(all(f.container).find(n=>n.tagName==='DETAILS').open,true);assert.equal(all(f.container).some(n=>n.getAttribute('data-esim-price-current')==='true'),false);finish(new Response('private provider error',{status:503}));await tick();assert.ok(f.container.textContent.includes(c.failedRetained));assert.ok(f.container.textContent.includes(c.stale));assert.ok(f.container.textContent.includes('Italy · public package'));assert.equal(f.container.textContent.includes('private provider error'),false);assert.equal(f.view.handleBack(),true);assert.equal(f.calls.length,2);f.view.dispose();
});
test('fresh refresh readmits the same selected package and replaces prior price, timestamps and policy atomically',async()=>{
 let f;f=fixture({fetchImpl:async()=>{const result=catalogue('IT',f.time);if(f.calls.length>1){result.plans[0].retail.amount='1789';result.plans[0].fupPolicy='Newly reported conditions';result.pricingPolicyId='new-public-policy';}return new Response(JSON.stringify(result),{headers:{'Content-Type':'application/json'}});}});action(f.container,'load').click();await tick();action(f.container,'select-0').click();f.advance(30000);f.runExpiry();action(f.container,'load').click();await tick();const root=f.container.children[0];assert.equal(root.getAttribute('data-esim-freshness'),'current');assert.equal(root.getAttribute('data-esim-pricing-policy'),'new-public-policy');assert.equal(root.getAttribute('data-esim-observed-at'),new Date(T+30000).toISOString());assert.match(f.container.textContent,/17\.89 USD/);assert.equal(f.container.textContent.includes('12.34 USD'),false);assert.equal(f.container.textContent.includes(APP_ESIM_CATALOGUE_COPY.en.lastPrice),false);assert.equal(all(f.container).find(n=>n.tagName==='DETAILS').open,true);assert.ok(f.container.textContent.includes('Newly reported conditions'));assert.equal(f.calls.length,2);assert.equal(all(f.container).filter(n=>n.getAttribute('data-esim-price-current')==='true').length,1);assert.equal(action(f.container,'checkout'),undefined);f.view.dispose();
});
test('an absent prior package never silently becomes another selection after a fresh catalogue response',async()=>{
 for(const empty of [true,false]){let f;f=fixture({fetchImpl:async()=>{const result=catalogue('IT',f.time);if(f.calls.length>1){if(empty)result.plans=[];else{result.plans[0].packageCode='IT_DIFFERENT';result.plans[0].name='Different package';}}return new Response(JSON.stringify(result),{headers:{'Content-Type':'application/json'}});}});action(f.container,'load').click();await tick();action(f.container,'select-0').click();action(f.container,'load').click();await tick();assert.ok(f.container.textContent.includes(APP_ESIM_CATALOGUE_COPY.en.selectionChanged));assert.equal(f.view.handleBack(),false);assert.equal(all(f.container).some(n=>n.getAttribute('data-esim-plan')==='IT_TEST'),false);assert.equal(f.container.children[0].getAttribute('data-esim-freshness'),'current');if(empty)assert.ok(f.container.textContent.includes(APP_ESIM_CATALOGUE_COPY.en.empty));else assert.ok(action(f.container,'select-0'));f.view.dispose();}
});
test('cancelled refresh cannot replace retained history or a newer explicit result',async()=>{
 let finish;let f;f=fixture({fetchImpl:async()=>{if(f.calls.length===2)return new Promise(resolve=>finish=resolve);const result=catalogue('IT',f.time);if(f.calls.length>2){result.plans[0].retail.amount='1999';result.pricingPolicyId='newest';}return new Response(JSON.stringify(result),{headers:{'Content-Type':'application/json'}});}});action(f.container,'load').click();await tick();action(f.container,'select-0').click();action(f.container,'load').click();action(f.container,'cancel').click();assert.equal(f.calls[1].options.signal.aborted,true);assert.ok(f.container.textContent.includes(APP_ESIM_CATALOGUE_COPY.en.lastPrice+': 12.34 USD'));assert.equal(f.view.handleBack(),true);action(f.container,'load').click();await tick();assert.match(f.container.textContent,/19\.99 USD/);finish(new Response(JSON.stringify(catalogue()),{headers:{'Content-Type':'application/json'}}));await tick();assert.match(f.container.textContent,/19\.99 USD/);assert.equal(f.container.textContent.includes('12.34 USD'),false);assert.equal(f.container.children[0].getAttribute('data-esim-pricing-policy'),'newest');assert.equal(f.calls.length,3);f.view.dispose();
});
test('refresh timeout keeps selected historical context and fences a late success without retrying',async()=>{
 let finish;let f;f=fixture({fetchImpl:async()=>f.calls.length===1?new Response(JSON.stringify(catalogue()),{headers:{'Content-Type':'application/json'}}):new Promise(resolve=>finish=resolve)});action(f.container,'load').click();await tick();action(f.container,'select-0').click();action(f.container,'load').click();f.advance(16000);f.runExpiry();await tick();assert.equal(f.calls[1].options.signal.aborted,true);assert.ok(f.container.textContent.includes(APP_ESIM_CATALOGUE_COPY.en.failedRetained));assert.ok(f.container.textContent.includes(APP_ESIM_CATALOGUE_COPY.en.lastPrice+': 12.34 USD'));assert.equal(all(f.container).find(n=>n.tagName==='DETAILS').open,true);finish(new Response(JSON.stringify(catalogue('IT',f.time)),{headers:{'Content-Type':'application/json'}}));await tick();assert.equal(f.container.children[0].getAttribute('data-esim-freshness'),'stale');assert.equal(f.calls.length,2);assert.equal(f.timers.size,0);f.view.dispose();
});
test('expired, non-retail or regressing refresh responses cannot readmit a prior amount as current',async()=>{
 for(const change of [v=>v.expiresAt=new Date(T+10000).toISOString(),v=>v.purchaseEnabled=true,v=>v.plans[0].retail.kind='wholesale',v=>{v.observedAt=new Date(T-1000).toISOString();v.expiresAt=new Date(T+29000).toISOString();}]){let f;f=fixture({fetchImpl:async()=>{const result=catalogue();if(f.calls.length>1)change(result);return new Response(JSON.stringify(result),{headers:{'Content-Type':'application/json'}});}});action(f.container,'load').click();await tick();f.advance(10000);action(f.container,'load').click();await tick();assert.equal(f.container.children[0].getAttribute('data-esim-freshness'),'stale');assert.ok(f.container.textContent.includes(APP_ESIM_CATALOGUE_COPY.en.failedRetained));assert.ok(f.container.textContent.includes(APP_ESIM_CATALOGUE_COPY.en.lastPrice+': 12.34 USD'));assert.equal(all(f.container).some(n=>n.getAttribute('data-esim-price-current')==='true'),false);assert.equal(f.calls.length,2);f.view.dispose();}
});
test('a late response for the previous country never restores its retained plan or selected detail',async()=>{
 let finish;let f;f=fixture({fetchImpl:async()=>f.calls.length===1?new Response(JSON.stringify(catalogue()),{headers:{'Content-Type':'application/json'}}):new Promise(resolve=>finish=resolve)});action(f.container,'load').click();await tick();action(f.container,'select-0').click();action(f.container,'load').click();f.setCountry('GB');f.view.contextChanged();assert.equal(f.calls[1].options.signal.aborted,true);assert.equal(f.container.textContent.includes('Italy · public package'),false);finish(new Response(JSON.stringify(catalogue()),{headers:{'Content-Type':'application/json'}}));await tick();assert.equal(f.container.textContent.includes('Italy · public package'),false);assert.equal(f.container.children[0].getAttribute('data-esim-freshness'),'none');assert.equal(f.view.handleBack(),false);assert.equal(f.calls.length,2);f.view.dispose();
});
test('clock rollback or invalid time never revives a retained price and local re-renders remain request-free',async()=>{
 const f=fixture();action(f.container,'load').click();await tick();f.advance(30000);f.runExpiry();for(const at of [T,T-5001,Number.NaN,null]){f.setTime(at);f.view.refresh();assert.equal(f.container.children[0].getAttribute('data-esim-freshness'),'stale');assert.equal(all(f.container).some(n=>n.getAttribute('data-esim-price-current')==='true'),false);assert.equal(f.calls.length,1);assert.equal(f.timers.size,0);}f.view.dispose();
});
test('an explicit response cannot revive an expired observation after local clock rollback',async()=>{
 const f=fixture();action(f.container,'load').click();await tick();f.advance(30000);f.runExpiry();f.setTime(T);action(f.container,'load').click();await tick();assert.equal(f.container.children[0].getAttribute('data-esim-freshness'),'stale');assert.ok(f.container.textContent.includes(APP_ESIM_CATALOGUE_COPY.en.failedRetained));assert.equal(all(f.container).some(n=>n.getAttribute('data-esim-price-current')==='true'),false);assert.equal(f.calls.length,2);f.view.dispose();
});
test('every locale keeps the plan and friendly refresh copy at TTL without an expired or error screen',async()=>{
 for(const locale of ['en','it','es','ru']){const f=fixture({locale}),c=APP_ESIM_CATALOGUE_COPY[locale];action(f.container,'load').click();await tick();f.advance(30000);f.runExpiry();assert.ok(f.container.textContent.includes(c.stale));assert.ok(f.container.textContent.includes(c.lastPrice+': 12.34 USD'));assert.ok(f.container.textContent.includes(c.lastObserved));assert.equal(all(f.container).some(n=>n.getAttribute('role')==='alert'),false);assert.equal(/expired|scaduti|caducado|ист[её]к/i.test(f.container.textContent),false);assert.equal(action(f.container,'load').textContent,c.refresh);f.view.dispose();}
});

function termFixture(days,locale='en'){
 const raw=catalogue(),sample=raw.plans[0];
 raw.plans=days.map((duration,index)=>({...sample,duration,packageCode:'IT_'+index,name:'Travel '+index}));
 const f=fixture({locale,fetchImpl:async()=>new Response(JSON.stringify(raw),{headers:{'Content-Type':'application/json'}})});
 return {...f,raw};
}
const cards=root=>all(root).map(n=>n.getAttribute('data-esim-plan')).filter(Boolean);
test('all 50 plans are reachable without another request and selection returns to its page',async()=>{
 const f=termFixture(Array(50).fill(7));
 action(f.container,'load').click();await tick();
 const seen=[];
 assert.equal(action(f.container,'prev').disabled,true);
 for(let page=0;page<9;page++){
  seen.push(...cards(f.container));
  assert.equal(cards(f.container).length,page===8?2:6);
  if(page!==8)action(f.container,'next').click();
 }
 assert.deepEqual(seen,f.raw.plans.map(p=>p.packageCode));
 assert.equal(action(f.container,'next').disabled,true);
 action(f.container,'select-49').click();assert.deepEqual(cards(f.container),['IT_49']);
 assert.ok(f.view.handleBack());assert.deepEqual(cards(f.container),['IT_48','IT_49']);
 action(f.container,'prev').click();assert.equal(cards(f.container)[0],'IT_42');
 assert.equal(f.calls.length,1);f.view.dispose();
});
test('duration filter survives expiry without presenting old prices as fresh or crossing country changes',async()=>{
 const f=termFixture([1,7,1,7,1,7,1,7,1,7,1,7,1,7]);
 action(f.container,'load').click();await tick();
 action(f.container,'term-7').click();action(f.container,'next').click();
 assert.deepEqual(cards(f.container),['IT_13']);
 f.advance(30000);f.runExpiry();
 assert.equal(action(f.container,'term-7').getAttribute('aria-pressed'),'true');
 assert.deepEqual(cards(f.container),['IT_13']);
 assert.equal(all(f.container).some(n=>n.getAttribute('data-esim-price-current')==='true'),false);
 action(f.container,'term-all').click();assert.equal(cards(f.container)[0],'IT_0');
 action(f.container,'term-1').click();f.setCountry('DE');f.view.contextChanged();
 assert.deepEqual(cards(f.container),[]);assert.equal(action(f.container,'term-1'),undefined);
 Object.assign(f.raw,{observedAt:new Date(T+30000).toISOString(),expiresAt:new Date(T+60000).toISOString()});
 f.setCountry('IT');f.view.contextChanged();action(f.container,'load').click();await tick();
 assert.equal(action(f.container,'term-all').getAttribute('aria-pressed'),'true');assert.equal(f.calls.length,2);
 f.view.dispose();
});
test('day labels use singular and plural forms in every supported language',async()=>{
 const f=termFixture([1,2,5,11,12,14,21,22,101]);
 action(f.container,'load').click();await tick();
 for(const [language,labels] of Object.entries({en:['1 day','2 days','21 days'],it:['1 giorno','2 giorni','21 giorni'],es:['1 día','2 días','21 días'],ru:['1 день','2 дня','5 дней','11 дней','12 дней','14 дней','21 день','22 дня','101 день']})){
  f.setLocale(language);f.view.refresh();
  for(const label of labels)assert.equal(action(f.container,'term-'+label.split(' ')[0]).textContent,label);
  const validity=all(f.container).find(n=>n.tagName==='DD');assert.equal(validity.textContent,labels[0]);
 }
 assert.equal(f.calls.length,1);f.view.dispose();
});
test('a refresh with updated validity and changed order keeps selection by package code and shows its new page on back',async()=>{
 const f=termFixture([1,2,3,7,7,7,7,7,7,7]);
 action(f.container,'load').click();await tick();action(f.container,'term-7').click();action(f.container,'select-3').click();
 const [chosen]=f.raw.plans.splice(3,1);chosen.duration=5;f.raw.plans.push(chosen);
 action(f.container,'load').click();await tick();assert.deepEqual(cards(f.container),['IT_3']);
 action(f.container,'back-selection').click();assert.deepEqual(cards(f.container),['IT_7','IT_8','IT_9','IT_3']);
 assert.equal(action(f.container,'term-all').getAttribute('aria-pressed'),'true');
 assert.equal(f.calls.length,2);f.view.dispose();
});
test('price and stay sorts are local and keep the provider index across pages, updates and details',async()=>{
 const f=termFixture([1,7,30,1,7,30,1,7]);
 f.raw.plans.forEach((plan,i)=>{plan.retail={...plan.retail,amount:String([1000,900,730,999,720,750,920,710][i])};});
 const click=id=>action(f.container,id).click();
 click('load');await tick();click('sort-price');
 assert.deepEqual(cards(f.container),['IT_7','IT_4','IT_2','IT_5','IT_1','IT_6']);
 click('next');click('select-0');assert.deepEqual(cards(f.container),['IT_0']);
 click('load');await tick();f.view.handleBack();assert.deepEqual(cards(f.container),['IT_3','IT_0']);
 click('term-7');assert.deepEqual(cards(f.container),['IT_7','IT_4','IT_1']);
 click('term-all');click('sort-duration');assert.deepEqual(cards(f.container),['IT_2','IT_5','IT_1','IT_4','IT_7','IT_0']);
 click('sort-default');assert.deepEqual(cards(f.container),f.raw.plans.slice(0,6).map(p=>p.packageCode));
 assert.equal(f.calls.length,2);f.view.dispose();
});
