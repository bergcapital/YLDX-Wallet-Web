// SPDX-License-Identifier: Apache-2.0
// Approximate public market values, never a quote, balance ledger or full portfolio.
// This pure module performs no clock, storage, network, account or signing reads.
import {NETWORKS,decimal} from './watch-domain.mjs';

const DATE_LIMIT=8640000000000000;
const MAX_ASSETS=64,MAX_PRICES=60,OBSERVATION_TTL=60000,PRICE_TTL=900000,ENVELOPE_TTL=30000,FUTURE_SKEW=30000;
const address=/^0x[0-9a-f]{40}$/;
const feedId=/^(?:coingecko:ethereum|(?:ethereum|base):0x[0-9a-f]{40})$/;
const fail=reason=>{throw new Error(reason);};
function record(value,reason){
  if(!value||typeof value!=='object'||Array.isArray(value)||![Object.prototype,null].includes(Object.getPrototypeOf(value)))fail(reason);
  if(Object.values(Object.getOwnPropertyDescriptors(value)).some(item=>!Object.hasOwn(item,'value')))fail(reason);
  return value;
}
function array(value,limit,reason){
  if(!Array.isArray(value)||value.length>limit)fail(reason);
  for(let i=0;i<value.length;i++)if(!Object.hasOwn(value,i)||!Object.hasOwn(Object.getOwnPropertyDescriptor(value,String(i)),'value'))fail(reason);
  return value;
}
const time=value=>Number.isSafeInteger(value)&&value>=0&&value<=DATE_LIMIT;
const decimals=value=>Number.isInteger(value)&&value>=0&&value<=36;
const contract=value=>typeof value==='string'&&address.test(value)&&!/^0x0{40}$/.test(value);
const frozen=value=>Object.freeze(value);
function snapshotRows(snapshot){
  record(snapshot,'PORTFOLIO_REQUIRED');
  if(!['ethereum','base'].includes(snapshot.network))fail('SUPPORTED_MAINNET_REQUIRED');
  if(!time(snapshot.fetchedAt??snapshot.observedAt)||!time(snapshot.expiresAt)||snapshot.expiresAt<(snapshot.fetchedAt??snapshot.observedAt)||snapshot.expiresAt-(snapshot.fetchedAt??snapshot.observedAt)>OBSERVATION_TTL)fail('OBSERVATION_TIME_REQUIRED');
  const seen=new Set();
  return array(snapshot.assets,MAX_ASSETS,'PORTFOLIO_ASSET_LIMIT').map(row=>{
    record(row,'ASSET_REQUIRED');
    if(row.network!==snapshot.network||!['token','lp'].includes(row.kind))fail('ASSET_NETWORK_OR_KIND_MISMATCH');
    const native=row.contract===null;
    if((!native&&!contract(row.contract))||row.id!==row.network+':'+(native?'native':row.contract)||seen.has(row.id))fail('ASSET_IDENTITY_MISMATCH');
    seen.add(row.id);decimal(row.units);
    if(!decimals(row.decimals)||(native&&(row.decimals!==18||row.kind!=='token'||row.classification!=='verified-token'||row.source!=='rpc')))fail('ASSET_PRECISION_REQUIRED');
    if(row.held!==undefined&&row.held!==(BigInt(row.units)>0n))fail('ASSET_HOLDING_MISMATCH');
    if(row.fetchedAt!==undefined&&!time(row.fetchedAt))fail('OBSERVATION_TIME_REQUIRED');
    if(row.kind==='token'&&!['indexed','verified-token'].includes(row.classification))fail('ASSET_CLASSIFICATION_MISMATCH');
    if(row.kind==='token')return {row,legs:[{assetId:native?'coingecko:ethereum':row.network+':'+row.contract,amount:row.units,decimals:row.decimals,roundedDown:false}],quantityRoundedDown:false};
    record(row.lp,'VERIFIED_LP_REQUIRED');
    if(native||row.classification!=='verified-lp'||row.source!=='rpc'||row.lp.protocol!=='Uniswap v2'||row.lp.factory!==NETWORKS[row.network].factory||!contract(row.lp.token0)||!contract(row.lp.token1)||row.lp.token0>=row.lp.token1)fail('VERIFIED_LP_REQUIRED');
    const composition=record(row.lp.composition,'LP_COMPOSITION_REQUIRED');
    if(composition.balance!==row.units||BigInt(decimal(composition.totalSupply))===0n||BigInt(row.units)>BigInt(composition.totalSupply))fail('LP_COMPOSITION_MISMATCH');
    const legs=array(composition.underlying,2,'LP_COMPOSITION_REQUIRED');
    if(legs.length!==2)fail('LP_COMPOSITION_REQUIRED');
    return {row,legs:legs.map((leg,index)=>{
      record(leg,'LP_COMPOSITION_REQUIRED');decimal(leg.amount);
      if(leg.contract!==[row.lp.token0,row.lp.token1][index]||(leg.decimals!==null&&!decimals(leg.decimals))||typeof leg.roundedDown!=='boolean'||typeof leg.belowOneBaseUnit!=='boolean'||(leg.belowOneBaseUnit&&(leg.amount!=='0'||!leg.roundedDown)))fail('LP_COMPOSITION_MISMATCH');
      return {assetId:row.network+':'+leg.contract,amount:leg.amount,decimals:leg.decimals,roundedDown:leg.roundedDown,belowOneBaseUnit:leg.belowOneBaseUnit};
    }),quantityRoundedDown:legs.some(leg=>leg.roundedDown)};
  });
}
function references(rows){
  const all=[...new Set(rows.filter(({row})=>row.units!=='0').flatMap(({legs})=>legs.filter(leg=>leg.decimals!==null).map(leg=>leg.assetId)))];
  return frozen({assetIds:frozen(all.slice(0,MAX_PRICES)),omittedAssetIds:frozen(all.slice(MAX_PRICES)),complete:all.length<=MAX_PRICES});
}
/** Only canonical public contract IDs are sent to the same-origin price proxy. */
export function collectPortfolioPriceAssets(snapshot){return references(snapshotRows(snapshot));}
export const assetReferences=collectPortfolioPriceAssets;
function exact(value){
  if(typeof value!=='string'||value.length>32||!/^(?:0|[1-9][0-9]*)(?:\.[0-9]{1,18})?$/.test(value)||value.includes('.')&&value.endsWith('0'))fail('INVALID_PRICE_VALUE');
  const [whole,fraction='']=value.split('.'),integer=BigInt(whole+fraction);
  if(integer<=0n||integer>1000000000000n*10n**BigInt(fraction.length))fail('INVALID_PRICE_VALUE');
  return {integer,scale:fraction.length};
}
function priceMap(envelope,requested,now){
  if(envelope===null||envelope===undefined)return null;
  record(envelope,'PRICE_ENVELOPE_REQUIRED');
  const keys=['schema','source','currency','observedAt','expiresAt','prices','missing'];
  if(Object.keys(envelope).length!==keys.length||keys.some(key=>!Object.hasOwn(envelope,key))||envelope.schema!=='yldx.asset-prices.v1'||envelope.source!=='DefiLlama'||envelope.currency!=='USD')fail('INVALID_PRICE_ENVELOPE');
  if(!time(envelope.observedAt)||!time(envelope.expiresAt)||envelope.expiresAt<=envelope.observedAt||envelope.expiresAt-envelope.observedAt>ENVELOPE_TTL||envelope.observedAt>now+FUTURE_SKEW)fail('INVALID_PRICE_TIME');
  const allowed=new Set(requested),seen=new Set(),map=new Map();
  for(const price of array(envelope.prices,MAX_PRICES,'PRICE_LIMIT')){
    record(price,'INVALID_PRICE');
    const keys=['assetId','priceUsd','timestamp','confidence','decimals'];
    if(Object.keys(price).length!==keys.length||keys.some(key=>!Object.hasOwn(price,key))||typeof price.assetId!=='string'||!feedId.test(price.assetId)||!allowed.has(price.assetId)||seen.has(price.assetId))fail('PRICE_IDENTITY_MISMATCH');
    if(typeof price.confidence!=='number'||!Number.isFinite(price.confidence)||price.confidence<0.9||price.confidence>1||!time(price.timestamp)||price.timestamp>envelope.observedAt+FUTURE_SKEW||envelope.observedAt-price.timestamp>PRICE_TTL||envelope.expiresAt>price.timestamp+PRICE_TTL)fail('INVALID_PRICE_TIME_OR_CONFIDENCE');
    if(price.assetId==='coingecko:ethereum'?price.decimals!==null&&price.decimals!==18:!decimals(price.decimals))fail('INVALID_PRICE_PRECISION');
    map.set(price.assetId,{...price,...exact(price.priceUsd)});seen.add(price.assetId);
  }
  for(const id of array(envelope.missing,MAX_PRICES,'PRICE_LIMIT')){
    if(typeof id!=='string'||!feedId.test(id)||!allowed.has(id)||seen.has(id))fail('PRICE_IDENTITY_MISMATCH');seen.add(id);
  }
  if(seen.size!==allowed.size)fail('PRICE_COVERAGE_MISMATCH');
  return map;
}
function decimalValue(integer,scale){
  const digits=integer.toString().padStart(scale+1,'0'),fraction=digits.slice(-scale).replace(/0+$/,'');
  return digits.slice(0,-scale)+(fraction?'.'+fraction:'');
}
// Token decimals can be 36 and prices can have 18 fractional digits. Keep a
// common exact scale instead of rounding individual rows to displayed cents.
const USD_SCALE=54;
function valueLeg(leg,price){return BigInt(leg.amount)*price.integer*10n**BigInt(USD_SCALE-leg.decimals-price.scale);}
function provenance(row,fetchedAt){
  const block=(typeof row.block==='string'&&/^0x[0-9a-f]+$/.test(row.block))||(Number.isSafeInteger(row.block)&&row.block>=0)?row.block:null;
  return frozen({source:['rpc','indexer'].includes(row.source)?row.source:'unknown',block,blockHash:typeof row.blockHash==='string'&&/^0x[0-9a-f]{64}$/.test(row.blockHash)?row.blockHash:null,fetchedAt});
}
/**
 * Exact arithmetic over an explicitly partial public observation. A missing
 * price/precision or stale quantity is unknown, never an assumed dollar peg.
 * LP values use both canonical reserve legs; the LP's direct price is ignored.
 */
export function valuePortfolioUsd(snapshot,envelope,{now}={}){
  if(!time(now)||!Number.isSafeInteger(now+PRICE_TTL))fail('VALUATION_CLOCK_REQUIRED');
  const rows=snapshotRows(snapshot),requested=references(rows),prices=priceMap(envelope,requested.assetIds,now);
  const envelopeFresh=!!prices&&now<=envelope.expiresAt;
  let total=0n,valuedAssetCount=0,unpricedAssetCount=0,zeroAssetCount=0,unknownPositiveAssetCount=0,staleAssetCount=0,validUntil=null;
  const assets=rows.map(({row,legs,quantityRoundedDown})=>{
    const fetchedAt=row.fetchedAt??snapshot.fetchedAt??snapshot.observedAt;
    const expiresAt=row.fetchedAt===undefined?snapshot.expiresAt:Math.min(DATE_LIMIT,fetchedAt+OBSERVATION_TTL);
    const fresh=fetchedAt<=now&&now<=expiresAt;
    let status='priced',integer=null,sources=[];
    if(!fresh){status='stale-observation';staleAssetCount++;}
    else if(row.units==='0'){status='zero';integer=0n;zeroAssetCount++;}
    else if(legs.some(leg=>leg.decimals===null))status='unknown-precision';
    else if(row.kind==='lp'&&legs.some(leg=>leg.belowOneBaseUnit))status='quantity-below-precision';
    else if(!envelopeFresh)status=prices?'stale-prices':'prices-unavailable';
    else if(legs.some(leg=>!prices.has(leg.assetId)))status='unpriced';
    else if(legs.some(leg=>{const price=prices.get(leg.assetId);return (price.decimals===null?18:price.decimals)!==leg.decimals;}))status='price-precision-mismatch';
    else if(legs.some(leg=>{const price=prices.get(leg.assetId);return now-price.timestamp>PRICE_TTL||price.timestamp>now+FUTURE_SKEW;}))status='stale-prices';
    else{
      integer=legs.reduce((sum,leg)=>sum+valueLeg(leg,prices.get(leg.assetId)),0n);
      if(integer===0n&&quantityRoundedDown){integer=null;status='quantity-below-precision';}
      else sources=legs.map(leg=>{const price=prices.get(leg.assetId);return frozen({assetId:leg.assetId,source:'DefiLlama',timestamp:price.timestamp,confidence:price.confidence});});
    }
    if(integer!==null){total+=integer;valuedAssetCount++;validUntil=Math.min(validUntil??expiresAt,expiresAt,...(status==='zero'?[]:[envelope.expiresAt,Math.min(DATE_LIMIT,now+ENVELOPE_TTL)]));}
    else{unpricedAssetCount++;if(row.units!=='0')unknownPositiveAssetCount++;}
    return frozen({assetId:row.id,status,valueUsd:integer===null?null:decimalValue(integer,USD_SCALE),method:row.kind==='lp'?'verified-underlying-sum':'token-quantity-times-price',priceSources:frozen(sources),quantityRoundedDown,observation:provenance(row,fetchedAt),expiresAt});
  });
  // Discovery is always partial in the current repository. Even an entirely
  // priced supported subset is not the wallet's full net worth.
  return frozen({currency:'USD',approximate:true,calculatedAt:now,fullTotalUsd:null,coveredTotalUsd:valuedAssetCount===0||(total===0n&&unknownPositiveAssetCount>0)?null:decimalValue(total,USD_SCALE),assets:frozen(assets),coverage:frozen({valuedAssetCount,unpricedAssetCount,zeroAssetCount,unknownPositiveAssetCount,staleAssetCount,completeWithinObservedAssets:assets.length>0&&unpricedAssetCount===0,portfolioDiscoveryPartial:true,priceRequestComplete:requested.complete,omittedAssetIds:requested.omittedAssetIds,observationStale:now>snapshot.expiresAt}),observedAt:prices?envelope.observedAt:null,expiresAt:validUntil});
}

/** USD display with integer cent rounding; no asset amount enters Number/Intl. */
export function formatUsdAmount(value,locale='en'){
 if(typeof value!=='string'||value.length>160||!/^(?:0|[1-9][0-9]*)(?:\.[0-9]{1,54})?$/.test(value))throw new Error('USD_DISPLAY_VALUE_REQUIRED');
 const [whole,fraction='']=value.split('.'),positive=BigInt(whole)>0n||/[1-9]/.test(fraction);
 const tiny=whole==='0'&&BigInt((fraction+'00').slice(0,2))===0n&&positive;
 const cents=BigInt(whole)*100n+BigInt((fraction+'00').slice(0,2))+((fraction[2]??'0')>='5'?1n:0n);
 const euro=locale==='it'||locale==='es'||locale==='ru',separator=locale==='ru'?'\u00a0':euro?'.':',',decimalSeparator=euro?',':'.';
 const grouped=(cents/100n).toString().replace(/\B(?=(\d{3})+(?!\d))/g,separator),number=grouped+decimalSeparator+(cents%100n).toString().padStart(2,'0');
 if(tiny)return euro?'<0,01\u00a0$':'<$0.01';
 return euro?number+'\u00a0$':'$'+number;
}

/** Cached display eligibility, including a conservative browser clock rollback fence. */
export function currentUsdValuation(value,now){
 if(!time(now)||value?.fullTotalUsd!==null||!time(value.calculatedAt)||now<value.calculatedAt||!time(value.expiresAt)||now>value.expiresAt||!Array.isArray(value.assets))return null;
 // A server clock may lead the browser within the agreed protocol skew. The
 // local calculation time, not the remote observation, detects client rollback.
 if(value.observedAt!==null&&(!time(value.observedAt)||value.observedAt>now+FUTURE_SKEW))return null;
 if(value.assets.some(row=>row.valueUsd!==null&&(!time(row.observation?.fetchedAt)||now<row.observation.fetchedAt)))return null;
 return value;
}
