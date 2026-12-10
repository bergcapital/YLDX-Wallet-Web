// SPDX-License-Identifier: Apache-2.0
// Offline public protocol vectors and synthetic identifiers only. NEVER FUND.
// No private keys, provider requests, signatures or assertions of chain ownership.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  TON_TESTNET_NETWORK,TON_NANOTON,TON_MAX_NANOTON,TON_REVIEW_SECONDS,TON_MAX_BOC_BYTES,
  parseTonAddress,parseTonAccount,parseNanoTon,formatNanoTon,
  prepareTonTransfer,validateTonReview,validateTonBoc,
} from '../web/ton-domain.mjs';

const RAW='0:ca6e321c7cce9ecedf0a8ca2492ec8592494aa5fb5ce0387dff96ef6af982a3e';
// Published TEP-2 vectors, not our wallets and never used for sending.
const VECTORS=[
  ['EQDKbjIcfM6ezt8KjKJJLshZJJSqX7XOA4ff-W72r5gqPrHF',true,false],
  ['UQDKbjIcfM6ezt8KjKJJLshZJJSqX7XOA4ff-W72r5gqPuwA',false,false],
  ['kQDKbjIcfM6ezt8KjKJJLshZJJSqX7XOA4ff-W72r5gqPgpP',true,true],
  ['0QDKbjIcfM6ezt8KjKJJLshZJJSqX7XOA4ff-W72r5gqPleK',false,true],
];
const OWNER='0:'+'1'.repeat(64),OTHER='0:'+'2'.repeat(64);
const ACCOUNT={chain:'-3',address:OWNER},NOW=1800000000;

// Independent fixture checksum: polynomial division of a complete bit string.
function fixtureAddress(raw=OTHER,tag=0xd1,workchain=0){
  const data=Buffer.concat([Buffer.from([tag,workchain]),Buffer.from(raw.split(':')[1],'hex')]);
  let dividend=BigInt('0x'+data.toString('hex'))<<16n;
  for(let bit=BigInt(data.length*8+15);bit>=16n;bit--)if(dividend&(1n<<bit))dividend^=0x11021n<<(bit-16n);
  return Buffer.concat([data,Buffer.from([Number((dividend>>8n)&255n),Number(dividend&255n)])]).toString('base64url');
}
const RECIPIENT=fixtureAddress();
const prepare=overrides=>prepareTonTransfer({account:ACCOUNT,recipient:RECIPIENT,amount:'1.23456789',nowSeconds:NOW,...overrides});
const validate=(review,context={})=>validateTonReview(review,{account:ACCOUNT,nowSeconds:NOW,...context});

test('published TEP-2 vectors verify all flags, CRC and standard/base64url equivalence',()=>{
  for(const [text,bounceable,testOnly] of VECTORS){
    const parsed=parseTonAddress(text);
    assert.deepEqual(parsed,{raw:RAW,friendly:text,workchain:0,hash:RAW.slice(2),bounceable,testOnly});
    assert.equal(Object.isFrozen(parsed),true);
    assert.deepEqual(parseTonAddress(text.replace(/-/g,'+').replace(/_/g,'/')),parsed);
  }
  assert.equal(fixtureAddress(RAW.slice(0),0xd1),VECTORS[3][0]);
});

test('recipient parsing rejects raw input, zero, unsupported workchains/tags, corruption and alternate text',()=>{
  const valid=VECTORS[3][0];
  for(const value of [undefined,null,12,'',RAW,' '+valid,valid+'\n',valid+'=',valid.toLowerCase(),valid.slice(0,-1)+'A',fixtureAddress('0:'+'0'.repeat(64)),fixtureAddress(OTHER,0xd1,255),fixtureAddress(OTHER,0xd1,1),fixtureAddress(OTHER,0xd0)]){
    assert.throws(()=>parseTonAddress(value),String(value));
  }
  const both=fixtureAddress('0:'+'f'.repeat(64));
  assert.ok(both.includes('_'));
  assert.throws(()=>parseTonAddress(both.replace('_','/')),/canonical/);
  assert.throws(()=>parseTonAddress(valid,{allowRaw:true,payload:'x'}),/field/);
  assert.throws(()=>parseTonAddress(valid,{allowRaw:1}),/policy/);
});

test('SDK account raw address is explicit, normalized and bound to exact testnet string',()=>{
  assert.equal(TON_TESTNET_NETWORK,'-3');
  const parsed=parseTonAddress(RAW.toUpperCase(),{allowRaw:true});
  assert.equal(parsed.raw,RAW);assert.equal(parsed.testOnly,null);assert.equal(parsed.bounceable,null);assert.equal(parsed.friendly,null);
  assert.deepEqual(parseTonAccount({chain:'-3',address:RAW.toUpperCase(),publicKey:'ignored',walletStateInit:'ignored'}),{chain:'-3',address:RAW,friendly:VECTORS[3][0]});
  assert.equal(parseTonAccount({chain:'-3',address:VECTORS[2][0]}).friendly,VECTORS[3][0]);
  for(const chain of [-3,'-239','-03','testnet',null,undefined])assert.throws(()=>parseTonAccount({chain,address:OWNER}),/testnet/);
  for(const address of ['-1:'+'1'.repeat(64),'00:'+'1'.repeat(64),'0:'+'0'.repeat(64),VECTORS[0][0],VECTORS[1][0]])assert.throws(()=>parseTonAccount({chain:'-3',address}));
  let touched=0;const bad={address:OWNER,get chain(){touched++;return '-3';}};
  assert.throws(()=>parseTonAccount(bad));assert.equal(touched,0);
});

test('TON amounts use exact nanoTON arithmetic at one nanoTON and uint64 boundaries',()=>{
  assert.equal(TON_NANOTON,1000000000n);
  for(const [text,units,display] of [
    ['0.000000001',1n,'0.000000001'],['1',1000000000n,'1'],['1.230000000',1230000000n,'1.23'],
    ['9007199.254740993',9007199254740993n,'9007199.254740993'],['18446744073.709551615',TON_MAX_NANOTON,'18446744073.709551615'],
  ]){assert.equal(parseNanoTon(text),units);assert.equal(formatNanoTon(units),display);assert.equal(parseNanoTon(display),units);}
  assert.equal(formatNanoTon(0n),'0');
  for(const value of [0,1,1n,null,undefined,'','0','0.000000000','01','+1','-1','1e3','1,2','.1','1.',' 1','1\n','1.0000000000','18446744073.709551616','9'.repeat(31)])assert.throws(()=>parseNanoTon(value),String(value));
  for(const value of [0,1,Number.MAX_SAFE_INTEGER,-1n,TON_MAX_NANOTON+1n])assert.throws(()=>formatNanoTon(value));
});

test('prepared intent is deeply immutable, one exact native message and no signing action',()=>{
  const review=prepare();
  assert.deepEqual(review.request,{network:'-3',from:OWNER,validUntil:NOW+60,messages:[{address:RECIPIENT,amount:'1234567890'}]});
  assert.deepEqual(Object.keys(review),['schema','createdAt','request','intent']);
  assert.equal(review.createdAt,NOW);assert.equal(review.schema,'yldx.ton-native-review.v1');
  for(const value of [review,review.request,review.request.messages,review.request.messages[0]])assert.equal(Object.isFrozen(value),true);
  assert.throws(()=>{review.request.messages[0].amount='2';},TypeError);
  assert.throws(()=>{review.request.messages.push({address:RECIPIENT,amount:'1'});},TypeError);
  assert.equal(prepare().intent,review.intent);
  assert.deepEqual(validate(review),review.request);assert.notEqual(validate(review),review.request);
  assert.equal(validate(review,{expectedIntent:review.intent}).messages[0].amount,'1234567890');
  assert.equal(prepare({validForSeconds:1}).request.validUntil,NOW+1);
  assert.equal(prepare({recipient:VECTORS[3][0].replace('-','+')}).request.messages[0].address,VECTORS[3][0]);
});

test('native transfer profile rejects self/raw/mainnet/bounceable recipients and extra execution fields',()=>{
  for(const recipient of [OWNER,fixtureAddress(OWNER),fixtureAddress(OWNER,0x91),fixtureAddress(OTHER,0x91),fixtureAddress(OTHER,0x51),fixtureAddress(OTHER,0x11)])assert.throws(()=>prepare({recipient}));
  for(const key of ['payload','stateInit','sendMode','extraCurrency','messages','network','from','items'])assert.throws(()=>prepare({[key]:'unsupported'}),/field/);
  for(const validForSeconds of [0,-1,61,1.5,'60',Infinity,NaN,null,undefined])assert.throws(()=>prepare({validForSeconds}));
  for(const nowSeconds of [-1,1.5,'1800000000',NaN,Infinity,Number.MAX_SAFE_INTEGER])assert.throws(()=>prepare({nowSeconds}));
});

test('review revalidation rejects expiry, rollback, changed account/network and mutable intent',()=>{
  const review=prepare();
  assert.deepEqual(validate(review,{nowSeconds:NOW+59}),review.request);
  for(const nowSeconds of [NOW-1,NOW+60,NOW+61])assert.throws(()=>validate(review,{nowSeconds}),/expired|clock/);
  assert.throws(()=>validate(review,{account:{chain:'-3',address:OTHER}}),/account|recipient/);
  assert.throws(()=>validate(review,{account:{chain:'-239',address:OWNER}}),/testnet/);
  assert.throws(()=>validate(review,{expectedIntent:review.intent+'changed'}),/intent/);
  for(const mutate of [
    r=>{r.schema='another';},r=>{r.createdAt--;},r=>{r.request.network='-239';},r=>{r.request.from=OTHER;},
    r=>{r.request.validUntil++;},r=>{r.request.messages[0].amount='2';},r=>{r.request.messages[0].address=VECTORS[3][0];},
    r=>{r.intent+='x';},r=>{r.request.validUntil=r.createdAt;},r=>{r.request.validUntil=NOW+61;},
  ]){const changed=structuredClone(review);mutate(changed);assert.throws(()=>validate(changed));}
});

test('unknown review/request/message fields, batches, accessors and noncanonical quantities fail closed',()=>{
  for(const target of ['review','request','message'])for(const key of ['payload','stateInit','sendMode','extraCurrency','items','unknown']){
    const review=structuredClone(prepare()),value=target==='review'?review:target==='request'?review.request:review.request.messages[0];value[key]='anything';assert.throws(()=>validate(review),/field/);
  }
  for(const mutate of [
    r=>{r.request.messages=[];},r=>{r.request.messages.push({...r.request.messages[0]});},
    r=>{r.request.messages.extra='x';},r=>{r.request.messages={0:r.request.messages[0],length:1};},
    r=>{r.request.messages[0].amount='01';},r=>{r.request.messages[0].amount='0';},r=>{r.request.messages[0].amount='1.0';},
    r=>{r.request.messages[0].amount=(TON_MAX_NANOTON+1n).toString();},
    r=>{r.request.messages[0].address=VECTORS[3][0].replace('-','+');},
    r=>{r.request[Symbol('extra')]='x';},
    r=>{Object.defineProperty(r.request,'hidden',{value:'x'});},
  ]){const review=structuredClone(prepare());mutate(review);assert.throws(()=>validate(review));}
  let touched=0;const review=structuredClone(prepare());Object.defineProperty(review.request.messages[0],'amount',{enumerable:true,get(){touched++;return '1';}});
  assert.throws(()=>validate(review));assert.equal(touched,0);
  assert.throws(()=>validateTonReview(prepare(),{account:ACCOUNT,nowSeconds:NOW,force:true}),/field/);
});

test('BOC handling checks bounded transport only, never returns a transaction hash or raw signed material',()=>{
  // Deliberately only a generic BOC magic plus arbitrary bytes: no semantic proof.
  const bytes=Buffer.from([0xb5,0xee,0x9c,0x72,0,1,2]);
  const response=validateTonBoc(bytes.toString('base64'));
  assert.deepEqual(response,{bytes:7,status:'SUBMITTED_UNVERIFIED'});assert.equal(Object.isFrozen(response),true);
  assert.deepEqual(Object.keys(response),['bytes','status']);assert.equal('hash' in response,false);assert.equal('boc' in response,false);
  const max=Buffer.alloc(TON_MAX_BOC_BYTES);bytes.copy(max,0);assert.equal(validateTonBoc(max.toString('base64')).bytes,TON_MAX_BOC_BYTES);
  for(const value of [null,undefined,'','0x'+'a'.repeat(64),'a'.repeat(64),bytes.toString('base64url'),bytes.toString('base64')+'\n',bytes.toString('base64').replace('==','='),Buffer.from([0xb5,0xee,0x9c]).toString('base64'),Buffer.alloc(TON_MAX_BOC_BYTES+1).toString('base64')])assert.throws(()=>validateTonBoc(value));
  // Invalid unused bits in a padded final quartet must not be accepted as aliases.
  const canonical=Buffer.from([0xb5,0xee,0x9c,0x72]).toString('base64');assert.equal(canonical,'te6ccg==');assert.throws(()=>validateTonBoc('te6cch=='),/padding/);
});
