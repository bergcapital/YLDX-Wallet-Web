// SPDX-License-Identifier: Apache-2.0
// Public mainnet observations and approximate prices. No signing or custody.
import {WatchRepository} from './watch-repository.mjs';
import {AssetPriceRepository} from './app-valuation-repository.mjs';
import {collectPortfolioPriceAssets,valuePortfolioUsd} from './app-valuation-domain.mjs';
import {NETWORKS,publicAddress,decimal,precision,units,label,lpComposition} from './watch-domain.mjs';

const CHECK_LIMIT=3;
const key=value=>{if(!['ethereum','base'].includes(value))throw new Error('SUPPORTED_MAINNET_REQUIRED');return value;};
const aborted=signal=>{if(signal?.aborted)throw new DOMException('Observation cancelled.','AbortError');};
const clock=now=>{const value=now();if(!Number.isSafeInteger(value)||value<0)throw new Error('OBSERVATION_CLOCK_UNAVAILABLE');return value;};
const token=(row,network)=>{
  if(row?.network!==network)throw new Error('TOKEN_NETWORK_MISMATCH');
  const contract=publicAddress(row.contract),amount=decimal(row.amount),decimals=precision(row.decimals);
  return {id:network+':'+contract,kind:'token',classification:'indexed',source:'indexer',block:Number.isSafeInteger(row.block)&&row.block>=0?row.block:null,blockHash:null,symbol:label(row.symbol,'ERC20',24),name:label(row.name),amount:units(amount,decimals),units:amount,decimals,network,contract,held:BigInt(amount)>0n,usdValue:null};
};
function verified(row,network,contract,source){
  if(row?.verified!==true||row.network!==network||publicAddress(row.contract)!==contract)throw new Error('CONTRACT_OBSERVATION_MISMATCH');
  const result=token({...row,network},network);
  result.name=source?.name??result.name;result.symbol=source?.symbol??result.symbol;result.classification='verified-token';result.source='rpc';
  result.block=typeof row.block==='string'&&/^0x[0-9a-f]+$/.test(row.block)?row.block:null;result.blockHash=typeof row.blockHash==='string'&&/^0x[0-9a-f]{64}$/.test(row.blockHash)?row.blockHash:null;
  if(row.lp?.verified===true){
    if(row.lp.protocol!=='Uniswap v2'||row.lp.factory!==NETWORKS[network].factory)throw new Error('LP_FACTORY_MISMATCH');
    const decimals=row.lp.composition?.underlying?.map(item=>item.decimals)??[null,null];
    const composition=lpComposition(network,row.amount,row.lp,decimals);
    result.kind='lp';result.classification='verified-lp';result.lp=Object.freeze({protocol:'Uniswap v2',factory:row.lp.factory,token0:publicAddress(row.lp.token0),token1:publicAddress(row.lp.token1),composition});
  }
  return Object.freeze(result);
}

/**
 * One explicit read obtains ETH and one indexed ERC20 page, then checks at most
 * three held contracts against the existing canonical factory verifier. Symbol
 * matching only orders checks; a token name never establishes an LP identity.
 * Coverage stays partial when contracts/pages/protocols remain unexamined.
 */
export function createAppPortfolio({fetchImpl=globalThis.fetch,now=()=>Date.now(),repository,priceRepository}={}){
  const repo=repository??new WatchRepository({fetchImpl}),prices=priceRepository===null?null:priceRepository??new AssetPriceRepository({fetchImpl});
  if(typeof now!=='function'||!['balance','page','inspect'].every(name=>typeof repo?.[name]==='function')||(prices!==null&&typeof prices.current!=='function'))throw new Error('PORTFOLIO_CONFIGURATION_REQUIRED');
  async function value(observation,{signal}={}){
    aborted(signal);
    try{
      const references=collectPortfolioPriceAssets(observation);
      const envelope=references.assetIds.length&&prices?await prices.current(references.assetIds,{signal}):null;
      aborted(signal);return valuePortfolioUsd(observation,envelope,{now:clock(now)});
    }catch{
      aborted(signal);try{return valuePortfolioUsd(observation,null,{now:clock(now)});}catch{return null;}
    }
  }
  async function read({network,address}={}, {signal}={}){
    network=key(network);address=publicAddress(address);aborted(signal);const startedAt=clock(now);
    const [native,page]=await Promise.allSettled([repo.balance(network,address,signal),repo.page(network,address,'tokens',null,signal)]);
    aborted(signal);const failures=[],assets=[];let omitted=0,next=null,indexed=[];
    if(native.status==='fulfilled'){
      try{const amount=decimal(native.value.amount);assets.push(Object.freeze({id:network+':native',kind:'token',classification:'verified-token',source:'rpc',block:typeof native.value.tag==='string'?native.value.tag:null,blockHash:typeof native.value.hash==='string'?native.value.hash:null,symbol:'ETH',name:'Ether',amount:units(amount,18),units:amount,decimals:18,network,contract:null,held:BigInt(amount)>0n,usdValue:null}));}
      catch{failures.push('native-balance');}
    }else failures.push('native-balance');
    if(page.status==='fulfilled'){
      try{
        if(!Array.isArray(page.value?.rows)||page.value.rows.length>50||!Number.isInteger(page.value.omitted)||page.value.omitted<0)throw new Error('INVALID_TOKEN_PAGE');
        const seen=new Set();indexed=page.value.rows.map(row=>{const value=token(row,network);if(seen.has(value.id))throw new Error('DUPLICATE_TOKEN');seen.add(value.id);return value;});
        omitted=page.value.omitted;next=page.value.next;
      }catch{indexed=[];failures.push('token-discovery');}
    }else failures.push('token-discovery');
    if(failures.includes('native-balance')&&failures.includes('token-discovery'))throw new Error('PORTFOLIO_UNAVAILABLE');
    // At most two contract reads in flight. Preserve row ordering independently
    // of provider completion and never turn a failed check into verified data.
    const candidates=indexed.filter(row=>BigInt(row.units)>0n).sort((a,b)=>Number(/UNI.?V2|UNISWAP/i.test(b.symbol+' '+b.name))-Number(/UNI.?V2|UNISWAP/i.test(a.symbol+' '+a.name))).slice(0,CHECK_LIMIT);
    const checks=new Map();let cursor=0;
    await Promise.all(Array.from({length:Math.min(2,candidates.length)},async()=>{
      while(cursor<candidates.length){const source=candidates[cursor++];aborted(signal);
        try{const row=await repo.inspect(network,address,source.contract,signal);aborted(signal);checks.set(source.id,verified(row,network,source.contract,source));}
        catch(error){aborted(signal);failures.push('contract-check');}
      }
    }));
    aborted(signal);for(const row of indexed)assets.push(checks.get(row.id)??Object.freeze(row));
    const observedAt=clock(now);if(observedAt<startedAt||!Number.isSafeInteger(observedAt+60000))throw new Error('OBSERVATION_CLOCK_UNAVAILABLE');
    const uncheckedContracts=indexed.filter(row=>BigInt(row.units)>0n&&!checks.has(row.id)).length;
    // This is fetch/cache time, not an indexer's block timestamp. The supported
    // subset never establishes complete DeFi discovery or a USD valuation.
    const observation=Object.freeze({network,address,observedAt,fetchedAt:observedAt,expiresAt:observedAt+60000,assets:Object.freeze(assets),totalUsd:null,partial:true,completeWithinSupportedScope:failures.length===0&&omitted===0&&next===null&&uncheckedContracts===0,
      coverage:Object.freeze({protocol:'Uniswap v2',automaticContractCheckLimit:CHECK_LIMIT,checkedContracts:checks.size,uncheckedContracts,omittedTokens:omitted,moreTokenPages:next!==null,otherProtocolsCovered:false}),failures:Object.freeze([...new Set(failures)])});
    const valuation=await value(observation,{signal});aborted(signal);return Object.freeze({...observation,valuation});
  }
  async function inspect({network,address,contract}={}, {signal}={}){
    network=key(network);address=publicAddress(address);contract=publicAddress(contract);aborted(signal);const startedAt=clock(now);
    const row=verified(await repo.inspect(network,address,contract,signal),network,contract);aborted(signal);
    const observedAt=clock(now);if(observedAt<startedAt||!Number.isSafeInteger(observedAt+60000))throw new Error('OBSERVATION_CLOCK_UNAVAILABLE');return Object.freeze({network,address,observedAt,fetchedAt:observedAt,expiresAt:observedAt+60000,asset:row});
  }
  return Object.freeze({read,inspect,value});
}
