// SPDX-License-Identifier: Apache-2.0
// Pure TON native-value intent rules. No provider, network or secret APIs.
// TEP-2 addresses: https://github.com/ton-blockchain/TEPs/blob/master/text/0002-address.md
// TON Connect: https://docs.ton.org/applications/ton-connect/how-to/send-transaction
export const TON_MAINNET_NETWORK='-239';
export const TON_TESTNET_NETWORK='-3';
export const TON_NANOTON=1000000000n;
export const TON_MAX_NANOTON=(1n<<64n)-1n;
export const TON_REVIEW_SECONDS=60;
export const TON_MAX_BOC_BYTES=65536;
const REVIEW_SCHEMA='yldx.ton-native-review.v1';
const BASE64='ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
const FLAG_TAGS=new Set([0x11,0x51,0x91,0xd1]);

function fields(value,required,optional=[]){
  if(!value||typeof value!=='object'||Array.isArray(value)||![Object.prototype,null].includes(Object.getPrototypeOf(value)))throw new Error('Expected plain public TON data.');
  const allowed=new Set([...required,...optional]);
  for(const key of Reflect.ownKeys(value)){
    const descriptor=Object.getOwnPropertyDescriptor(value,key);
    if(typeof key!=='string'||!allowed.has(key)||!descriptor||!('value' in descriptor)||descriptor.enumerable!==true)throw new Error('Unexpected TON data field.');
  }
  for(const key of required)if(!Object.hasOwn(value,key))throw new Error('Missing TON data field.');
}
function clock(value){
  if(!Number.isSafeInteger(value)||value<0||value>Number.MAX_SAFE_INTEGER-TON_REVIEW_SECONDS)throw new Error('Use an exact non-negative Unix time in seconds.');
  return value;
}
function encode64(bytes,url=false){
  let encoded='';
  for(let i=0;i<bytes.length;i+=3){
    const n=(bytes[i]<<16)|((bytes[i+1]??0)<<8)|(bytes[i+2]??0);
    encoded+=BASE64[(n>>>18)&63]+BASE64[(n>>>12)&63]+(i+1<bytes.length?BASE64[(n>>>6)&63]:'=')+(i+2<bytes.length?BASE64[n&63]:'=');
  }
  return url?encoded.replace(/\+/g,'-').replace(/\//g,'_'):encoded;
}
function decode64(text,maxBytes){
  if(typeof text!=='string'||text.length===0||text.length>Math.ceil(maxBytes/3)*4||text.length%4!==0||!/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(text))throw new Error('Invalid bounded canonical base64.');
  const padding=text.endsWith('==')?2:text.endsWith('=')?1:0;
  const length=text.length/4*3-padding;
  if(length>maxBytes)throw new Error('Base64 payload exceeds the supported size.');
  const bytes=new Uint8Array(length);
  let offset=0;
  for(let i=0;i<text.length;i+=4){
    const n=(BASE64.indexOf(text[i])<<18)|(BASE64.indexOf(text[i+1])<<12)|((text[i+2]==='='?0:BASE64.indexOf(text[i+2]))<<6)|(text[i+3]==='='?0:BASE64.indexOf(text[i+3]));
    if(offset<length)bytes[offset++]=(n>>>16)&255;
    if(offset<length)bytes[offset++]=(n>>>8)&255;
    if(offset<length)bytes[offset++]=n&255;
  }
  // Reject nonzero unused padding bits and alternate/noncanonical encodings.
  if(encode64(bytes)!==text)throw new Error('Noncanonical base64 padding.');
  return bytes;
}
function crc16(bytes){
  let crc=0;
  for(const byte of bytes){
    crc^=byte<<8;
    for(let bit=0;bit<8;bit++)crc=((crc<<1)^((crc&0x8000)?0x1021:0))&0xffff;
  }
  return crc;
}
const hex=bytes=>Array.from(bytes,byte=>byte.toString(16).padStart(2,'0')).join('');
function addressHash(hash){
  if(typeof hash!=='string'||!/^[0-9a-fA-F]{64}$/.test(hash)||/^0{64}$/.test(hash))throw new Error('Use a non-zero basechain TON account address.');
  return hash.toLowerCase();
}
function friendly(hash,tag){
  const bytes=new Uint8Array(36);bytes[0]=tag;bytes[1]=0;
  for(let i=0;i<32;i++)bytes[i+2]=Number.parseInt(hash.slice(i*2,i*2+2),16);
  const checksum=crc16(bytes.subarray(0,34));bytes[34]=checksum>>>8;bytes[35]=checksum&255;
  return encode64(bytes,true);
}

/**
 * Parse TEP-2 standard/base64url friendly addresses; canonical output is base64url.
 * Raw addresses are accepted only when explicitly requested for SDK context.
 * This narrow profile supports workchain 0 only and rejects the zero account.
 * A raw address has no bounce/network flags: friendly/bounceable/testOnly are null.
 */
export function parseTonAddress(text,options={}){
  fields(options,[],['allowRaw']);
  if(Object.hasOwn(options,'allowRaw')&&typeof options.allowRaw!=='boolean')throw new Error('Invalid raw-address policy.');
  if(typeof text!=='string')throw new Error('Enter a complete TON address.');
  if(text.includes(':')){
    if(options.allowRaw!==true||!/^0:[0-9a-fA-F]{64}$/.test(text))throw new Error('Raw addresses are only supported for basechain SDK accounts.');
    const hash=addressHash(text.slice(2));
    return Object.freeze({raw:'0:'+hash,friendly:null,workchain:0,hash,bounceable:null,testOnly:null});
  }
  if(text.length!==48||!/^[A-Za-z0-9+/_-]{48}$/.test(text))throw new Error('Use a full checksummed TON address.');
  const bytes=decode64(text.replace(/-/g,'+').replace(/_/g,'/'),36);
  if(text!==encode64(bytes)&&text!==encode64(bytes,true))throw new Error('Use one canonical TON base64 alphabet.');
  if(bytes.length!==36||!FLAG_TAGS.has(bytes[0]))throw new Error('Unsupported TON address flags.');
  if(bytes[1]!==0)throw new Error('Only TON basechain workchain 0 is supported.');
  const checksum=crc16(bytes.subarray(0,34));
  if(bytes[34]!==(checksum>>>8)||bytes[35]!==(checksum&255))throw new Error('TON address checksum does not match.');
  const hash=addressHash(hex(bytes.subarray(2,34)));
  return Object.freeze({raw:'0:'+hash,friendly:encode64(bytes,true),workchain:0,hash,bounceable:(bytes[0]&0x40)===0,testOnly:(bytes[0]&0x80)!==0});
}

/** SDK account metadata is public context, never proof of ownership or login. */
function parseAccount(account,network){
  if(!account||typeof account!=='object'||Array.isArray(account))throw new Error('Connect a TON account first.');
  // SDKs also supply publicKey/walletStateInit; do not copy or interpret them.
  const chain=Object.getOwnPropertyDescriptor(account,'chain'),address=Object.getOwnPropertyDescriptor(account,'address');
  if(!chain||!('value' in chain)||chain.value!==network||!address||!('value' in address))throw new Error(network===TON_MAINNET_NETWORK?'Only TON mainnet is supported.':'Only the exact TON testnet network -3 is supported.');
  const parsed=parseTonAddress(address.value,{allowRaw:true});
  if(parsed.testOnly!==null&&parsed.testOnly!==(network===TON_TESTNET_NETWORK))throw new Error(network===TON_TESTNET_NETWORK?'The connected friendly address must be marked testnet-only.':'Testnet addresses cannot be used on mainnet.');
  return Object.freeze({chain:network,address:parsed.raw,friendly:friendly(parsed.hash,network===TON_TESTNET_NETWORK?0xd1:0x51)});
}

export function parseTonAccount(account){return parseAccount(account,TON_TESTNET_NETWORK);}
export function parseMainnetTonAccount(account){return parseAccount(account,TON_MAINNET_NETWORK);}

/** Exact positive TON decimal amount, up to 9 places and uint64 nanoTON. */
export function parseNanoTon(text){
  if(typeof text!=='string'||text.length>30||!/^(?:0|[1-9][0-9]*)(?:\.[0-9]{1,9})?$/.test(text))throw new Error('Enter an exact positive TON amount with up to 9 decimal places.');
  const [whole,fraction='']=text.split('.');
  const units=BigInt(whole)*TON_NANOTON+BigInt(fraction.padEnd(9,'0'));
  if(units<=0n||units>TON_MAX_NANOTON)throw new Error('TON amount is outside the uint64 range.');
  return units;
}
export function formatNanoTon(units){
  if(typeof units!=='bigint'||units<0n||units>TON_MAX_NANOTON)throw new Error('Invalid exact nanoTON amount.');
  const digits=units.toString().padStart(10,'0');
  const fraction=digits.slice(-9).replace(/0+$/,'');
  return digits.slice(0,-9)+(fraction?'.'+fraction:'');
}
function nanoQuantity(text){
  if(typeof text!=='string'||!/^[1-9][0-9]{0,19}$/.test(text)||BigInt(text)>TON_MAX_NANOTON)throw new Error('Invalid exact positive nanoTON quantity.');
  return text;
}
// Two closed profiles. A caller cannot choose a network in the transfer payload.
function intentRules(network,parseTonAccount){
  function transferRecipient(text,from){
    const parsed=parseTonAddress(text);
    if(parsed.testOnly!==(network===TON_TESTNET_NETWORK)||parsed.bounceable!==false)throw new Error(network===TON_TESTNET_NETWORK?'Use a testnet-only non-bounceable wallet receiving address.':'Use a mainnet non-bounceable wallet receiving address.');
    if(parsed.raw===from)throw new Error('Choose a recipient different from the connected account.');
    return parsed.friendly;
  }
  function request(from,recipient,amount,validUntil){
    return Object.freeze({network:network,from,validUntil,messages:Object.freeze([Object.freeze({address:recipient,amount})])});
  }
  // Stable public intent serialization, NOT a signature, hash, ownership or chain proof.
  function intent(createdAt,prepared){
    return JSON.stringify([REVIEW_SCHEMA,createdAt,prepared.network,prepared.from,prepared.validUntil,prepared.messages[0].address,prepared.messages[0].amount]);
  }

  /**
   * One plain native-value message only. Non-bounceable is an explicit wallet-
   * receiving profile, not contract-type/initialization proof or a delivery guarantee.
   * No payload, stateInit, sendMode, extra currency, Jetton or arbitrary batch path.
   * This prepares data only; it does not reserve funds, sign, send or estimate fees.
   */
  function prepareTonTransfer(input){
    fields(input,['account','recipient','amount','nowSeconds'],['validForSeconds']);
    const account=parseTonAccount(input.account),createdAt=clock(input.nowSeconds),duration=Object.hasOwn(input,'validForSeconds')?input.validForSeconds:TON_REVIEW_SECONDS;
    if(!Number.isSafeInteger(duration)||duration<1||duration>TON_REVIEW_SECONDS)throw new Error('TON review validity must be 1–60 seconds.');
    const recipient=transferRecipient(input.recipient,account.address),amount=parseNanoTon(input.amount).toString();
    const prepared=request(account.address,recipient,amount,createdAt+duration);
    return Object.freeze({schema:REVIEW_SCHEMA,createdAt,request:prepared,intent:intent(createdAt,prepared)});
  }

  /** Revalidate the exact allowlisted review against fresh caller-supplied context. */
  function validateTonReview(review,context){
    fields(review,['schema','createdAt','request','intent']);
    fields(context,['account','nowSeconds'],['expectedIntent']);
    if(review.schema!==REVIEW_SCHEMA)throw new Error('Unsupported TON review schema.');
    const current=parseTonAccount(context.account),now=clock(context.nowSeconds),createdAt=clock(review.createdAt);
    fields(review.request,['network','from','validUntil','messages']);
    const p=review.request;
    if(p.network!==network||p.from!==current.address)throw new Error('TON account or network changed; prepare a new review.');
    if(!Number.isSafeInteger(p.validUntil)||p.validUntil-createdAt<1||p.validUntil-createdAt>TON_REVIEW_SECONDS||now<createdAt||now>=p.validUntil)throw new Error('TON review expired or the clock changed.');
    if(!Array.isArray(p.messages)||p.messages.length!==1||Reflect.ownKeys(p.messages).length!==2||!Object.hasOwn(p.messages,'0'))throw new Error('Only one native TON message is supported.');
    const descriptor=Object.getOwnPropertyDescriptor(p.messages,'0');
    if(!descriptor||!('value' in descriptor))throw new Error('Invalid TON message.');
    const message=descriptor.value;fields(message,['address','amount']);
    const recipient=transferRecipient(message.address,current.address);
    if(recipient!==message.address)throw new Error('The reviewed recipient must use canonical base64url.');
    const prepared=request(current.address,recipient,nanoQuantity(message.amount),p.validUntil);
    const canonical=intent(createdAt,prepared);
    if(review.intent!==canonical||(Object.hasOwn(context,'expectedIntent')&&context.expectedIntent!==canonical))throw new Error('TON transfer intent changed; prepare a new review.');
    return prepared;
  }
  return Object.freeze({prepareTonTransfer,validateTonReview});
}
export const {prepareTonTransfer,validateTonReview}=intentRules(TON_TESTNET_NETWORK,parseTonAccount);
export const {prepareTonTransfer:prepareMainnetTonTransfer,validateTonReview:validateMainnetTonReview}=
  intentRules(TON_MAINNET_NETWORK,parseMainnetTonAccount);

/**
 * Check only bounded canonical standard-base64 transport and generic BOC magic.
 * No cell/message parsing, signature verification, tx hash or chain confirmation.
 * Return public status/size only; callers must not persist the signed raw BOC.
 */
export function validateTonBoc(text){
  const bytes=decode64(text,TON_MAX_BOC_BYTES);
  if(bytes.length<4||bytes[0]!==0xb5||bytes[1]!==0xee||bytes[2]!==0x9c||bytes[3]!==0x72)throw new Error('The wallet response is not a supported generic BOC envelope.');
  return Object.freeze({bytes:bytes.length,status:'SUBMITTED_UNVERIFIED'});
}
