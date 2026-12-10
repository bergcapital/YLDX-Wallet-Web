// SPDX-License-Identifier: Apache-2.0
import test from 'node:test';
import assert from 'node:assert/strict';
import {NETWORKS,network,publicAddress,decimal,precision,quantity,units,tokenPage,transactionPage,poolYield} from '../web/watch-domain.mjs';
const A='0x1111111111111111111111111111111111111111',B='0x2222222222222222222222222222222222222222',T='0x3333333333333333333333333333333333333333',H='0x'+'ab'.repeat(32);
test('watch address validation excludes secrets, ENS, zero and unsupported networks',()=>{
  assert.equal(publicAddress('0xaAaAaAaaAaAaAaaAaAAAAAAAAaaaAaAaAaaAaaAa'),'0xaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa');
  for(const value of ['alice.eth','abandon '.repeat(12),null,'0x'+'0'.repeat(40),A+'0',' '+A])assert.throws(()=>publicAddress(value));
  assert.throws(()=>network('arbitrum'));assert.throws(()=>network('__proto__'));assert.equal(network('base').id,8453);
});
test('observed quantities remain exact integers with bounded token precision',()=>{
  assert.equal(units('900719925474099312345678901234567890',18),'900719925474099312.34567890123456789');assert.equal(units('1',36),'0.'+'0'.repeat(35)+'1');
  for(const value of ['01','-1','1.0',(1n<<256n).toString()])assert.throws(()=>decimal(value));
  for(const value of [37,-1,1.5,'18x'])assert.throws(()=>precision(value));assert.throws(()=>quantity('0x00'));assert.throws(()=>quantity('0x'+'f'.repeat(65)));
});
test('a token LP name or symbol cannot establish verified LP identity',()=>{
  const p=tokenPage({items:[{chainId:'1',tokenAddress:T,tokenName:'Verified LP',tokenSymbol:'UNI-V2',tokenDecimals:18,tokenQuantity:'42',updatedAtBlock:12}],link:{}},'ethereum');assert.equal(p.rows.length,1);assert.equal(p.rows[0].lp,null);assert.equal(p.rows[0].verified,false);
});
test('wrong-chain tokens, NFT types, invalid quantities and oversized pages fail safely',()=>{
  const p=tokenPage({items:[{chainId:'8453',tokenAddress:T,tokenDecimals:18,tokenQuantity:'1',updatedAtBlock:1}]},'ethereum');assert.equal(p.rows.length,0);assert.equal(p.omitted,1);
  assert.equal(tokenPage({items:[{token:{type:'ERC-721',address_hash:T,decimals:'18'},value:'1'}]},'sepolia').omitted,1);assert.throws(()=>tokenPage({items:Array(51).fill({})},'base'));
  const valid=tokenPage({items:[{token:{type:'ERC-20',address_hash:T,decimals:'6',name:'<img onerror=alert(1)>',symbol:'USDC'},value:'1000001'}]},'base');assert.equal(valid.rows[0].amount,'1000001');assert.equal(valid.rows[0].name,'<img onerror=alert(1)>');
});
test('indexed operations must match both selected network and searched address',()=>{
  const row={type:'evm_tx',chainId:'1',id:H,from:A,to:B,value:'0',blockNumber:12,timestamp:'2026-10-18T12:00:00Z',status:true,method:'approve(address,uint256)'};assert.equal(transactionPage({items:[row]},'ethereum',A).rows.length,1);assert.equal(transactionPage({items:[{...row,chainId:'8453'},row]},'ethereum',T).rows.length,0);assert.equal(transactionPage({items:[{...row,id:'fake'}]},'ethereum',A).omitted,1);
});
test('pool APY requires one exact chain, canonical factory, protocol and underlying match',()=>{
  const lp={verified:true,protocol:'Uniswap v2',factory:NETWORKS.ethereum.factory,token0:A,token1:B};const p={chain:'Ethereum',project:'uniswap-v2',underlyingTokens:[B,A],apy:2.5,pool:'702fff16-4bfa-4c1f-8c02-e0ea0f5ecde6'};
  assert.equal(poolYield({status:'success',data:[p]},'ethereum',lp).apy,2.5);
  for(const data of [[],[p,p],[{...p,chain:'Base'}],[{...p,project:'fake-v2'}],[{...p,underlyingTokens:[A,T]}],[{...p,apy:Infinity}],[{...p,apy:-1}]])assert.equal(poolYield({status:'success',data},'ethereum',lp).apy,null);
  assert.equal(poolYield({status:'success',data:[p]},'ethereum',{...lp,factory:T}).apy,null);assert.equal(poolYield({status:'success',data:[p]},'ethereum',{...lp,verified:false}).apy,null);assert.equal(poolYield({status:'success',data:[p]},'sepolia',{...lp,factory:NETWORKS.sepolia.factory}).apy,null);
});
