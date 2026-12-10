// SPDX-License-Identifier: Apache-2.0
// Public observations only. This module has no wallet-provider or signing dependency.
export const NETWORKS=Object.freeze({
  base:Object.freeze({id:8453,name:'Base',chain:'Base',explorer:'https://base.blockscout.com',factory:'0x8909dc15e40173ff4699343b6eb8132c65e18ec6',indexer:'Blockscout',coverage:'Native balance and manual token inspection; automatic discovery depends on Blockscout availability.'}),
  ethereum:Object.freeze({id:1,name:'Ethereum',chain:'Ethereum',explorer:'https://eth.blockscout.com',factory:'0x5c69bee701ef814a2b6a3edd4b1652cb9cc5aa6f',indexer:'Routescan',coverage:'Indexed ERC20 holdings and normal transactions; not every protocol position or internal operation.'}),
  sepolia:Object.freeze({id:11155111,name:'Sepolia',chain:'Sepolia',explorer:'https://eth-sepolia.blockscout.com',factory:'0xf62c03e08ada871a0beb309762e260a7a6a880e6',indexer:'Blockscout',coverage:'Testnet observations. Test tokens have no monetary value.'}),
});
export function network(key){if(!Object.hasOwn(NETWORKS,key))throw new Error('Choose a supported network.');return NETWORKS[key];}
export function publicAddress(value){if(typeof value!=='string'||!/^0x[0-9a-fA-F]{40}$/.test(value)||/^0x0{40}$/i.test(value))throw new Error('Enter a complete, nonzero 0x address. ENS names are not supported.');return value.toLowerCase();}
export function hash(value){if(typeof value!=='string'||!/^0x[0-9a-fA-F]{64}$/.test(value))throw new Error('Invalid public hash.');return value.toLowerCase();}
export function decimal(value){if(typeof value!=='string'||! /^(0|[1-9][0-9]{0,77})$/.test(value)||BigInt(value)>((1n<<256n)-1n))throw new Error('Invalid exact token quantity.');return value;}
export function quantity(value){if(typeof value!=='string'||!/^0x(?:0|[1-9a-fA-F][0-9a-fA-F]{0,63})$/.test(value))throw new Error('Invalid RPC quantity.');return BigInt(value);}
export function word(value){if(typeof value!=='string'||!/^0x[0-9a-fA-F]{64}$/.test(value))throw new Error('Unsupported contract response.');return BigInt(value);}
export function addressWord(value){if(typeof value!=='string'||!/^0x0{24}[0-9a-fA-F]{40}$/.test(value))throw new Error('Unsupported address response.');return publicAddress('0x'+value.slice(26));}
export function label(value,fallback='Unknown token',limit=64){return typeof value==='string'&&value.length<=limit?value.replace(/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/g,'').trim()||fallback:fallback;}
export function precision(value){const n=typeof value==='string'&&/^(0|[1-9][0-9]?)$/.test(value)?Number(value):value;if(!Number.isInteger(n)||n<0||n>36)throw new Error('Unsupported token decimals.');return n;}
export function units(value,decimals=18){const n=decimal(String(value)),p=precision(decimals);if(!p)return n;const padded=n.padStart(p+1,'0'),fraction=padded.slice(-p).replace(/0+$/,'');return padded.slice(0,-p)+(fraction?'.'+fraction:'');}
export function abiAddress(value){return publicAddress(value).slice(2).padStart(64,'0');}
// A proportion of stored reserves, not a redemption quote or a valuation.
// BigInt deliberately retains the full multiplication before integer division.
export function lpComposition(key,balance,lp,underlyingDecimals=[null,null]){
  const n=network(key);
  if(lp?.verified!==true||lp.protocol!=='Uniswap v2'||lp.factory!==n.factory)throw new Error('A canonical supported LP is required for composition.');
  const token0=publicAddress(lp.token0),token1=publicAddress(lp.token1);
  if(token0>=token1)throw new Error('Invalid canonical underlying pair.');
  const held=BigInt(decimal(balance)),supply=BigInt(decimal(lp.totalSupply));
  if(supply===0n||held>supply)throw new Error('Contradictory LP balance or supply.');
  const reserves=[lp.reserve0,lp.reserve1].map(value=>{
    const reserve=BigInt(decimal(value));if(reserve>=(1n<<112n))throw new Error('Invalid stored pool reserve.');return reserve;
  });
  if(!Array.isArray(underlyingDecimals)||underlyingDecimals.length!==2)throw new Error('Two underlying precision observations are required.');
  const decimals=underlyingDecimals.map(value=>value===null?null:precision(value));
  const percentNumerator=held*100n*100000000n,percentUnits=percentNumerator/supply;
  const underlying=reserves.map((reserve,index)=>{
    const product=held*reserve,amount=product/supply;
    return Object.freeze({contract:[token0,token1][index],amount:amount.toString(),decimals:decimals[index],normalizedAmount:decimals[index]===null?null:units(amount.toString(),decimals[index]),roundedDown:product%supply!==0n,belowOneBaseUnit:product>0n&&amount===0n});
  });
  return Object.freeze({balance:held.toString(),totalSupply:supply.toString(),poolSharePercent:units(percentUnits.toString(),8),poolShareRoundedDown:percentNumerator%supply!==0n,poolShareBelowDisplayPrecision:held>0n&&percentUnits===0n,underlying:Object.freeze(underlying)});
}
function blockNumber(value){if(!Number.isSafeInteger(value)||value<0)throw new Error('Invalid indexed block.');return value;}
function time(value){if(typeof value!=='string'||value.length>40||!Number.isFinite(Date.parse(value)))return null;return new Date(value).toISOString();}
export function cursor(value){if(value===null||value===undefined)return null;if(typeof value!=='string'||value.length>3000||!value.length||! /^[A-Za-z0-9_\-+=/%.:,{}"\s]+$/.test(value))throw new Error('Unsupported pagination cursor.');return value;}
export function tokenPage(payload,key){
  const n=network(key);if(!payload||!Array.isArray(payload.items)||payload.items.length>50)throw new Error('Token page exceeds supported limits.');
  let omitted=0;const rows=[];
  for(const item of payload.items){try{
    let row;
    if(key==='ethereum'){
      if(item.chainId!==String(n.id))throw new Error('Wrong token network.');
      row={contract:publicAddress(item.tokenAddress),name:label(item.tokenName),symbol:label(item.tokenSymbol,'ERC20',24),decimals:precision(item.tokenDecimals),amount:decimal(item.tokenQuantity),block:blockNumber(item.updatedAtBlock)};
    }else{
      if(item.token?.type!=='ERC-20')throw new Error('Unsupported token standard.');
      row={contract:publicAddress(item.token.address_hash??item.token.address),name:label(item.token.name),symbol:label(item.token.symbol,'ERC20',24),decimals:precision(item.token.decimals),amount:decimal(item.value),block:null};
    }
    if(rows.some(t=>t.contract===row.contract))throw new Error('Duplicate token.');rows.push(Object.freeze({...row,network:key,verified:false,lp:null}));
  }catch{omitted++;}}
  const next=key==='ethereum'?cursor(payload.link?.nextToken):payload.next_page_params?JSON.stringify(payload.next_page_params):null;
  if(next&&next.length>3000)throw new Error('Pagination cursor exceeds limits.');
  return {rows,next,omitted};
}
export function transactionPage(payload,key,owner){
  const n=network(key);owner=publicAddress(owner);if(!payload||!Array.isArray(payload.items)||payload.items.length>50)throw new Error('Transaction page exceeds supported limits.');
  let omitted=0;const rows=[];
  for(const item of payload.items){try{
    const route=key==='ethereum';if(route&&(item.chainId!==String(n.id)||item.type!=='evm_tx'))throw new Error('Wrong operation network/type.');
    const from=publicAddress(route?item.from:item.from?.hash),to=(route?item.to:item.to?.hash)?publicAddress(route?item.to:item.to.hash):null;
    if(from!==owner&&to!==owner)throw new Error('Unrelated operation.');
    const id=hash(route?item.id:item.hash),amount=decimal(item.value),block=item.blockNumber??item.block_number;
    rows.push(Object.freeze({hash:id,from,to,amount,block:block===null?null:blockNumber(block),timestamp:time(item.timestamp),method:label(item.method,'Contract call',96),status:route?(item.status===true?'Indexer: successful':item.status===false?'Indexer: failed':'Indexer: pending'):(item.status==='ok'?'Indexer: successful':item.status==='error'?'Indexer: failed':'Indexer: pending'),network:key}));
  }catch{omitted++;}}
  const next=key==='ethereum'?cursor(payload.link?.nextToken):payload.next_page_params?JSON.stringify(payload.next_page_params):null;
  if(next&&next.length>3000)throw new Error('Pagination cursor exceeds limits.');return {rows,next,omitted};
}
export function poolYield(payload,key,lp){
  const n=network(key);if(!lp?.verified||lp.factory!==n.factory||lp.protocol!=='Uniswap v2')return {apy:null,reason:'A canonical supported LP has not been verified.'};
  if(key==='sepolia')return {apy:null,reason:'No monetary yield is reported for testnet.'};
  if(payload?.status!=='success'||!Array.isArray(payload.data)||payload.data.length>50000)throw new Error('Unsupported yield response.');
  const underlying=[lp.token0,lp.token1].sort().join(',');
  const matches=payload.data.filter(p=>p?.chain===n.chain&&p.project==='uniswap-v2'&&Array.isArray(p.underlyingTokens)&&p.underlyingTokens.length===2&&p.underlyingTokens.every(t=>typeof t==='string'&&/^0x[0-9a-f]{40}$/i.test(t))&&p.underlyingTokens.map(t=>t.toLowerCase()).sort().join(',')===underlying);
  if(matches.length!==1)return {apy:null,reason:'No unique provider pool matches this verified chain, factory and token pair.'};
  const p=matches[0];if(typeof p.apy!=='number'||!Number.isFinite(p.apy)||p.apy<0||p.apy>100000||typeof p.pool!=='string'||! /^[a-f0-9-]{36}$/.test(p.pool))return {apy:null,reason:'The provider has no usable APY for this pool.'};
  return {apy:p.apy,pool:p.pool,reason:'Provider estimate for the pool, matched by network, Uniswap v2 and both underlying contracts. Not your realized return.',source:'DefiLlama'};
}
