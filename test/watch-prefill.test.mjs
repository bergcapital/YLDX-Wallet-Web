// SPDX-License-Identifier: Apache-2.0
// Public synthetic addresses only. The controller and DOM are isolated mocks.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import vm from 'node:vm';
import {NETWORKS,units,publicAddress} from '../web/watch-domain.mjs';

const source=(await readFile(new URL('../web/watch-app.mjs',import.meta.url),'utf8')).replace(/^import .*;\n/gm,'');
const OWNER='0x'+'1'.repeat(40);
function fixture(hash){
  const elements=new Map(),calls={search:[],cancel:0,inspect:0,more:0};
  class Element{
    value='';checked=false;disabled=false;hidden=false;listeners=new Map();children=[];attributes=new Map();textContent='';
    addEventListener(type,handler){this.listeners.set(type,handler);}
    fire(type){this.listeners.get(type)?.({preventDefault(){}});}
    setAttribute(key,value){this.attributes.set(key,String(value));}
    getAttribute(key){return this.attributes.get(key);}
    append(...children){this.children.push(...children);}
    replaceChildren(...children){this.children=children;}
  }
  const by=id=>{if(!elements.has(id)){const value=new Element();if(id==='watch-network')value.value='base';elements.set(id,value);}return elements.get(id);};
  class WatchController{constructor(){}search(value){calls.search.push(value);}cancel(){calls.cancel++;}inspect(){calls.inspect++;}more(){calls.more++;}dispose(){}}
  const window={location:{hash},addEventListener(){},fetch(){assert.fail('Prefill must never request data.');}};
  const context={window,document:{body:{getAttribute(){return null;}},getElementById:by,createElement:()=>new Element()},WatchController,NETWORKS,units,publicAddress,URLSearchParams};
  vm.runInNewContext(source,context,{timeout:1000});return {context,calls,by};
}
test('a saved-address fragment fills the exact allowlisted network and address without consent or a query',()=>{
  for(const network of ['base','ethereum','sepolia']){
    const f=fixture('#yldx-watch?network='+network+'&address='+OWNER);
    assert.equal(f.by('watch-address').value,OWNER);assert.equal(f.by('watch-network').value,network);assert.equal(f.by('watch-consent').checked,false);assert.equal(f.by('watch-submit').disabled,true);
    assert.deepEqual(f.calls,{search:[],cancel:0,inspect:0,more:0});assert.match(f.by('watch-status').textContent,/No data has been requested/);
    f.by('watch-search').fire('submit');assert.equal(f.calls.search.length,1);assert.equal(f.calls.search[0].owner,OWNER);assert.equal(f.calls.search[0].key,network);assert.equal(f.calls.search[0].consent,false);
    f.by('watch-consent').checked=true;f.by('watch-search').fire('submit');assert.equal(f.calls.search[1].consent,true);
  }
});
test('malformed, duplicate, unsupported and extra own fragment fields never fill or query',()=>{
  for(const fragment of [
    'network=ton&address='+OWNER,'network=base&address=seed-words','network=base&address=0x'+'0'.repeat(40),
    'network=base&address='+OWNER+'&network=ethereum','network=base&address='+OWNER+'&redirect=https://evil.invalid',
    'network=__proto__&address='+OWNER,'network=base&address='+OWNER+'&token=x','network=base&address='+OWNER+'x'.repeat(200),
  ]){
    const f=fixture('#yldx-watch?'+fragment);assert.equal(f.by('watch-address').value,'');assert.equal(f.by('watch-network').value,'base');assert.deepEqual(f.calls.search,[]);assert.match(f.by('watch-status').textContent,/not accepted/);
  }
});
test('unrelated fragments, including Telegram launch data, are ignored rather than interpreted as profile prefill',()=>{
  for(const fragment of ['',undefined,'#tgWebAppData=SYNTHETIC_LAUNCH_DATA','#other?network=ethereum&address='+OWNER]){
    const f=fixture(fragment);assert.equal(f.by('watch-address').value,'');assert.equal(f.by('watch-network').value,'base');assert.deepEqual(f.calls.search,[]);assert.equal(f.by('watch-status').textContent,'');
  }
});
