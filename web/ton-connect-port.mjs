// SPDX-License-Identifier: Apache-2.0
import {TON_SDK,TON_BRIDGE_ORIGINS} from './ton-config.mjs';
import {TON_MAINNET_NETWORK,parseMainnetTonAccount,parseTonAccount,parseTonAddress,validateTonBoc,TON_TESTNET_NETWORK,TON_MAX_NANOTON} from './ton-domain.mjs';
import {normalizeExternalBoc,inspectTransaction} from './ton-codec-0.63.1.mjs';
import {verifyTonNativeReceipt,verifyMainnetTonNativeReceipt} from './ton-reconciliation.mjs';

const requiredFeatures=Object.freeze({sendTransaction:Object.freeze({minMessages:1})});
const safeName=value=>typeof value==='string'&&value.length>0&&value.length<=100&&!/[\u0000-\u001f\u007f]/.test(value)?value:'Wallet';
const httpsUrl=(value,allowHash=false)=>{const u=new URL(value);if(u.protocol!=='https:'||u.username||u.password||(!allowHash&&u.hash))throw new Error('Unsupported wallet link.');return u;};
const sdkLoads=new WeakMap();
const keys=(value,expected)=>value&&typeof value==='object'&&!Array.isArray(value)&&[Object.prototype,null].includes(Object.getPrototypeOf(value))&&Reflect.ownKeys(value).length===expected.length&&expected.every(key=>{const d=Object.getOwnPropertyDescriptor(value,key);return d&&'value' in d&&d.enumerable;});
async function boundedJson(response,limit){
  if(!response.ok||response.headers.get('content-type')?.split(';')[0].trim().toLowerCase()!=='application/json')throw new Error('TON data is unavailable. The operation remains unconfirmed.');
  const length=response.headers.get('content-length');if(length&&(!/^\d+$/.test(length)||Number(length)>limit))throw new Error('TON data exceeded supported limits.');
  const reader=response.body?.getReader();if(!reader)throw new Error('TON data is unavailable.');let size=0;const chunks=[];
  try{for(;;){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>limit)throw new Error('TON data exceeded supported limits.');chunks.push(value);}}
  catch(error){await reader.cancel().catch(()=>{});throw error;}
  const bytes=new Uint8Array(size);let offset=0;for(const value of chunks){bytes.set(value,offset);offset+=value.byteLength;}
  try{return JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes));}catch{throw new Error('TON data is malformed.');}
}

/** Official SDK is loaded only after the user requests connection facilities. */
export function loadTonSdk(doc=globalThis.document,scope=globalThis){
  if(sdkLoads.has(doc))return sdkLoads.get(doc);
  const load=new Promise((resolve,reject)=>{
    const script=doc.createElement('script');
    script.src=TON_SDK.url;script.integrity=TON_SDK.integrity;
    script.crossOrigin='anonymous';script.referrerPolicy='no-referrer';script.async=true;
    const timer=setTimeout(()=>{script.remove();reject(new Error('The wallet SDK did not load. No connection or transfer was requested.'));},15000);
    script.onload=()=>{clearTimeout(timer);if(typeof scope.TonConnectSDK?.TonConnect==='function')resolve(scope.TonConnectSDK);else reject(new Error('The reviewed wallet SDK is unavailable.'));};
    script.onerror=()=>{clearTimeout(timer);script.remove();reject(new Error('The wallet SDK could not be verified or loaded.'));};
    doc.head.append(script);
  });
  sdkLoads.set(doc,load);
  void load.catch(()=>{if(sdkLoads.get(doc)===load)sdkLoads.delete(doc);});
  return load;
}

/** Transport session keys are ephemeral SDK data, never spending keys or seeds. */
export function memoryTonStorage(){
  const values=new Map();
  return {async getItem(key){return values.get(key)??null;},async setItem(key,value){values.set(key,value);},async removeItem(key){values.delete(key);}};
}

function connectPort(network,parseTonAccount,verifyTonNativeReceipt){
  const main=network===TON_MAINNET_NETWORK,label=main?'TON mainnet':'TON testnet',api=main?'/api/ton/mainnet':'/api/ton/testnet';
  return class TonConnectPort{
    #sdk;#connector;#listeners=new Set();#wallets=new Map();#fetch;#account=null;#closed=false;#off;#connection=null;#onLink;#now;#disconnecting=null;
    constructor(sdk,{origin='https://wallet.yldx.ai',fetchImpl=globalThis.fetch,onLink=()=>{},now=()=>Date.now()}={}){
      if(typeof sdk?.TonConnect!=='function'||typeof sdk.checkRequiredWalletFeatures!=='function')throw new Error('The reviewed wallet SDK is unavailable.');
      const base=httpsUrl(origin);if((main&&base.origin!=='https://wallet.yldx.ai')||base.pathname!=='/'||base.search)throw new Error('Invalid application origin.');
      this.#sdk=sdk;this.#fetch=(...args)=>fetchImpl(...args);this.#onLink=onLink;this.#now=now;
      this.#connector=new sdk.TonConnect({manifestUrl:new URL(main?'/tonconnect-mainnet.json':'/tonconnect-manifest.json',base).href,storage:memoryTonStorage(),analytics:{mode:'off'},walletsListSource:TON_SDK.walletsListSource,walletsRequiredFeatures:requiredFeatures});
      this.#connector.setConnectionNetwork(network);
      this.#off=this.#connector.onStatusChange(wallet=>this.#status(wallet),()=>this.#statusError());
      // Deliberately no restoreConnection, ton_proof, Telegram identity or analytics.
    }
    get account(){return this.#account?{...this.#account}:null;}
    subscribe(fn){this.#listeners.add(fn);return()=>this.#listeners.delete(fn);}
    #notify(){for(const fn of this.#listeners)fn(this.account);}
    #finish(error){const p=this.#connection;if(!p)return;this.#connection=null;clearTimeout(p.timer);this.#onLink(null);if(error)p.reject(error);else p.resolve(this.account);}
    #status(wallet){
      if(this.#closed)return;
      try{
        if(wallet){
          if(this.#disconnecting||!this.#connection&&!this.#account)throw new Error('A previous connection was cancelled.');
          if(!this.#sdk.checkRequiredWalletFeatures(wallet.device?.features??[],requiredFeatures))throw new Error('This wallet cannot review the supported transfer.');
          this.#account=parseTonAccount(wallet.account);
        }else this.#account=null;
        this.#notify();
        if(wallet)this.#finish();
      }catch{this.#account=null;this.#notify();this.#finish(new Error('Select a wallet on ' + label + ' with transaction support. No transfer was requested.'));void this.#closeConnection().catch(()=>{});}
    }
    #statusError(){this.#account=null;this.#notify();this.#finish(new Error('The wallet connection was not approved or did not match ' + label + '.'));}
    async listWallets(){
      if(this.#closed)throw new Error('Wallet transport closed.');
      const wallets=await this.#connector.getWallets();
      if(!Array.isArray(wallets)||wallets.length>300)throw new Error('The official wallet registry is unavailable.');
      const next=new Map(),rows=[];
      for(let i=0;i<wallets.length;i++){
        const w=wallets[i],key=String(i),name=safeName(w?.name);let available=false,reason='Unavailable on this device',source=null;
        try{
          if(typeof w?.jsBridgeKey==='string'&&(w.injected===true||w.embedded===true))source={jsBridgeKey:w.jsBridgeKey};
          else if(typeof w?.bridgeUrl==='string'&&typeof w.universalLink==='string'){
            const bridge=httpsUrl(w.bridgeUrl);httpsUrl(w.universalLink,true);
            if(!TON_BRIDGE_ORIGINS.includes(bridge.origin))throw new Error('This registry bridge needs a security-policy update.');
            source={bridgeUrl:w.bridgeUrl,universalLink:w.universalLink};
          }
          if(source){available=this.#sdk.checkRequiredWalletFeatures(w.features??[],requiredFeatures);reason=available?'':'Unsupported transaction capability';}
        }catch{reason='Connection unavailable; registry transport needs review';}
        // Keep every registry entry visible; never prefer or silently remove wallets.
        next.set(key,{name,source,available});rows.push(Object.freeze({key,name,available,reason}));
      }
      this.#wallets=next;return rows;
    }
    connect(key){
      if(this.#closed||this.#connection||this.#disconnecting||this.#account)throw new Error('A wallet connection is already open, disconnecting or unavailable.');
      const selected=this.#wallets.get(key);if(!selected?.available||!selected.source)throw new Error('Choose an available wallet from the official registry.');
      return new Promise((resolve,reject)=>{
        this.#connection={resolve,reject,timer:setTimeout(()=>this.#finish(new Error('Connection timed out. Check the selected wallet before reconnecting.')),90000)};
        try{
          this.#connector.setConnectionNetwork(network);
          const link=this.#connector.connect(selected.source,{openingDeadlineMS:12000});
          if(link!==undefined){const u=httpsUrl(link,true);
              if(main&&(!selected.source.universalLink||u.origin!==httpsUrl(selected.source.universalLink,true).origin||u.pathname!==httpsUrl(selected.source.universalLink,true).pathname))throw new Error('Invalid wallet link.');
              this.#onLink({url:u.href,name:selected.name});}
        }catch{this.#finish(new Error('The selected wallet could not open this TON connection.'));}
      });
    }
    async disconnect(){
      this.#account=null;this.#notify();this.#finish(new Error('Connection cancelled.'));
      await this.#closeConnection();
    }
    #closeConnection(){
      if(this.#disconnecting)return this.#disconnecting;
      const operation=Promise.resolve().then(()=>this.#connector.disconnect());
      this.#disconnecting=operation.finally(()=>{this.#disconnecting=null;});return this.#disconnecting;
    }
    async readBalance(raw){
      const account=parseTonAddress(raw,{allowRaw:true});
      if(account.raw!==this.#account?.address)throw new Error('Wallet account changed.');
      const r=await this.#fetch(api+'/balance?address='+encodeURIComponent(account.raw),{method:'GET',credentials:'omit',cache:'no-store',redirect:'error',signal:AbortSignal.timeout(12000)});
      const value=await boundedJson(r,4096);
      if(!keys(value,['network','address','nanoTon'])||value.network!==network||value.address!==account.raw||typeof value.nanoTon!=='string'||!/^(0|[1-9][0-9]{0,19})$/.test(value.nanoTon)||BigInt(value.nanoTon)>TON_MAX_NANOTON||account.raw!==this.#account?.address)throw new Error('TON balance did not match the connected account.');
      const observedAt=this.#now();if(!Number.isSafeInteger(observedAt)||observedAt<0)throw new Error('A valid observation clock is unavailable.');
      return {units:BigInt(value.nanoTon),observedAt};
    }
    async sendTransaction(request){
      if(this.#closed||!keys(request,['network','from','validUntil','messages'])||request.network!==network||request.from!==this.#account?.address)throw new Error('Wallet context changed.');
      const time=Math.floor(this.#now()/1000);
      if(!Number.isSafeInteger(time)||time<0||!Array.isArray(request.messages)||request.messages.length!==1||Reflect.ownKeys(request.messages).length!==2||!('value' in Object.getOwnPropertyDescriptor(request.messages,'0')))throw new Error('Unsupported TON transfer request.');
      const message=request.messages[0];
      if(!keys(message,['address','amount'])||!Number.isSafeInteger(request.validUntil)||request.validUntil<=time||request.validUntil>time+60||typeof message.amount!=='string'||!/^[1-9][0-9]{0,19}$/.test(message.amount)||BigInt(message.amount)>TON_MAX_NANOTON)throw new Error('Unsupported TON transfer request.');
      const to=parseTonAddress(message.address);
      if(to.testOnly!==(network===TON_TESTNET_NETWORK)||to.bounceable||to.raw===request.from)throw new Error('Use a different, non-bounceable recipient.');
      const safe={network,from:this.#account.address,validUntil:request.validUntil,messages:[{address:to.friendly,amount:message.amount}]};
      const result=await this.#connector.sendTransaction(safe);
      validateTonBoc(result?.boc);
      // The returned signed message is not a transaction hash or proof of receipt.
      return {boc:result.boc};
    }
    messageIdentity(boc,request){
      validateTonBoc(boc);const identity=normalizeExternalBoc(boc);
      if(request?.network!==network||identity.destination!==request.from||! /^[0-9a-f]{64}$/.test(identity.messageHash))throw new Error('The wallet response did not match the selected sender.');
      return identity.messageHash;
    }
    async reconcile(record){
      if(this.#closed||record?.network!==network||record.owner!==this.#account?.address||typeof record.messageHash!=='string'||! /^[0-9a-f]{64}$/.test(record.messageHash))throw new Error('Connect the original ' + label + ' wallet before reconciliation.');
      const response=await this.#fetch(api+'/trace?messageHash='+record.messageHash,{method:'GET',credentials:'omit',cache:'no-store',redirect:'error',signal:AbortSignal.timeout(19000)});
      const observation=await boundedJson(response,1024*1024);
      if(record.owner!==this.#account?.address)throw new Error('Wallet account changed.');
      return verifyTonNativeReceipt({record,observation,codec:{inspectTransaction}});
    }
    isUserRejected(error){return typeof this.#sdk.UserRejectsError==='function'&&error instanceof this.#sdk.UserRejectsError;}
    dispose(){if(this.#closed)return;this.#closed=true;this.#account=null;this.#finish(new Error('Wallet view closed.'));this.#off?.();this.#listeners.clear();this.#connector.pauseConnection?.();}
  }
}
export const TonConnectPort=connectPort(TON_TESTNET_NETWORK,parseTonAccount,verifyTonNativeReceipt);
export const MainnetTonConnectPort=connectPort(TON_MAINNET_NETWORK,parseMainnetTonAccount,verifyMainnetTonNativeReceipt);
