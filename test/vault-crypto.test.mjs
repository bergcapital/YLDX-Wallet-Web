// SPDX-License-Identifier: Apache-2.0
// ALL phrases/seeds/passwords here are published/synthetic fixtures. NEVER FUND.
import test from 'node:test';
import assert from 'node:assert/strict';
import {webcrypto,createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import * as vault from '../web/vault-crypto.mjs';
import {entropyToMnemonic,englishWordlist,mnemonicToSeedSync,HDKey,keccak_256,secp256k1} from '../web/vendor-wallet/crypto-bundle.mjs';

Object.defineProperty(globalThis,'isSecureContext',{value:true,configurable:true});
Object.defineProperty(globalThis,'crypto',{value:webcrypto,configurable:true});
const phrase='abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon about';
const hardhat='test test test test test test test test test test test junk';
const password='public fixture password, NEVER FUND';
const context=Object.freeze({profileId:'browser-v1',network:'ethereum',chainId:1});
const owner=Object.freeze({profileId:'wa_'+'A'.repeat(32),network:'ethereum',chainId:1});
const clone=o=>JSON.parse(JSON.stringify(o));
const code=c=>e=>e instanceof vault.VaultCryptoError&&e.code===c&&e.message===c;
const hex=b=>Buffer.from(b).toString('hex');

test('secure context and complete native WebCrypto are required without fallback',()=>{
  assert.equal(vault.canUseVaultCrypto(),true);
  for(const candidate of [false,undefined]){
    Object.defineProperty(globalThis,'isSecureContext',{value:candidate,configurable:true});
    assert.equal(vault.canUseVaultCrypto(),false);
    assert.throws(()=>vault.normalizeMnemonic(phrase),code('VAULT_UNAVAILABLE'));
    assert.throws(()=>vault.createMnemonic(),code('VAULT_UNAVAILABLE'));
  }
  Object.defineProperty(globalThis,'isSecureContext',{value:true,configurable:true});
  Object.defineProperty(globalThis,'crypto',{value:{getRandomValues(){throw Error('not called');}},configurable:true});
  assert.equal(vault.canUseVaultCrypto(),false);
  Object.defineProperty(globalThis,'crypto',{value:webcrypto,configurable:true});
});

test('24-word generation uses exactly32 CSPRNG bytes with no production RNG argument',()=>{
  let bytes=0;
  // Test realm uses the published all-zero BIP39 entropy, never a secret wallet.
  Object.defineProperty(globalThis,'crypto',{value:{subtle:webcrypto.subtle,getRandomValues(a){bytes=a.length;a.fill(0);return a;}},configurable:true});
  try{
    assert.equal(vault.createMnemonic(),'abandon '.repeat(23)+'art');
    assert.equal(bytes,32);
    assert.throws(()=>vault.createMnemonic(()=>0),code('INVALID_ARGUMENT'));
  }finally{Object.defineProperty(globalThis,'crypto',{value:webcrypto,configurable:true});}
});

test('all English BIP39 import lengths validate; typo/checksum/language/oversize fail',()=>{
  for(const n of [16,20,24,28,32]){
    const p=entropyToMnemonic(new Uint8Array(n),englishWordlist);
    assert.equal(vault.normalizeMnemonic('\n '+p.toUpperCase().replaceAll(' ','\t ')+' \n'),p);
    assert.equal(p.split(' ').length,n*3/4);
  }
  for(const p of ['',null,[],phrase.replace('about','abandon'),phrase+' about','garbage '.repeat(12),'é '.repeat(12),'x'.repeat(513)])
    assert.throws(()=>vault.normalizeMnemonic(p),code('INVALID_MNEMONIC'));
});

test('official BIP39 and BIP32 published vectors and Ethereum empty-passphrase identities',()=>{
  // https://github.com/trezor/python-mnemonic/blob/master/vectors.json
  assert.equal(hex(mnemonicToSeedSync(phrase,'TREZOR')),'c55257c360c07c72029aebc1b53c05ed0362ada38ead3e3e9efa3708e53495531f09a6987599d18264c1e1c92f2cf141630c7a3c4ab7c81b2f001698e7463b04');
  // https://github.com/bitcoin/bips/blob/master/bip-0032.mediawiki test vector1.
  const root=HDKey.fromMasterSeed(Uint8Array.from({length:16},(_,i)=>i));
  try{assert.equal(root.privateExtendedKey,'xprv9s21ZrQH143K3QTDL4LXw2F7HEK3wJUD2nW2nRk4stbPy6cq3jPPqjiChkVvvNKmPGJxWUtg6LnF5kejMRNNU3TGtRBeJgk33yuGBxrMPHi');}
  finally{root.wipePrivateData();}
  assert.equal(vault.deriveEthereumAddress(phrase),'0x9858EfFD232B4033E47d90003D41EC34EcaEda94');
  assert.equal(vault.deriveEthereumAddress(hardhat),'0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266');
  assert.equal(vault.deriveEthereumAddress(phrase),vault.deriveEthereumAddress(vault.normalizeMnemonic(phrase.toUpperCase())));
  assert.equal(vault.ETHEREUM_DERIVATION_PATH,"m/44'/60'/0'/0/0");
  assert.throws(()=>vault.deriveEthereumAddress(phrase,'UNSUPPORTED_EXTRA_PASSPHRASE'),code('INVALID_ARGUMENT'));
});

test('real WebCrypto seals/unlocks, rederives address and uses fresh salt/IV/nonextractable keys',async()=>{
  const calls=[];
  const subtle={};
  for(const method of ['importKey','deriveKey','encrypt','decrypt'])subtle[method]=(...args)=>{
    if(method==='deriveKey')calls.push(args);
    return webcrypto.subtle[method](...args);
  };
  Object.defineProperty(globalThis,'crypto',{value:{subtle,getRandomValues:a=>webcrypto.getRandomValues(a)},configurable:true});
  try{
    const a=await vault.sealVault({mnemonic:phrase,password,context});
    const b=await vault.sealVault({mnemonic:phrase,password,context});
    assert.notEqual(a.kdf.salt,b.kdf.salt);assert.notEqual(a.cipher.iv,b.cipher.iv);assert.notEqual(a.ciphertext,b.ciphertext);
    assert.equal(a.kdf.iterations,600000);assert.equal(a.cipher.keyBits,256);assert.equal(a.cipher.tagBits,128);
    assert.equal(vault.validateCapsule(a,context),true);
    const opened=await vault.openVault(a,password,context);
    assert.deepEqual(opened,{mnemonic:phrase,address:'0x9858EfFD232B4033E47d90003D41EC34EcaEda94'});
    assert.ok(Object.isFrozen(a)&&Object.isFrozen(a.kdf)&&Object.isFrozen(a.cipher)&&Object.isFrozen(opened));
    assert.equal(JSON.stringify(a).includes(phrase),false);assert.equal(JSON.stringify(a).includes(password),false);
    assert.ok(calls.length===3&&calls.every(args=>args[0].iterations===600000&&args[0].hash==='SHA-256'&&args[2].length===256&&args[3]===false));
    await assert.rejects(vault.openVault(a,'wrong public fixture password',context),code('VAULT_UNLOCK_FAILED'));
    const changed=clone(a);changed.ciphertext=(changed.ciphertext[0]==='0'?'1':'0')+changed.ciphertext.slice(1);
    await assert.rejects(vault.openVault(changed,password,context),code('VAULT_UNLOCK_FAILED'));
    const alteredIV=clone(a);alteredIV.cipher.iv='11'.repeat(12);
    await assert.rejects(vault.openVault(alteredIV,password,context),code('VAULT_UNLOCK_FAILED'));
    const alteredSalt=clone(a);alteredSalt.kdf.salt='22'.repeat(16);
    await assert.rejects(vault.openVault(alteredSalt,password,context),code('VAULT_UNLOCK_FAILED'));
    const alteredAddress=clone(a);alteredAddress.address='0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266';
    await assert.rejects(vault.openVault(alteredAddress,password,context),code('VAULT_UNLOCK_FAILED'));
    const alteredProfile=clone(a);alteredProfile.profileId=owner.profileId;
    await assert.rejects(vault.openVault(alteredProfile,password,owner),code('VAULT_UNLOCK_FAILED'));
    await assert.rejects(vault.openVault(a,password,owner),code('INVALID_CONTEXT'));
  }finally{Object.defineProperty(globalThis,'crypto',{value:webcrypto,configurable:true});}
});

test('schema/parameter abuse/getters/foreign context reject before KDF or randomness',async()=>{
  const a=await vault.sealVault({mnemonic:phrase,password,context});let calls=0;
  const trap=()=>{calls++;throw Error('must not execute');};
  Object.defineProperty(globalThis,'crypto',{value:{getRandomValues:trap,subtle:{importKey:trap,deriveKey:trap,encrypt:trap,decrypt:trap}},configurable:true});
  try{
    const mutations=[v=>v.version=2,v=>v.version='1',v=>v.extra=1,v=>v.kdf.iterations=1,v=>v.kdf.iterations=999999999,
      v=>v.kdf.hash='SHA-1',v=>v.kdf.extra=1,v=>v.cipher.name='AES-CBC',v=>v.cipher.tagBits=32,v=>v.cipher.keyBits=128,
      v=>v.cipher.iv='a'.repeat(4097),v=>v.kdf.salt='xx'.repeat(16),v=>v.ciphertext='a'.repeat(4097),v=>v.ciphertext='abc',
      v=>v.path="m/44'/60'/0'/0/1",v=>v.network='sepolia',v=>v.chainId=11155111,v=>v.address=v.address.toLowerCase(),v=>v.profileId='shared-merchant'];
    for(const mutate of mutations){const v=clone(a);mutate(v);await assert.rejects(vault.openVault(v,password,context),code('INVALID_CAPSULE'));}
    const getter=clone(a);Object.defineProperty(getter,'ciphertext',{get:trap,enumerable:true});
    await assert.rejects(vault.openVault(getter,password,context),code('INVALID_CAPSULE'));
    const proxy=new Proxy({}, {getPrototypeOf(){throw Error('do not expose supplied exception');}});
    await assert.rejects(vault.openVault(proxy,password,context),code('INVALID_CAPSULE'));
    for(const c of [{...context,extra:true},{...context,profileId:'wa_short'},{...context,network:'base'},{...context,chainId:8453}])
      await assert.rejects(vault.openVault(a,password,c),code('INVALID_CONTEXT'));
    for(const p of ['', 'short', 'x'.repeat(257), '\ud800'.repeat(12)])await assert.rejects(vault.openVault(a,p,context),code('INVALID_PASSWORD'));
    await assert.rejects(vault.sealVault({mnemonic:phrase,password,context,rng:trap}),code('INVALID_ARGUMENT'));
    assert.equal(calls,0);
  }finally{Object.defineProperty(globalThis,'crypto',{value:webcrypto,configurable:true});}
});

test('authenticated plaintext is rederived, not trusted from a replaced header address',async()=>{
  const a=await vault.sealVault({mnemonic:phrase,password,context});
  const v=clone(a);v.address=vault.deriveEthereumAddress(hardhat);
  const raw=new TextEncoder().encode(password);
  const key=await webcrypto.subtle.importKey('raw',raw,'PBKDF2',false,['deriveKey']);
  const aes=await webcrypto.subtle.deriveKey({name:'PBKDF2',hash:'SHA-256',salt:Buffer.from(v.kdf.salt,'hex'),iterations:600000},key,{name:'AES-GCM',length:256},false,['encrypt']);raw.fill(0);
  const {ciphertext,...header}=v;
  v.ciphertext=hex(new Uint8Array(await webcrypto.subtle.encrypt({name:'AES-GCM',iv:Buffer.from(v.cipher.iv,'hex'),additionalData:new TextEncoder().encode(JSON.stringify(header)),tagLength:128},aes,new TextEncoder().encode(phrase))));
  await assert.rejects(vault.openVault(v,password,context),code('VAULT_UNLOCK_FAILED'));
});

test('vendor bundle is local, exact pinned and runs in an isolated browser-like realm',()=>{
  const bundle=readFileSync(new URL('../web/vendor-wallet/crypto-bundle.mjs',import.meta.url));
  assert.equal(createHash('sha256').update(bundle).digest('hex'),'f3afd3b39e34c100c15449586c1ea3430e4ed2d482a414308cc1c27ee534e263');
  assert.doesNotMatch(bundle.toString(),/\b(?:fetch|eval|require)\s*\(|\bimport\s*\(|sourceMappingURL|\bprocess\.|\bconsole\./);
  const script=`import vm from 'node:vm';import{readFileSync}from'node:fs';const context=vm.createContext({TextEncoder,TextDecoder});const mod=new vm.SourceTextModule(readFileSync(${JSON.stringify(new URL('../web/vendor-wallet/crypto-bundle.mjs',import.meta.url).pathname)},'utf8'),{context});await mod.link(()=>{throw Error('external import')});await mod.evaluate();const p=mod.namespace.entropyToMnemonic(new Uint8Array(16),mod.namespace.englishWordlist);if(p!==${JSON.stringify(phrase)})throw Error('public vector');if('process'in context||'Buffer'in context||'fetch'in context)throw Error('unexpected globals');`;
  const child=spawnSync(process.execPath,['--experimental-vm-modules','--input-type=module','-e',script],{encoding:'utf8'});
  assert.equal(child.status,0,child.stderr);
});

test('public receive QR decodes the exact EIP681 address/network with no HTML or secret payload',async()=>{
  const {decodeQR}=await import('./support/qr-decoder-test.mjs');
  const address='0x9858EfFD232B4033E47d90003D41EC34EcaEda94';
  const matrix=vault.encodeReceiveQrMatrix(address),scale=4,width=matrix.length*scale;
  assert.equal(matrix.length,41);assert.ok(Object.isFrozen(matrix)&&matrix.every(Object.isFrozen));
  const data=new Uint8ClampedArray(width*width*4);
  for(let y=0;y<width;y++)for(let x=0;x<width;x++){
    const color=matrix[Math.floor(y/scale)][Math.floor(x/scale)]?0:255,i=(y*width+x)*4;
    data[i]=data[i+1]=data[i+2]=color;data[i+3]=255;
  }
  assert.equal(decodeQR({width,height:width,data}),'ethereum:'+address+'@1');
  for(const a of [phrase,'https://evil.invalid',address.toLowerCase(),address+'@8453','0x1234'])assert.throws(()=>vault.encodeReceiveQrMatrix(a),code('INVALID_ADDRESS'));
  assert.throws(()=>vault.encodeReceiveQrMatrix(address,{chainId:8453}),code('INVALID_ARGUMENT'));
  assert.ok(matrix.slice(0,4).every(row=>row.every(v=>!v)));
});

test('separate TEST ONLY IndexedDB fixture has its own factory and actual transaction abort semantics',async()=>{
  const {IDBFactory,IDBKeyRange}=await import('./support/fake-indexeddb.mjs');
  const indexedDB=new IDBFactory();
  const db=await new Promise((resolve,reject)=>{
    const req=indexedDB.open('public-test-only-never-a-wallet',1);
    req.onupgradeneeded=()=>req.result.createObjectStore('records');req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);
  });
  const tx=db.transaction('records','readwrite');
  const aborted=new Promise(resolve=>tx.onabort=resolve);
  const req=tx.objectStore('records').put({publicFixture:true},'discard');req.onerror=e=>e.preventDefault();tx.abort();await aborted;
  const read=db.transaction('records');const row=await new Promise((resolve,reject)=>{const r=read.objectStore('records').get('discard');r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);});
  assert.equal(row,undefined);assert.equal(IDBKeyRange.only('discard').includes('discard'),true);db.close();
});
