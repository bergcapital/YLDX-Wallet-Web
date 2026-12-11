// SPDX-License-Identifier: Apache-2.0
import test from 'node:test';
import assert from 'node:assert/strict';
import {collectPortfolioPriceAssets,assetReferences,valuePortfolioUsd,currentUsdValuation} from '../web/app-valuation-domain.mjs';
import {NETWORKS,lpComposition} from '../web/watch-domain.mjs';
const NOW=1000000,OWNER='0x'+'1'.repeat(40),A='0x'+'2'.repeat(40),B='0x'+'3'.repeat(40),PAIR='0x'+'4'.repeat(40);
function token({network='ethereum',contract=A,units='1000000',decimals=6,...rest}={}){return {id:network+':'+(contract??'native'),network,contract,units,decimals,kind:'token',classification:'verified-token',source:'rpc',held:BigInt(units)>0n,block:'0x123',blockHash:'0x'+'a'.repeat(64),...rest};}
const native=(overrides={})=>token({contract:null,units:'1000000000000000000',decimals:18,...overrides});
function lp({network='ethereum',units='1',supply='10',reserve0='100000000',reserve1='2000000',underlyingDecimals=[6,6],...rest}={}){
 const evidence={verified:true,protocol:'Uniswap v2',factory:NETWORKS[network].factory,token0:A,token1:B,totalSupply:supply,reserve0,reserve1};
 return {...token({network,contract:PAIR,units,decimals:18}),kind:'lp',classification:'verified-lp',lp:{protocol:evidence.protocol,factory:evidence.factory,token0:A,token1:B,composition:lpComposition(network,units,evidence,underlyingDecimals)},...rest};
}
const snapshot=(assets=[native(),token()],overrides={})=>({network:'ethereum',address:OWNER,observedAt:NOW,fetchedAt:NOW,expiresAt:NOW+60000,assets,partial:true,completeWithinSupportedScope:true,...overrides});
function envelope(s,overrides={}){
 const ids=collectPortfolioPriceAssets(s).assetIds;
 return {schema:'yldx.asset-prices.v1',source:'DefiLlama',currency:'USD',observedAt:NOW,expiresAt:NOW+30000,prices:ids.map(assetId=>({assetId,priceUsd:assetId==='coingecko:ethereum'?'2395.6':'0.97',timestamp:NOW-1000,confidence:0.999,decimals:assetId==='coingecko:ethereum'?null:6})),missing:[],...overrides};
}
const value=(s,prices=envelope(s),now=NOW)=>valuePortfolioUsd(s,prices,{now});

test('native ETH and exact network-contract prices produce a covered approximate subtotal, never full net worth',()=>{
 const s=snapshot(),r=value(s);
 assert.equal(r.coveredTotalUsd,'2396.57');assert.equal(r.fullTotalUsd,null);assert.equal(r.approximate,true);assert.equal(r.coverage.portfolioDiscoveryPartial,true);
 assert.deepEqual(r.assets.map(row=>row.assetId),['ethereum:native','ethereum:'+A]);assert.equal(r.assets[0].priceSources[0].assetId,'coingecko:ethereum');
 assert.equal(r.coverage.completeWithinObservedAssets,true);assert.equal(r.expiresAt,NOW+30000);
});
test('Ethereum and Base native currency share only the known ETH identity',()=>{
 const s=snapshot([native({network:'base'})],{network:'base'}),refs=assetReferences(s);
 assert.deepEqual(refs.assetIds,['coingecko:ethereum']);assert.equal(value(s).assets[0].assetId,'base:native');
});
test('same ERC20 bytes on different supported networks request different prices',()=>{
 assert.deepEqual(collectPortfolioPriceAssets(snapshot([token()])).assetIds,['ethereum:'+A]);
 assert.deepEqual(collectPortfolioPriceAssets(snapshot([token({network:'base'})],{network:'base'})).assetIds,['base:'+A]);
});
test('symbols, token names, stablecoin claims and native-like contract labels never establish a dollar peg',()=>{
 const s=snapshot([token({symbol:'USDC',name:'ETH'})]),e=envelope(s,{prices:[],missing:['ethereum:'+A]}),r=value(s,e);
 assert.equal(r.assets[0].valueUsd,null);assert.equal(r.coveredTotalUsd,null);assert.equal(r.assets[0].status,'unpriced');
});
test('quantities larger than Number safe range and fractional market prices retain every decimal',()=>{
 const s=snapshot([token({units:'9007199254740993000001',decimals:6})]),e=envelope(s);e.prices[0].priceUsd='0.123456789012345678';
 assert.equal(value(s,e).coveredTotalUsd,'1111999897984716.004132472729767266345678');
});
test('one atomic token at maximum decimals and eighteen-place price stays positive below a cent',()=>{
 const s=snapshot([token({units:'1',decimals:36})]),e=envelope(s);e.prices[0].priceUsd='0.000000000000000001';e.prices[0].decimals=36;
 assert.equal(value(s,e).coveredTotalUsd,'0.'+'0'.repeat(53)+'1');
});
test('summation occurs before any display cent rounding',()=>{
 const s=snapshot([token({units:'1',decimals:0}),token({contract:B,units:'1',decimals:0})]),e=envelope(s);
 for(const row of e.prices){row.priceUsd='0.006';row.decimals=0;}
 assert.equal(value(s,e).coveredTotalUsd,'0.012');
});
test('actual zero quantity needs no quote, while unknown positive holdings cannot turn the summary into zero',()=>{
 const zero=token({units:'0'}),positive=token({contract:B}),s=snapshot([zero,positive]),r=value(s,null);
 assert.equal(r.assets[0].status,'zero');assert.equal(r.assets[0].valueUsd,'0');assert.equal(r.assets[1].valueUsd,null);assert.equal(r.coveredTotalUsd,null);assert.equal(r.coverage.unknownPositiveAssetCount,1);
 assert.equal(value(snapshot([zero]),null).coveredTotalUsd,'0');
});
test('empty observations stay unknown rather than inventing a zero portfolio',()=>{
 const s=snapshot([]),r=value(s,null);assert.deepEqual(collectPortfolioPriceAssets(s).assetIds,[]);assert.equal(r.coveredTotalUsd,null);assert.equal(r.coverage.completeWithinObservedAssets,false);
});
test('one missing positive price excludes only that position and marks coverage partial',()=>{
 const s=snapshot(),e=envelope(s);e.prices=e.prices.slice(0,1);e.missing=['ethereum:'+A];const r=value(s,e);
 assert.equal(r.coveredTotalUsd,'2395.6');assert.equal(r.coverage.unpricedAssetCount,1);assert.equal(r.coverage.completeWithinObservedAssets,false);assert.equal(r.assets[1].valueUsd,null);
});
test('canonical LP value is both exact underlying quantities, ignoring any direct LP price',()=>{
 const s=snapshot([lp()]),e=envelope(s);e.prices[0].priceUsd='2';e.prices[1].priceUsd='3';const r=value(s,e);
 assert.deepEqual(collectPortfolioPriceAssets(s).assetIds,['ethereum:'+A,'ethereum:'+B]);assert.equal(r.coveredTotalUsd,'20.6');assert.equal(r.assets[0].method,'verified-underlying-sum');assert.equal(r.assets[0].priceSources.length,2);
 const extra=structuredClone(e);extra.prices.push({...extra.prices[0],assetId:'ethereum:'+PAIR,priceUsd:'999999'});assert.throws(()=>value(s,extra),/PRICE_IDENTITY/);
});
test('direct holdings and LP reserve holdings are distinct positions, not double counted or incorrectly deduplicated',()=>{
 const s=snapshot([token({units:'1000000'}),lp()]),e=envelope(s);e.prices[0].priceUsd='2';e.prices[1].priceUsd='3';
 assert.deepEqual(collectPortfolioPriceAssets(s).assetIds,['ethereum:'+A,'ethereum:'+B]);assert.equal(value(s,e).coveredTotalUsd,'22.6');
});
test('LP missing one reserve price is entirely unpriced, never a falsely complete one-leg valuation',()=>{
 const s=snapshot([lp()]),e=envelope(s);e.prices.pop();e.missing=['ethereum:'+B];const r=value(s,e);
 assert.equal(r.assets[0].valueUsd,null);assert.equal(r.coveredTotalUsd,null);assert.equal(r.assets[0].priceSources.length,0);
});
test('price feed decimals never repair missing underlying precision',()=>{
 const s=snapshot([lp({underlyingDecimals:[null,6]})]),e=envelope(s),r=value(s,e);
 assert.deepEqual(collectPortfolioPriceAssets(s).assetIds,['ethereum:'+B]);assert.equal(r.assets[0].status,'unknown-precision');assert.equal(r.coveredTotalUsd,null);
});
test('LP floor rounding is retained as approximate quantity metadata',()=>{
 const s=snapshot([lp({supply:'3',reserve0:'10',reserve1:'20',underlyingDecimals:[0,0]})]),e=envelope(s);for(const row of e.prices)row.decimals=0;
 const r=value(s,e);assert.equal(r.assets[0].quantityRoundedDown,true);assert.equal(r.coveredTotalUsd,'8.73');
});
test('LP-looking names remain ordinary token estimates until canonical verification exists',()=>{
 const s=snapshot([token({symbol:'UNI-V2',name:'Uniswap V2',classification:'indexed',source:'indexer'})]);
 assert.deepEqual(collectPortfolioPriceAssets(s).assetIds,['ethereum:'+A]);assert.equal(value(s).assets[0].method,'token-quantity-times-price');
});
test('foreign factory, wrong LP pair, mismatched LP balance and disguised verified LP fail closed',()=>{
 const row=lp();
 for(const mutate of [r=>r.lp.factory=NETWORKS.base.factory,r=>r.lp.token1=A,r=>r.lp.composition.balance='2',r=>r.lp.composition.underlying[0].contract=B,r=>r.kind='token']){
  const bad=structuredClone(row);mutate(bad);assert.throws(()=>collectPortfolioPriceAssets(snapshot([bad])),/LP|CLASSIFICATION/);
 }
});
test('a zero LP needs no price and its underlying legs never increase the subtotal',()=>{
 const s=snapshot([lp({units:'0'})]),r=value(s,null);assert.deepEqual(collectPortfolioPriceAssets(s).assetIds,[]);assert.equal(r.assets[0].status,'zero');assert.equal(r.coveredTotalUsd,'0');
});
test('price precision mismatch is unknown and native ETH never adopts arbitrary precision',()=>{
 const s=snapshot([token()]),e=envelope(s);e.prices[0].decimals=18;const r=value(s,e);assert.equal(r.assets[0].status,'price-precision-mismatch');assert.equal(r.coveredTotalUsd,null);
 assert.throws(()=>collectPortfolioPriceAssets(snapshot([native({decimals:6})])),/PRECISION/);
});
test('zero market price, negative/float/scientific/noncanonical/overlarge prices are rejected',()=>{
 const s=snapshot([token()]);
 for(const price of ['0','-1','1e3','1.0','01','0.0000000000000000001','1000000000000.1',1,NaN]){const e=envelope(s);e.prices[0].priceUsd=price;assert.throws(()=>value(s,e),/PRICE_VALUE/);}
});
test('confidence below 0.9, nonfinite confidence and missing contract precision fail closed',()=>{
 const s=snapshot([token()]);for(const patch of [{confidence:0.899},{confidence:NaN},{confidence:1.01},{decimals:null},{decimals:'6'}]){const e=envelope(s);Object.assign(e.prices[0],patch);assert.throws(()=>value(s,e),/PRICE_TIME_OR_CONFIDENCE|PRICE_PRECISION/);}
});
test('expired envelope or quote cannot renew an observation or supply a stale value',()=>{
 const s=snapshot([token()]),e=envelope(s);assert.equal(value(s,e,NOW+30001).assets[0].status,'stale-prices');
 e.prices[0].timestamp=NOW-900000;e.expiresAt=NOW+1;assert.throws(()=>value(s,e),/PRICE_TIME/);
});
test('future prices beyond skew and overlong proxy TTL are rejected',()=>{
 const s=snapshot([token()]);for(const mutate of [e=>e.prices[0].timestamp=NOW+30001,e=>e.expiresAt=NOW+30001,e=>e.observedAt=NOW+30001]){const e=envelope(s);mutate(e);assert.throws(()=>value(s,e),/PRICE_TIME/);}
});
test('stale zero and positive observations are unknown even when price feed is fresh',()=>{
 const s=snapshot([token({units:'0'}),token({contract:B})]),e=envelope(s,{observedAt:NOW+60001,expiresAt:NOW+90001});for(const p of e.prices)p.timestamp=NOW+60000;
 const r=value(s,e,NOW+60001);assert.equal(r.coveredTotalUsd,null);assert.equal(r.coverage.staleAssetCount,2);assert.equal(r.coverage.zeroAssetCount,0);assert.equal(r.coverage.observationStale,true);
});
test('fresh manual inspection does not renew earlier holdings or the aggregate observation',()=>{
 const s=snapshot([token(),token({contract:B,fetchedAt:NOW+60001})]),e=envelope(s,{observedAt:NOW+60001,expiresAt:NOW+90001});for(const p of e.prices)p.timestamp=NOW+60000;
 const r=value(s,e,NOW+60001);assert.equal(r.assets[0].status,'stale-observation');assert.equal(r.assets[1].status,'priced');assert.equal(r.coverage.observationStale,true);assert.equal(r.coveredTotalUsd,'0.97');assert.equal(r.expiresAt,NOW+90001);
});
test('row future time/clock rollback cannot produce a current quantity value',()=>{
 const s=snapshot([token({fetchedAt:NOW+1})]);assert.equal(value(s).assets[0].status,'stale-observation');
 assert.throws(()=>valuePortfolioUsd(s,envelope(s),{now:NaN}),/CLOCK/);assert.throws(()=>valuePortfolioUsd(s,envelope(s)),/CLOCK/);
});
test('unsupported networks, foreign rows and uppercase/unbound contracts fail before price collection',()=>{
 for(const s of [snapshot([token()],{network:'sepolia'}),snapshot([token({network:'base'})]),snapshot([token({contract:'0x'+'A'.repeat(40)})]),snapshot([token({id:'ethereum:'+B})])])assert.throws(()=>collectPortfolioPriceAssets(s),/MAINNET|MISMATCH/);
});
test('duplicate asset identities, invalid atomic quantities and oversized snapshots are rejected',()=>{
 for(const s of [snapshot([token(),token()]),snapshot([{...token(),units:'1.2'}]),snapshot(Array.from({length:65},()=>token()))])assert.throws(()=>collectPortfolioPriceAssets(s));
});
test('feed requests are deduplicated and bounded to 60 with explicit omission of additional identities',()=>{
 const rows=Array.from({length:64},(_,i)=>token({contract:'0x'+(i+1).toString(16).padStart(40,'0')})),s=snapshot(rows),refs=collectPortfolioPriceAssets(s),r=value(s);
 assert.equal(refs.assetIds.length,60);assert.equal(refs.omittedAssetIds.length,4);assert.equal(refs.complete,false);assert.equal(r.coverage.unpricedAssetCount,4);assert.equal(r.coverage.priceRequestComplete,false);assert.equal(r.coverage.completeWithinObservedAssets,false);
});
test('price IDs must exactly partition requested contracts; duplicates and stale wrong-snapshot response fail',()=>{
 const s=snapshot([token()]);
 for(const mutate of [e=>e.prices.push(e.prices[0]),e=>e.missing.push('ethereum:'+A),e=>e.prices[0].assetId='base:'+A,e=>e.prices=[],e=>e.missing.push('ethereum:'+B)]){const e=envelope(s);mutate(e);assert.throws(()=>value(s,e),/IDENTITY|COVERAGE/);}
});
test('unexpected envelope fields/provider/currency and per-price fields cannot silently change semantics',()=>{
 const s=snapshot([token()]);for(const patch of [{source:'Other'},{currency:'EUR'},{schema:'other'},{rate:1}])assert.throws(()=>value(s,envelope(s,patch)),/ENVELOPE/);
 const e=envelope(s);e.prices[0].balance='999';assert.throws(()=>value(s,e),/IDENTITY/);
});
test('input getters are rejected without evaluation; frozen inputs and output nested records remain immutable',()=>{
 let reads=0;const bad=snapshot();Object.defineProperty(bad,'network',{get(){reads++;return 'ethereum';},enumerable:true});assert.throws(()=>collectPortfolioPriceAssets(bad));assert.equal(reads,0);
 const s=snapshot(),e=envelope(s),before=JSON.stringify({s,e}),r=value(s,e);
 assert.equal(JSON.stringify({s,e}),before);assert.equal(Object.isFrozen(r),true);assert.equal(Object.isFrozen(r.assets),true);assert.equal(Object.isFrozen(r.assets[0].priceSources[0]),true);assert.equal(Object.isFrozen(r.coverage.omittedAssetIds),true);assert.throws(()=>{r.assets[0].valueUsd='999';},TypeError);
});
test('block identity and fetch time are preserved without calling an indexer block fresh',()=>{
 const s=snapshot([token({classification:'indexed',source:'indexer',block:1,blockHash:null})]),r=value(s);
 assert.deepEqual(r.assets[0].observation,{source:'indexer',block:1,blockHash:null,fetchedAt:NOW});assert.equal(r.approximate,true);
});

test('actual portfolio reader output composes with prices without changing public observation identity',async()=>{
 const {createAppPortfolio}=await import('../web/app-portfolio-domain.mjs');
 const api=createAppPortfolio({now:()=>NOW,repository:{balance:async()=>({amount:'1',tag:'0x456',hash:'0x'+'b'.repeat(64)}),page:async()=>({rows:[{network:'ethereum',contract:A,name:'Unverified stablecoin',symbol:'USDC',amount:'7',decimals:6,block:1}],omitted:0,next:null}),inspect:async()=>{throw new Error('Unverified');}}});
 const s=await api.read({network:'ethereum',address:OWNER}),r=value(s);
 assert.equal(r.assets[0].valueUsd,'0.0000000000000023956');assert.equal(r.assets[1].valueUsd,'0.00000679');assert.equal(r.coveredTotalUsd,'0.0000067900000023956');assert.equal(r.assets[1].observation.source,'indexer');assert.equal(s.totalUsd,null);assert.equal(r.fullTotalUsd,null);
});
test('opaque third-party API data and client valuation claims are not copied into the result',()=>{
 const s=snapshot([token({usdValue:'999999',customerId:'private',token:'not-a-price'})]),e=envelope(s),r=value(s,e);
 assert.equal(r.assets[0].valueUsd,'0.97');assert.equal(JSON.stringify(r).includes('999999'),false);assert.equal(JSON.stringify(r).includes('customerId'),false);assert.equal(JSON.stringify(r).includes(OWNER),false);
});
test('source timestamp, confidence and bounded quote lifetime survive without monetary Number conversion',()=>{
 const s=snapshot([token()]),e=envelope(s);e.prices[0].timestamp=NOW-899990;e.expiresAt=NOW+10;e.prices[0].confidence=0.9;
 const r=value(s,e);assert.deepEqual(r.assets[0].priceSources,[{assetId:'ethereum:'+A,source:'DefiLlama',timestamp:NOW-899990,confidence:0.9}]);assert.equal(r.expiresAt,NOW+10);
 assert.equal(value(s,e,NOW+11).assets[0].valueUsd,null);
});


test('positive LP below atomic reserve precision is unknown, even when one token can be worth far more than a cent',()=>{
 const s=snapshot([lp({supply:'100',reserve0:'1',reserve1:'1',underlyingDecimals:[0,0]})]),e=envelope(s);
 for(const row of e.prices){row.priceUsd='1000000000000';row.decimals=0;}
 const r=value(s,e);assert.equal(r.assets[0].status,'quantity-below-precision');assert.equal(r.assets[0].valueUsd,null);assert.equal(r.coveredTotalUsd,null);assert.equal(r.coverage.unknownPositiveAssetCount,1);assert.equal(r.assets[0].quantityRoundedDown,true);
});
test('one below-precision LP reserve leg excludes the complete position rather than inventing a lower-bound total',()=>{
 const s=snapshot([lp({supply:'100',reserve0:'1',reserve1:'2000000',underlyingDecimals:[0,6]})]),e=envelope(s);e.prices[0].decimals=0;
 const r=value(s,e);assert.equal(r.assets[0].status,'quantity-below-precision');assert.equal(r.assets[0].valueUsd,null);assert.equal(r.coveredTotalUsd,null);
});
test('out-of-Date-range observation, price and explicit clock cannot reach UI date formatting',()=>{
 const tooLarge=8640000000000001,s=snapshot([token()]);
 assert.throws(()=>valuePortfolioUsd(s,envelope(s),{now:tooLarge}),/CLOCK/);
 assert.throws(()=>collectPortfolioPriceAssets(snapshot([token()],{fetchedAt:tooLarge,observedAt:tooLarge,expiresAt:tooLarge})),/OBSERVATION_TIME/);
 const e=envelope(s);e.prices[0].timestamp=tooLarge;assert.throws(()=>value(s,e),/PRICE_TIME/);
});

test('USD display preserves huge amounts and rounds exact cents without Number conversion',async()=>{
 const {formatUsdAmount}=await import('../web/app-valuation-domain.mjs');
 assert.equal(formatUsdAmount('9007199254740993.125'),'$9,007,199,254,740,993.13');assert.equal(formatUsdAmount('0.009999'),'<'+'$0.01');assert.equal(formatUsdAmount('0'),'$0.00');assert.equal(formatUsdAmount('0.01'),'$0.01');assert.equal(formatUsdAmount('0.995'),'$1.00');
 assert.equal(formatUsdAmount('1234.56','ru'),'1\u00a0234,56\u00a0$');assert.equal(formatUsdAmount('1234.56','it'),'1.234,56\u00a0$');assert.equal(formatUsdAmount('0.000001','es'),'<0,01\u00a0$');assert.throws(()=>formatUsdAmount('1e10'));
});


test('remote server clock ahead100ms,1000ms or30s stays displayable within agreed skew, with a client-bounded lifetime',()=>{
 for(const skew of [100,1000,30000]){const s=snapshot([native()]),e=envelope(s,{observedAt:NOW+skew,expiresAt:NOW+skew+30000}),r=value(s,e);assert.equal(r.coveredTotalUsd,'2395.6');assert.equal(r.calculatedAt,NOW);assert.equal(r.observedAt,NOW+skew);assert.equal(currentUsdValuation(r,NOW),r);assert.equal(r.expiresAt,NOW+30000);assert.equal(currentUsdValuation(r,NOW+30001),null);}
});
test('client rollback after a cached calculation is unknown even if it stays after the original quantity fetch',()=>{
 const s=snapshot([native()]),at=NOW+1000,e=envelope(s,{observedAt:at+100,expiresAt:at+30100}),r=valuePortfolioUsd(s,e,{now:at});assert.equal(r.calculatedAt,at);assert.equal(currentUsdValuation(r,at),r);assert.equal(currentUsdValuation(r,NOW+500),null);assert.equal(currentUsdValuation(r,NOW-1),null);assert.equal(currentUsdValuation({...r,calculatedAt:undefined},at),null);
});
test('new client calculation and fresh remote prices cannot renew old quantities or cached price expiry',()=>{
 const s=snapshot([native()]),at=NOW+60001,e=envelope(s,{observedAt:at+100,expiresAt:at+30100});e.prices[0].timestamp=at-1000;const r=valuePortfolioUsd(s,e,{now:at});assert.equal(r.calculatedAt,at);assert.equal(r.coveredTotalUsd,null);assert.equal(r.assets[0].status,'stale-observation');assert.equal(currentUsdValuation(r,at),null);
 const original=value(snapshot([native()])),cached=valuePortfolioUsd(snapshot([native()]),envelope(snapshot([native()])),{now:NOW+10000});assert.equal(cached.expiresAt,original.expiresAt);assert.equal(cached.calculatedAt,NOW+10000);
});
