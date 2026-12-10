// SPDX-License-Identifier: Apache-2.0
// Synthetic public observations only. No signing, funding or external requests.
import test from 'node:test';
import assert from 'node:assert/strict';
import {setImmediate as nextTurn} from 'node:timers/promises';
import {NETWORKS,abiAddress,lpComposition} from '../web/watch-domain.mjs';
import {WatchRepository} from '../web/watch-repository.mjs';
import {WatchController} from '../web/watch-controller.mjs';

const A='0x1111111111111111111111111111111111111111';
const B='0x2222222222222222222222222222222222222222';
const T='0x3333333333333333333333333333333333333333';
const H='0x'+'ab'.repeat(32),OTHER_H='0x'+'cd'.repeat(32);
const uint=n=>'0x'+BigInt(n).toString(16).padStart(64,'0');
const json=x=>new Response(JSON.stringify(x),{headers:{'Content-Type':'application/json'}});
const pair=(changes={})=>({verified:true,protocol:'Uniswap v2',factory:NETWORKS.ethereum.factory,token0:A,token1:B,totalSupply:'1000',reserve0:'10000000',reserve1:'2000000000000000000',...changes});

test('LP reserve proportions use exact base units with 0, 6, 18 and 36 decimal observations',()=>{
  for(const [decimals,reserve,normalized] of [[0,100n,'5'],[6,100000000n,'5'],[18,100n*10n**18n,'5'],[36,10n**30n,'0.00000005']]){
    const result=lpComposition('ethereum','5',pair({totalSupply:'100',reserve0:reserve.toString(),reserve1:reserve.toString()}),[decimals,decimals]);
    assert.equal(result.poolSharePercent,'5');
    assert.equal(result.poolShareRoundedDown,false);
    assert.equal(result.underlying[0].amount,(reserve/20n).toString());
    assert.equal(result.underlying[0].normalizedAmount,normalized);
    assert.equal(result.underlying[0].roundedDown,false);
    assert.equal(result.underlying[0].contract,A);
    assert.equal(result.underlying[1].contract,B);
  }
});

test('multiplication above uint256 remains exact before division and never passes through Number',()=>{
  const supply=(1n<<256n)-1n,held=supply-1n,reserve=(1n<<112n)-1n;
  assert.ok(held*reserve>=(1n<<256n));
  const result=lpComposition('ethereum',held.toString(),pair({totalSupply:supply.toString(),reserve0:reserve.toString(),reserve1:'0'}),[36,0]);
  // (supply - 1) * reserve / supply is exactly reserve - 1, rounded down.
  assert.equal(result.underlying[0].amount,(reserve-1n).toString());
  assert.equal(result.underlying[0].roundedDown,true);
  assert.equal(result.poolSharePercent,'99.99999999');
  assert.equal(result.poolShareRoundedDown,true);
  assert.equal(result.underlying[1].amount,'0');
  assert.equal(result.underlying[1].belowOneBaseUnit,false);
});

test('zero, fractional reserve units and tiny positive pool shares remain distinguishable',()=>{
  const lp=pair({totalSupply:'1000000000000000000000000',reserve0:'1',reserve1:'0'});
  const tiny=lpComposition('ethereum','1',lp,[18,null]);
  assert.equal(tiny.poolSharePercent,'0');
  assert.equal(tiny.poolShareBelowDisplayPrecision,true);
  assert.equal(tiny.poolShareRoundedDown,true);
  assert.equal(tiny.underlying[0].amount,'0');
  assert.equal(tiny.underlying[0].belowOneBaseUnit,true);
  assert.equal(tiny.underlying[0].roundedDown,true);
  assert.equal(tiny.underlying[1].normalizedAmount,null);
  const zero=lpComposition('ethereum','0',lp,[18,0]);
  assert.equal(zero.poolShareBelowDisplayPrecision,false);
  assert.equal(zero.poolShareRoundedDown,false);
  assert.equal(zero.underlying[0].belowOneBaseUnit,false);
  assert.equal(zero.underlying[0].roundedDown,false);
  const thirds=lpComposition('ethereum','1',pair({totalSupply:'3',reserve0:'10',reserve1:'7'}),[0,6]);
  assert.equal(thirds.poolSharePercent,'33.33333333');
  assert.equal(thirds.underlying[0].amount,'3');
  assert.equal(thirds.underlying[1].normalizedAmount,'0.000002');
});

test('composition rejects unverified, wrong-chain, contradictory and malformed inputs',()=>{
  const lp=pair();
  for(const invalid of [{...lp,verified:false},{...lp,protocol:'Uniswap v3'},{...lp,factory:NETWORKS.base.factory},{...lp,token0:B,token1:A},{...lp,token1:A},{...lp,totalSupply:'0'},{...lp,totalSupply:'01'},{...lp,reserve0:(1n<<112n).toString()},{...lp,reserve1:'-1'}])assert.throws(()=>lpComposition('ethereum','1',invalid));
  for(const balance of ['1001','-1','1.0','01',(1n<<256n).toString(),1])assert.throws(()=>lpComposition('ethereum',balance,lp));
  for(const decimals of [[37,18],[-1,18],[1.5,18],[undefined,18],[18],null])assert.throws(()=>lpComposition('ethereum','1',lp,decimals));
  assert.throws(()=>lpComposition('arbitrum','1',lp));
});

function inspectionFixture({underlyingDecimals=[6,18],held=5n*10n**18n,supply=1000n*10n**18n,reserves=[10000000000n,200n*10n**18n],reorg=false,beforeReply}={}){
  const calls=[];let blocks=0;
  const fetchImpl=async(path,options)=>{
    if(options.method==='GET')return json({items:[],link:{}});
    const request=JSON.parse(options.body),{method,params}=request;
    calls.push(request);
    assert.equal(path,'/api/watch/ethereum/rpc');
    assert.equal(options.credentials,'omit');
    if(beforeReply)await beforeReply(request,options.signal);
    let result;
    if(method==='eth_chainId')result='0x1';
    else if(method==='eth_blockNumber')result='0x20';
    else if(method==='eth_getBlockByNumber')result={number:'0x20',hash:++blocks===2&&reorg?OTHER_H:H};
    else if(method==='eth_getBalance')result='0x0';
    else if(method==='eth_getCode')result='0x6000';
    else if(method==='eth_call'){
      assert.equal(params[1],'0x20');
      const {to,data}=params[0];
      if(data==='0x313ce567'){
        if(to===T)result=uint(18);
        else{
          const observed=underlyingDecimals[to===A?0:1];
          if(observed==='error')return json({jsonrpc:'2.0',id:request.id,error:{code:-32000,message:'Private provider diagnostic must not be shown'}});
          result=typeof observed==='number'?uint(observed):observed;
        }
      }else if(data==='0x70a08231'+abiAddress(A))result=uint(held);
      else if(data==='0xc45a0155')result='0x'+abiAddress(NETWORKS.ethereum.factory);
      else if(data==='0x0dfe1681')result='0x'+abiAddress(A);
      else if(data==='0xd21220a7')result='0x'+abiAddress(B);
      else if(data==='0xe6a43905'+abiAddress(A)+abiAddress(B)){assert.equal(to,NETWORKS.ethereum.factory);result='0x'+abiAddress(T);}
      else if(data==='0x18160ddd')result=uint(supply);
      else if(data==='0x0902f1ac')result=uint(reserves[0])+uint(reserves[1]).slice(2)+uint(1000).slice(2);
      else assert.fail('Unexpected selector '+data);
    }else assert.fail('Unexpected RPC method '+method);
    return json({jsonrpc:'2.0',id:request.id,result});
  };
  return {calls,fetchImpl,repository:new WatchRepository({fetchImpl})};
}

test('inspection reads each underlying precision once and binds composition to the same unchanged block',async()=>{
  const {repository,calls}=inspectionFixture();
  const row=await repository.inspect('ethereum',A,T);
  assert.equal(row.lp.composition.poolSharePercent,'0.5');
  assert.equal(row.lp.composition.underlying[0].normalizedAmount,'50');
  assert.equal(row.lp.composition.underlying[1].normalizedAmount,'1');
  assert.equal(row.lp.block,'0x20');assert.equal(row.lp.blockHash,H);
  assert.deepEqual(calls.filter(p=>p.method==='eth_call'&&p.params[0].data==='0x313ce567').map(p=>p.params[0].to),[T,A,B]);
  assert.equal(calls.filter(p=>p.method==='eth_getBlockByNumber').length,2);
  assert.ok(calls.every(p=>! /send|sign|approve/i.test(p.method)));
});

test('missing, malformed and unsupported underlying precision preserves the verified pair and raw reserve share',async()=>{
  for(const failed of ['error','0x01',uint(37),uint((1n<<256n)-1n)]){
    const {repository}=inspectionFixture({underlyingDecimals:[failed,18]});
    const row=await repository.inspect('ethereum',A,T);
    assert.equal(row.lp.verified,true);
    assert.equal(row.lp.composition.underlying[0].amount,'50000000');
    assert.equal(row.lp.composition.underlying[0].decimals,null);
    assert.equal(row.lp.composition.underlying[0].normalizedAmount,null);
    assert.equal(row.lp.composition.underlying[1].normalizedAmount,'1');
    assert.doesNotMatch(JSON.stringify(row),/Private provider diagnostic/);
  }
});

test('a reorg during underlying reads prevents the entire LP observation from being published',async()=>{
  const {repository,calls}=inspectionFixture({reorg:true});
  await assert.rejects(repository.inspect('ethereum',A,T),/block changed/);
  assert.equal(calls.filter(p=>p.method==='eth_call'&&p.params[0].data==='0x313ce567').length,3);
});

test('cancellation during precision observation aborts without another metadata read or partial composition',async()=>{
  const abort=new AbortController();let entered;
  const started=new Promise(resolve=>entered=resolve);
  const {repository,calls}=inspectionFixture({beforeReply:async(request,signal)=>{
    if(request.method==='eth_call'&&request.params[0].to===A&&request.params[0].data==='0x313ce567'){
      entered();await new Promise((_resolve,reject)=>signal.addEventListener('abort',()=>reject(new DOMException('cancel','AbortError')),{once:true}));
    }
  }});
  const pending=repository.inspect('ethereum',A,T,abort.signal);
  await started;abort.abort();await assert.rejects(pending,{name:'AbortError'});
  assert.equal(calls.filter(p=>p.method==='eth_call'&&p.params[0].to===B&&p.params[0].data==='0x313ce567').length,0);
  assert.equal(calls.filter(p=>p.method==='eth_getBlockByNumber').length,1);
});

test('composition requires an explicit inspected search and stale inspection cannot replace a newer address',async()=>{
  let release,inspectionCalls=0,searchCalls=0;
  const pending=new Promise(resolve=>release=resolve);
  const controller=new WatchController(()=>{}, {balance:async()=>{searchCalls++;return {amount:'0',tag:'0x20'};},page:async()=>{searchCalls++;return {rows:[],next:null,omitted:0};},inspect:async()=>{inspectionCalls++;return pending;}});
  await controller.inspect(T);
  await controller.search({owner:A,key:'ethereum',consent:false});
  assert.equal(inspectionCalls,0);assert.equal(searchCalls,0);
  await controller.search({owner:A,key:'ethereum',consent:true});
  assert.equal(searchCalls,3);assert.equal(inspectionCalls,0);
  const old=controller.inspect(T);
  await controller.search({owner:B,key:'ethereum',consent:true});
  release({contract:T,lp:{composition:lpComposition('ethereum','1',pair())}});
  await old;
  assert.equal(controller.state.owner,B);assert.deepEqual(controller.state.tokens,[]);
  controller.dispose();
});

// Small DOM port to exercise the shipped app/controller/repository event path;
// no HTML parser, browser, provider or external network is involved.
class Element {
  constructor(){this.children=[];this.listeners=new Map();this.value='';this.checked=false;this.hidden=false;this.disabled=false;this._text='';}
  set textContent(value){this._text=String(value);this.children=[];}
  get textContent(){return [this._text,...this.children.map(child=>child.textContent)].join(' ');}
  append(...children){this.children.push(...children);}
  replaceChildren(...children){this._text='';this.children=children;}
  addEventListener(type,listener){this.listeners.set(type,listener);}
  fire(type){this.listeners.get(type)?.({preventDefault(){}});}
}
async function settled(predicate){for(let n=0;n<100;n++){if(predicate())return;await nextTurn();}assert.fail('Public view did not settle.');}

test('shipped explorer UI renders tiny shares, raw units, metadata N/A and exact block context without automatic queries',async t=>{
  const saved={document:globalThis.document,window:globalThis.window,fetch:globalThis.fetch};
  const elements=new Map(),windowEvents=new Map();
  const byId=id=>{if(!elements.has(id))elements.set(id,new Element());return elements.get(id);};
  const {fetchImpl,calls}=inspectionFixture({underlyingDecimals:['error',6],held:1n,supply:10n**24n,reserves:[1n,10000000000n]});
  let requests=0;
  globalThis.document={getElementById:byId,createElement:()=>new Element()};
  globalThis.window={addEventListener:(type,listener)=>windowEvents.set(type,listener)};
  globalThis.fetch=async(...args)=>{requests++;return fetchImpl(...args);};
  t.after(()=>{
    windowEvents.get('pagehide')?.();
    for(const [key,value] of Object.entries(saved)){if(value===undefined)delete globalThis[key];else globalThis[key]=value;}
  });
  byId('watch-network').value='ethereum';
  await import('../web/watch-app.mjs?lp-composition-ui');
  assert.equal(requests,0);
  byId('watch-address').value=A;
  byId('watch-search').fire('submit');
  await nextTurn();assert.equal(requests,0);
  byId('watch-consent').checked=true;
  byId('watch-consent').fire('change');
  byId('watch-search').fire('submit');
  await settled(()=>byId('watch-status').textContent.startsWith('Search complete.'));
  assert.equal(calls.filter(p=>p.method==='eth_call').length,0);
  byId('watch-contract').value=T;
  byId('watch-inspect').fire('submit');
  await settled(()=>byId('watch-tokens').textContent.includes('Your LP reserve composition'));
  const text=byId('watch-tokens').textContent;
  assert.ok(text.includes('Pool share: <0.00000001%'));
  assert.ok(text.includes('Token quantity: N/A · decimals unavailable or unsupported'));
  assert.ok(text.includes('Token quantity: <0.000001 (below one base unit)'));
  assert.ok(text.includes('Exact LP share in base units: 1 / 1000000000000000000000000'));
  assert.ok(text.includes('Ethereum · chain 1 · reserve observation at block 32'));
  assert.ok(text.includes('Block hash: '+H));
  assert.ok(text.includes(A)&&text.includes(B));
  assert.ok(text.includes('not a redemption quote, token value or realized return'));
  assert.doesNotMatch(text,/Private provider diagnostic|Pool share: 0%/);
  const completedRequests=requests;await nextTurn();assert.equal(requests,completedRequests);
  byId('watch-clear').fire('click');
  assert.equal(byId('watch-result').hidden,true);
  assert.ok(!byId('watch-tokens').textContent.includes('Your LP reserve composition'));
  assert.equal(requests,completedRequests);
});
