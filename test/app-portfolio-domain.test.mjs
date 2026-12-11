// SPDX-License-Identifier: Apache-2.0
import test from 'node:test';
import assert from 'node:assert/strict';
import {createAppPortfolio} from '../web/app-portfolio-domain.mjs';
import {NETWORKS} from '../web/watch-domain.mjs';
const address='0x'+'1'.repeat(40),contract='0x'+'2'.repeat(40),token0='0x'+'3'.repeat(40),token1='0x'+'4'.repeat(40);
const indexed=(i=2,overrides={})=>({network:'ethereum',contract:'0x'+String(i).repeat(40),symbol:'TOKEN',name:'Token',amount:'1000000',decimals:6,...overrides});
function fixture({rows=[indexed()],pageError=false,balanceError=false,inspect}={}){
  const calls=[];let time=100000;
  const repository={
    balance:async(...args)=>{calls.push(['balance',...args]);if(balanceError)throw new Error('upstream failure');return {amount:'1000000000000000000'};},
    page:async(...args)=>{calls.push(['page',...args]);if(pageError)throw new Error('upstream failure');return {rows,omitted:0,next:null};},
    inspect:async(...args)=>{calls.push(['inspect',...args]);if(inspect)return inspect(...args);return {...rows.find(row=>row.contract===args[2]),verified:true,lp:null};},
  };
  const api=createAppPortfolio({repository,now:()=>time});return {api,calls,setTime:value=>time=value};
}
const request={network:'ethereum',address};
test('construction is inert and mainnet native/token values stay exact with unknown USD',async()=>{
  const f=fixture();assert.equal(f.calls.length,0);const result=await f.api.read(request);
  assert.equal(result.assets[0].amount,'1');assert.equal(result.assets[1].amount,'1');assert.equal(result.totalUsd,null);
  assert.equal(result.assets.every(row=>row.usdValue===null),true);assert.equal(result.assets[1].classification,'verified-token');
  assert.equal(result.observedAt,100000);assert.equal(result.expiresAt,160000);assert.equal(Object.isFrozen(result.assets),true);
});
test('no account and no price lookup is made and testnets are rejected before any reads',async()=>{
  const f=fixture();await assert.rejects(f.api.read({...request,network:'sepolia'}),/SUPPORTED_MAINNET/);assert.equal(f.calls.length,0);
  await assert.rejects(f.api.read({...request,address:'not-an-address'}));assert.equal(f.calls.length,0);
});
test('an LP-looking name alone never creates a DeFi position',async()=>{
  const f=fixture({rows:[indexed(2,{symbol:'UNI-V2',name:'Uniswap V2'})]});const result=await f.api.read(request);
  assert.equal(result.assets.some(row=>row.kind==='lp'),false);
});
test('canonical verified LP moves to LP kind with exact reserve composition',async()=>{
  const f=fixture({inspect:async()=>({...indexed(2,{decimals:18,amount:'1'}),verified:true,lp:{verified:true,protocol:'Uniswap v2',factory:NETWORKS.ethereum.factory,token0,token1,totalSupply:'10',reserve0:'100',reserve1:'200'}})});
  const result=await f.api.read(request),lp=result.assets.find(row=>row.kind==='lp');
  assert.equal(lp.classification,'verified-lp');assert.equal(lp.lp.composition.poolSharePercent,'10');assert.equal(lp.lp.composition.underlying[0].amount,'10');assert.equal(lp.usdValue,null);
});
test('foreign factory or network can never supply an LP observation',async()=>{
  for(const override of [{network:'base'},{lp:{verified:true,protocol:'Uniswap v2',factory:NETWORKS.base.factory}}]){
    const f=fixture({inspect:async()=>({...indexed(),verified:true,...override})}),result=await f.api.read(request);
    assert.equal(result.assets.some(row=>row.kind==='lp'),false);assert.equal(result.partial,true);assert.ok(result.failures.includes('contract-check'));
  }
});
test('contract checks are bounded to three and at most two concurrent reads',async()=>{
  let active=0,peak=0;const rows=[2,3,4,5,6].map(value=>indexed(value));
  const f=fixture({rows,inspect:async(network,owner,target)=>{active++;peak=Math.max(peak,active);await new Promise(resolve=>setTimeout(resolve,5));active--;return {...rows.find(row=>row.contract===target),verified:true};}});
  const result=await f.api.read(request);assert.equal(f.calls.filter(row=>row[0]==='inspect').length,3);assert.equal(peak,2);assert.equal(result.coverage.uncheckedContracts,2);assert.equal(result.partial,true);
});
test('partial public-provider failure retains valid observations without fabricating zeroes',async()=>{
  const nativeFailed=await fixture({balanceError:true}).api.read(request);assert.equal(nativeFailed.assets.some(row=>row.contract===null),false);assert.equal(nativeFailed.partial,true);
  const tokensFailed=await fixture({pageError:true}).api.read(request);assert.equal(tokensFailed.assets.length,1);assert.equal(tokensFailed.assets[0].symbol,'ETH');assert.equal(tokensFailed.partial,true);
  await assert.rejects(fixture({pageError:true,balanceError:true}).api.read(request),/PORTFOLIO_UNAVAILABLE/);
});
test('zero holdings remain actual zeroes and cause no contract inspections',async()=>{
  const f=fixture({rows:[indexed(2,{amount:'0'})]}),result=await f.api.read(request);
  assert.equal(result.assets[1].amount,'0');assert.equal(f.calls.some(row=>row[0]==='inspect'),false);assert.equal(result.totalUsd,null);
});
test('cancelled reads never return previous owner data',async()=>{
  const controller=new AbortController();let release;const waiting=new Promise(resolve=>release=resolve);
  const f=fixture({inspect:async()=>{await waiting;return {...indexed(),verified:true};}}),read=f.api.read(request,{signal:controller.signal});
  await new Promise(resolve=>setTimeout(resolve,0));controller.abort();release();await assert.rejects(read,{name:'AbortError'});
});
test('manual inspection uses exact owner, mainnet and contract and returns a standalone observation',async()=>{
  const f=fixture(),result=await f.api.inspect({...request,contract});assert.equal(result.asset.contract,contract);assert.equal(result.address,address);
  assert.deepEqual(f.calls[0].slice(0,4),['inspect','ethereum',address,contract]);assert.equal(f.calls.length,1);
});
test('clock rollback rejects an observation instead of publishing a fresh timestamp',async()=>{
  const f=fixture({inspect:async()=>{f.setTime(1);return {...indexed(),verified:true};}});await assert.rejects(f.api.read(request),/CLOCK_UNAVAILABLE/);
});
test('empty supported observations never imply complete DeFi coverage',async()=>{
  const result=await fixture({rows:[]}).api.read(request);assert.equal(result.partial,true);assert.equal(result.completeWithinSupportedScope,true);assert.equal(result.coverage.otherProtocolsCovered,false);
});
test('indexed and canonical block provenance survives fetch time without a freshness upgrade',async()=>{
  const f=fixture({rows:[indexed(2,{amount:'0',block:1})]}),result=await f.api.read(request),row=result.assets[1];
  assert.equal(row.source,'indexer');assert.equal(row.block,1);assert.equal(row.blockHash,null);assert.equal(row.classification,'indexed');assert.equal(result.fetchedAt,100000);
  const checked=await fixture({inspect:async()=>({...indexed(),verified:true,block:'0x123',blockHash:'0x'+'a'.repeat(64)})}).api.read(request);
  assert.equal(checked.assets[1].source,'rpc');assert.equal(checked.assets[1].block,'0x123');assert.equal(checked.assets[1].blockHash,'0x'+'a'.repeat(64));
});
test('a verified LP with a current zero balance is not a held position',async()=>{
  const f=fixture({inspect:async()=>({...indexed(2,{decimals:18,amount:'0'}),verified:true,lp:{verified:true,protocol:'Uniswap v2',factory:NETWORKS.ethereum.factory,token0,token1,totalSupply:'10',reserve0:'100',reserve1:'200'}})});
  const result=await f.api.read(request),row=result.assets[1];assert.equal(row.kind,'lp');assert.equal(row.held,false);assert.equal(row.amount,'0');
});
