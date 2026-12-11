// SPDX-License-Identifier: Apache-2.0
// Local, not-yet-activated Ethereum vault primitives. No storage, transport or
// signing API. Secrets must stay in the dedicated page's transient closure.
import {entropyToMnemonic,validateMnemonic,mnemonicToSeedSync,englishWordlist,HDKey,secp256k1,keccak_256} from './vendor-wallet/crypto-bundle.mjs';
import {encodeQR} from './vendor-wallet/receive-qr.mjs';
Object.freeze(englishWordlist);

export const ETHEREUM_DERIVATION_PATH="m/44'/60'/0'/0/0";
export const VAULT_LIMITS=Object.freeze({version:1,chainId:1,kdfIterations:600000,minPasswordCharacters:12,maxPasswordCharacters:256,maxPasswordBytes:1024,maxCapsuleBytes:4096});
const TYPE='yldx.ethereum-vault';
const PROFILE=/^(?:browser-v1|wa_[A-Za-z0-9_-]{32})$/;
const own=(o,k)=>Object.prototype.hasOwnProperty.call(o,k);
const encoder=new TextEncoder();
const decoder=new TextDecoder('utf-8',{fatal:true});

export class VaultCryptoError extends Error{
  constructor(code){super(code);this.name='VaultCryptoError';this.code=code;}
}
const fail=code=>{throw new VaultCryptoError(code);};

export function canUseVaultCrypto(){
  try{
    const c=globalThis.crypto,s=c?.subtle;
    return globalThis.isSecureContext===true&&typeof c?.getRandomValues==='function'&&
      ['importKey','deriveKey','encrypt','decrypt'].every(k=>typeof s?.[k]==='function');
  }catch{return false;}
}
function ready(){if(!canUseVaultCrypto())fail('VAULT_UNAVAILABLE');return globalThis.crypto;}
function record(o,keys,code){
  try{
    if(o===null||typeof o!=='object'||Array.isArray(o))fail(code);
    const proto=Object.getPrototypeOf(o);
    if(proto!==Object.prototype&&proto!==null)fail(code);
    const d=Object.getOwnPropertyDescriptors(o),names=Reflect.ownKeys(d);
    if(names.length!==keys.length||names.some(k=>typeof k!=='string'||!keys.includes(k)||!own(d[k],'value')||!d[k].enumerable))fail(code);
    return Object.fromEntries(keys.map(k=>[k,d[k].value]));
  }catch{fail(code);}
}
function contextOf(input){
  const c=record(input,['profileId','network','chainId'],'INVALID_CONTEXT');
  if(typeof c.profileId!=='string'||!PROFILE.test(c.profileId)||c.network!=='ethereum'||c.chainId!==1)fail('INVALID_CONTEXT');
  return Object.freeze(c);
}
function passwordBytes(password){
  if(typeof password!=='string'||password.length>1024)fail('INVALID_PASSWORD');
  const count=Array.from(password).length;
  if(count<12||count>256)fail('INVALID_PASSWORD');
  const bytes=encoder.encode(password);
  if(bytes.length>1024||decoder.decode(bytes)!==password){bytes.fill(0);fail('INVALID_PASSWORD');}
  return bytes;
}
const hex=bytes=>Array.from(bytes,b=>b.toString(16).padStart(2,'0')).join('');
const unhex=text=>Uint8Array.from(text.match(/../g)||[],n=>parseInt(n,16));
function checksum(lower){
  const digest=keccak_256(encoder.encode(lower));
  try{
    const hashed=hex(digest);
    return '0x'+Array.from(lower,(c,i)=>parseInt(hashed[i],16)>=8?c.toUpperCase():c).join('');
  }finally{digest.fill(0);}
}

export function encodeReceiveQrMatrix(address){
  ready();
  if(typeof address!=='string'||!/^0x[0-9a-fA-F]{40}$/.test(address)||checksum(address.slice(2).toLowerCase())!==address)fail('INVALID_ADDRESS');
  if(arguments.length!==1)fail('INVALID_ARGUMENT');
  // Public EIP681 Ethereum chain1 URI, medium ECC and a four-module quiet zone.
  // No SVG/HTML, amount, secret, RPC, external icon or rendering side effect.
  const matrix=encodeQR('ethereum:'+address+'@1','raw',{version:4,ecc:'medium',encoding:'byte',border:4,scale:1});
  if(matrix.length!==41||matrix.some(row=>row.length!==41||row.some(v=>typeof v!=='boolean')))fail('QR_FAILED');
  return Object.freeze(matrix.map(row=>Object.freeze([...row])));
}

export function normalizeMnemonic(input){
  ready();
  if(arguments.length!==1)fail('INVALID_ARGUMENT');
  if(typeof input!=='string'||input.length>512)fail('INVALID_MNEMONIC');
  // English only. Normalize human whitespace/case, never accept a hidden BIP39
  // passphrase, another language or a checksum-invalid sentence.
  const phrase=input.normalize('NFKD').trim().toLowerCase().replace(/\s+/gu,' ');
  if(phrase.length>256||!/^[a-z]+(?: [a-z]+)*$/.test(phrase)||![12,15,18,21,24].includes(phrase.split(' ').length))fail('INVALID_MNEMONIC');
  try{if(!validateMnemonic(phrase,englishWordlist))fail('INVALID_MNEMONIC');}
  catch{fail('INVALID_MNEMONIC');}
  return phrase;
}

export function createMnemonic(){
  const crypto=ready();
  if(arguments.length)fail('INVALID_ARGUMENT');
  const entropy=new Uint8Array(32);
  try{crypto.getRandomValues(entropy);return entropyToMnemonic(entropy,englishWordlist);}
  catch{fail('VAULT_UNAVAILABLE');}
  finally{entropy.fill(0);}
}

export function deriveEthereumAddress(input){
  if(arguments.length!==1)fail('INVALID_ARGUMENT');
  const phrase=normalizeMnemonic(input);
  let seed,privateKey,publicKey,digest;
  const nodes=[];
  try{
    // BIP39 PBKDF2 uses its standard 2048 iterations / SHA512. The *separate*
    // password vault below uses fixed 600000 / SHA256; do not confuse the two.
    seed=mnemonicToSeedSync(phrase,'');
    let node=HDKey.fromMasterSeed(seed);nodes.push(node);
    for(const index of [0x8000002c,0x8000003c,0x80000000,0,0]){
      node=node.deriveChild(index);nodes.push(node);
    }
    privateKey=node.privateKey;
    publicKey=secp256k1.getPublicKey(privateKey,false);
    digest=keccak_256(publicKey.subarray(1));
    return checksum(hex(digest.subarray(12)));
  }catch{fail('DERIVATION_FAILED');}
  finally{
    seed?.fill(0);privateKey?.fill(0);publicKey?.fill(0);digest?.fill(0);
    for(const node of nodes){node.wipePrivateData();node.chainCode?.fill(0);}
  }
}

function capsuleOf(input,context){
  const c=contextOf(context);
  const v=record(input,['type','version','profileId','network','chainId','address','path','kdf','cipher','ciphertext'],'INVALID_CAPSULE');
  if(v.type!==TYPE||v.version!==1||v.path!==ETHEREUM_DERIVATION_PATH||typeof v.profileId!=='string'||!PROFILE.test(v.profileId)||v.network!=='ethereum'||v.chainId!==1)fail('INVALID_CAPSULE');
  if(v.profileId!==c.profileId||v.network!==c.network||v.chainId!==c.chainId)fail('INVALID_CONTEXT');
  if(typeof v.address!=='string'||!/^0x[0-9a-fA-F]{40}$/.test(v.address)||checksum(v.address.slice(2).toLowerCase())!==v.address)fail('INVALID_CAPSULE');
  const k=record(v.kdf,['name','hash','iterations','salt'],'INVALID_CAPSULE');
  const a=record(v.cipher,['name','keyBits','iv','tagBits'],'INVALID_CAPSULE');
  if(k.name!=='PBKDF2'||k.hash!=='SHA-256'||k.iterations!==600000||typeof k.salt!=='string'||!/^[0-9a-f]{32}$/.test(k.salt))fail('INVALID_CAPSULE');
  if(a.name!=='AES-GCM'||a.keyBits!==256||a.tagBits!==128||typeof a.iv!=='string'||!/^[0-9a-f]{24}$/.test(a.iv))fail('INVALID_CAPSULE');
  if(typeof v.ciphertext!=='string'||v.ciphertext.length>544||v.ciphertext.length<64||v.ciphertext.length%2||!/^[0-9a-f]+$/.test(v.ciphertext))fail('INVALID_CAPSULE');
  const snapshot=Object.freeze({...v,kdf:Object.freeze(k),cipher:Object.freeze(a)});
  if(encoder.encode(JSON.stringify(snapshot)).length>4096)fail('INVALID_CAPSULE');
  return snapshot;
}
function aad(v){
  // Fixed property order, complete immutable public metadata, excluding only
  // ciphertext. Never use caller-defined JSON order or mutable object refs.
  return encoder.encode(JSON.stringify({type:v.type,version:v.version,profileId:v.profileId,network:v.network,chainId:v.chainId,address:v.address,path:v.path,
    kdf:{name:v.kdf.name,hash:v.kdf.hash,iterations:v.kdf.iterations,salt:v.kdf.salt},
    cipher:{name:v.cipher.name,keyBits:v.cipher.keyBits,iv:v.cipher.iv,tagBits:v.cipher.tagBits}}));
}
export function validateCapsule(capsule,context){ready();if(arguments.length!==2)fail('INVALID_ARGUMENT');capsuleOf(capsule,context);return true;}

async function passwordKey(crypto,password,salt){
  const bytes=passwordBytes(password);
  try{
    const material=await crypto.subtle.importKey('raw',bytes,'PBKDF2',false,['deriveKey']);
    return await crypto.subtle.deriveKey({name:'PBKDF2',hash:'SHA-256',salt,iterations:600000},material,{name:'AES-GCM',length:256},false,['encrypt','decrypt']);
  }finally{bytes.fill(0);}
}

export async function sealVault(input){
  const crypto=ready();
  if(arguments.length!==1)fail('INVALID_ARGUMENT');
  const options=record(input,['mnemonic','password','context'],'INVALID_ARGUMENT');
  const c=contextOf(options.context),mnemonic=normalizeMnemonic(options.mnemonic);
  const check=passwordBytes(options.password);check.fill(0);
  const address=deriveEthereumAddress(mnemonic),salt=new Uint8Array(16),iv=new Uint8Array(12),plaintext=encoder.encode(mnemonic);
  let ciphertext;
  try{
    crypto.getRandomValues(salt);crypto.getRandomValues(iv);
    const header={type:TYPE,version:1,...c,address,path:ETHEREUM_DERIVATION_PATH,
      kdf:{name:'PBKDF2',hash:'SHA-256',iterations:600000,salt:hex(salt)},cipher:{name:'AES-GCM',keyBits:256,iv:hex(iv),tagBits:128}};
    const key=await passwordKey(crypto,options.password,salt);
    ciphertext=new Uint8Array(await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:aad(header),tagLength:128},key,plaintext));
    return capsuleOf({...header,ciphertext:hex(ciphertext)},c);
  }catch(error){if(error instanceof VaultCryptoError)throw error;fail('VAULT_ENCRYPT_FAILED');}
  finally{salt.fill(0);iv.fill(0);plaintext.fill(0);ciphertext?.fill(0);}
}

export async function openVault(input,password,context){
  if(arguments.length!==3)fail('INVALID_ARGUMENT');
  const crypto=ready(),v=capsuleOf(input,context);
  const check=passwordBytes(password);check.fill(0);
  const salt=unhex(v.kdf.salt),iv=unhex(v.cipher.iv),encrypted=unhex(v.ciphertext);
  let plaintext;
  try{
    const key=await passwordKey(crypto,password,salt);
    plaintext=new Uint8Array(await crypto.subtle.decrypt({name:'AES-GCM',iv,additionalData:aad(v),tagLength:128},key,encrypted));
    const text=decoder.decode(plaintext),mnemonic=normalizeMnemonic(text);
    if(mnemonic!==text)fail('VAULT_UNLOCK_FAILED');
    const address=deriveEthereumAddress(mnemonic);
    if(address!==v.address)fail('VAULT_UNLOCK_FAILED');
    return Object.freeze({mnemonic,address});
  }catch{fail('VAULT_UNLOCK_FAILED');}
  finally{salt.fill(0);iv.fill(0);encrypted.fill(0);plaintext?.fill(0);}
}
