// SPDX-License-Identifier: Apache-2.0
// One isolated static host, bounded public reads and an explicitly gated native-ETH signed-byte relay.
import {createServer} from 'node:http';
import {readFile,lstat} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
import {WEB_STATIC_ASSETS,assertWebStaticTree} from './static-assets.mjs';
import {TON_SDK,TON_BRIDGE_ORIGINS} from '../web/ton-config.mjs';
import {createTonReadProxy,tonReadRequest,TonReadError} from './ton-read-proxy.mjs';
import {createVpnPublicProxy,vpnPublicReadRequest,VpnPublicReadError} from './vpn-public-proxy.mjs';
import {createCardsPublicProxy,cardsPublicReadRequest,CardsPublicReadError} from './cards-public-proxy.mjs';
import {createTonJettonsProxy,tonJettonsReadRequest,TonJettonsReadError} from './ton-jettons-proxy.mjs';
import {createTonTransactionsProxy,tonTransactionsReadRequest,TonTransactionsReadError} from './ton-transactions-proxy.mjs';
import {createCardPreorderPublicProxy,cardPreorderPublicReadRequest,CardPreorderPublicReadError} from './card-preorder-public-proxy.mjs';
import {createEsimCataloguePublicProxy,esimCataloguePublicReadRequest,EsimCataloguePublicReadError} from './esim-catalogue-public-proxy.mjs';
import {createAssetPricesProxy,assetPriceReadRequest,AssetPricesError} from './asset-prices-proxy.mjs';
import {createEthereumTransferProxy,TransferProxyError} from './ethereum-transfer-proxy.mjs';
import {strictTransferJson} from '../web/ethereum-transfer-values.mjs';
export const CSP="default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; connect-src 'none'; font-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'";
export const WATCH_CSP=CSP.replace("connect-src 'none'","connect-src 'self'");
export const TRANSFER_CSP=WATCH_CSP.replace("frame-ancestors 'none'","frame-ancestors https://web.telegram.org");
export const MINIAPP_CSP=WATCH_CSP.replace("script-src 'self'","script-src 'self' https://telegram.org/js/telegram-web-app.js").replace("frame-ancestors 'none'","frame-ancestors https://web.telegram.org");
export const SERVICES_CSP=CSP.replace("frame-ancestors 'none'","frame-ancestors https://web.telegram.org");
export const TON_CSP=MINIAPP_CSP.replace("script-src 'self'","script-src 'self' "+TON_SDK.url).replace("connect-src 'self'","connect-src 'self' https://raw.githubusercontent.com https://config.ton.org "+TON_BRIDGE_ORIGINS.join(' '));
export const APP_CSP=TON_CSP.replace(' https://telegram.org/js/telegram-web-app.js','').replace('frame-ancestors https://web.telegram.org',"frame-ancestors 'none'");
const ADDRESS=/^0x[0-9a-fA-F]{40}$/;
const TAG=/^0x(?:0|[1-9a-fA-F][0-9a-fA-F]{0,15})$/;
const ZERO=/^0x0{40}$/i;
const ASSETS=new Set(WEB_STATIC_ASSETS);
const NETWORKS=Object.freeze({
  base:{id:8453,rpc:'https://mainnet.base.org',indexer:'https://base.blockscout.com',factory:'0x8909dc15e40173ff4699343b6eb8132c65e18ec6'},
  ethereum:{id:1,rpc:'https://ethereum-rpc.publicnode.com',indexer:'https://api.routescan.io',factory:'0x5c69bee701ef814a2b6a3edd4b1652cb9cc5aa6f'},
  sepolia:{id:11155111,rpc:'https://ethereum-sepolia-rpc.publicnode.com',indexer:'https://eth-sepolia.blockscout.com',factory:'0xf62c03e08ada871a0beb309762e260a7a6a880e6'},
});
const TYPES={html:'text/html; charset=utf-8',css:'text/css; charset=utf-8',svg:'image/svg+xml',mjs:'text/javascript; charset=utf-8',json:'application/json; charset=utf-8',txt:'text/plain; charset=utf-8',png:'image/png',webp:'image/webp'};
class HttpError extends Error{constructor(status,message){super(message);this.status=status;}}
const invalid=()=>{throw new HttpError(400,'Unsupported public read.');};
const address=x=>{if(typeof x!=='string'||!ADDRESS.test(x)||ZERO.test(x))invalid();return x.toLowerCase();};
function exactKeys(value,keys){return value&&typeof value==='object'&&!Array.isArray(value)&&Object.keys(value).sort().join(',')===[...keys].sort().join(',');}
export function validateRpc(value,key){
  const n=NETWORKS[key];if(!n||!exactKeys(value,['jsonrpc','id','method','params'])||value.jsonrpc!=='2.0'||!Number.isSafeInteger(value.id)||value.id<1||value.id>1000000000||!Array.isArray(value.params))invalid();
  const p=value.params;
  switch(value.method){
    case 'eth_chainId':case 'eth_blockNumber':if(p.length)invalid();break;
    case 'eth_getBlockByNumber':if(p.length!==2||typeof p[0]!=='string'||!TAG.test(p[0])||p[1]!==false)invalid();break;
    case 'eth_getBalance':case 'eth_getCode':if(p.length!==2||typeof p[1]!=='string'||!TAG.test(p[1]))invalid();address(p[0]);break;
    case 'eth_call':{
      if(p.length!==2||!exactKeys(p[0],['to','data'])||typeof p[1]!=='string'||!TAG.test(p[1]))invalid();const to=address(p[0].to),data=p[0].data;
      if(typeof data!=='string')invalid();
      if(/^0x(?:313ce567|18160ddd|c45a0155|0dfe1681|d21220a7|0902f1ac)$/.test(data))break;
      if(/^0x70a082310{24}[0-9a-fA-F]{40}$/.test(data)){address('0x'+data.slice(-40));break;}
      if(/^0xe6a439050{24}[0-9a-fA-F]{40}0{24}[0-9a-fA-F]{40}$/.test(data)&&to===n.factory){address('0x'+data.slice(34,74));address('0x'+data.slice(-40));break;}
      invalid();break;
    }
    default:invalid();
  }
  return value;
}
function query(url,allowed){if([...url.searchParams.keys()].some(k=>!allowed.includes(k))||allowed.some(k=>url.searchParams.getAll(k).length>1))invalid();}
export function indexerUrl(key,kind,owner,rawCursor){
  const n=NETWORKS[key];if(!n||!['tokens','transactions'].includes(kind))invalid();owner=address(owner);
  if(rawCursor!==null&&(typeof rawCursor!=='string'||rawCursor.length<1||rawCursor.length>3000))invalid();
  if(key==='ethereum'){
    const resource=kind==='tokens'?'erc20-holdings':'transactions',u=new URL(n.indexer+'/v2/network/mainnet/evm/1/address/'+owner+'/'+resource);u.searchParams.set('limit','50');
    if(rawCursor){if(!/^[A-Za-z0-9_+=/.-]{1,3000}$/.test(rawCursor))invalid();u.searchParams.set('next',rawCursor);}return u;
  }
  const u=new URL(n.indexer+'/api/v2/addresses/'+owner+'/'+(kind==='tokens'?'tokens':'transactions'));if(kind==='tokens')u.searchParams.set('type','ERC-20');
  if(rawCursor){
    let c;try{c=JSON.parse(rawCursor);}catch{invalid();}
    const allowed=new Set(['block_number','index','items_count','value','fee','hash','inserted_at','fiat_value','id','is_name_null','name']);
    if(!c||typeof c!=='object'||Array.isArray(c)||Object.keys(c).length>10||Object.keys(c).some(k=>!allowed.has(k)))invalid();
    for(const [k,v] of Object.entries(c)){
      if(v===null){u.searchParams.set(k,'');continue;}
      if(typeof v==='number'){if(!Number.isSafeInteger(v)||v<0)invalid();}
      else if(typeof v==='boolean'){if(k!=='is_name_null')invalid();}
      else if(typeof v!=='string'||v.length>256||/[\u0000-\u001f\u007f]/.test(v))invalid();
      if(k==='hash'&&!/^0x[0-9a-fA-F]{64}$/.test(v))invalid();u.searchParams.set(k,String(v));
    }
  }
  return u;
}
async function jsonBody(stream,limit){let size=0;const parts=[];for await(const part of stream){size+=part.length;if(size>limit)throw new HttpError(413,'Request exceeds supported limits.');parts.push(part);}try{return JSON.parse(Buffer.concat(parts).toString('utf8'));}catch{throw new HttpError(400,'Invalid JSON.');}}
async function upstreamJson(fetchImpl,url,options,limit,signal,parsedResult=false){
  const response=await fetchImpl(url,{...options,signal,redirect:'error',credentials:'omit',headers:{Accept:'application/json',...(options.method==='POST'?{'Content-Type':'application/json'}:{})}});
  if(response.status===429)throw new HttpError(429,'The public data service is busy. Try again later.');
  if(!response.ok)throw new HttpError(502,'The public data provider is unavailable.');
  if(!response.headers.get('content-type')?.toLowerCase().includes('application/json'))throw new HttpError(502,'The public data provider is unavailable.');
  const length=response.headers.get('content-length');if(length&&(!/^\d+$/.test(length)||Number(length)>limit))throw new HttpError(502,'Provider response exceeds supported limits.');
  const reader=response.body?.getReader();if(!reader)throw new HttpError(502,'Provider response is unavailable.');let size=0;const parts=[];
  try{for(;;){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>limit)throw new HttpError(502,'Provider response exceeds supported limits.');parts.push(Buffer.from(value));}}catch(e){await reader.cancel().catch(()=>{});throw e;}
  const bytes=Buffer.concat(parts);let parsed;try{parsed=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes));}catch{throw new HttpError(502,'Provider response is malformed.');}return parsedResult?parsed:bytes;
}
// Keep only the supported provider rows in one bounded cache. Never forward the full feed.
export function normalizeYieldFeed(payload){
  if(payload?.status!=='success'||!Array.isArray(payload.data)||payload.data.length>50000)throw new HttpError(502,'Unsupported provider pool response.');
  const rows=[];
  for(const p of payload.data){
    if(p?.project!=='uniswap-v2'||!['Ethereum','Base'].includes(p.chain)||!Array.isArray(p.underlyingTokens)||p.underlyingTokens.length!==2)continue;
    if(!p.underlyingTokens.every(t=>typeof t==='string'&&ADDRESS.test(t)&&!ZERO.test(t)))continue;
    const tokens=p.underlyingTokens.map(t=>t.toLowerCase()).sort();if(tokens[0]===tokens[1])continue;
    // Invalid APY/id remains a matching unusable row, so it cannot hide an ambiguity.
    rows.push({pool:typeof p.pool==='string'&&/^[a-f0-9-]{36}$/.test(p.pool)?p.pool:null,chain:p.chain,project:'uniswap-v2',underlyingTokens:tokens,apy:typeof p.apy==='number'&&Number.isFinite(p.apy)&&p.apy>=0&&p.apy<=100000?p.apy:null});
    if(rows.length>5000)throw new HttpError(502,'Supported pool cache exceeds limits.');
  }
  return rows;
}
function yieldQuery(url){
  query(url,['network','token0','token1']);const key=url.searchParams.get('network');if(!['base','ethereum'].includes(key))invalid();
  const token0=address(url.searchParams.get('token0')),token1=address(url.searchParams.get('token1'));if(token0>=token1)invalid();
  return {chain:key==='base'?'Base':'Ethereum',token0,token1};
}
export function projectYieldRows(cache,target,timestamp){
  const matches=cache.rows.filter(p=>p.chain===target.chain&&p.underlyingTokens[0]===target.token0&&p.underlyingTokens[1]===target.token1);
  return Buffer.from(JSON.stringify({status:'success',data:matches.slice(0,2),ambiguous:matches.length>1,providerFetchedAt:new Date(cache.at).toISOString(),cacheAgeSeconds:Math.max(0,Math.floor((timestamp-cache.at)/1000))}));
}
export async function createWalletWebServer({distRoot=process.env.WALLET_DIST||fileURLToPath(new URL('../dist/',import.meta.url)),fetchImpl=globalThis.fetch,publicOrigin=process.env.WALLET_PUBLIC_ORIGIN||'https://wallet.yldx.ai',timeoutMs=12000,maxActive=8,requestsPerMinute=240,now=()=>Date.now(),ethereumSendEnabled=process.env.WALLET_ETHEREUM_SEND_ENABLED==='true'}={}){
  if(typeof ethereumSendEnabled!=='boolean')throw new Error('Invalid Ethereum transfer configuration.');
  const ethereumTransfer=createEthereumTransferProxy({fetchImpl,enabled:ethereumSendEnabled});
  const releaseBytes=await readFile(path.join(distRoot,'release.json')),release=JSON.parse(releaseBytes);
  if(!Array.isArray(release.files)||release.files.length!==ASSETS.size||new Set(release.files.map(f=>f.path)).size!==ASSETS.size||release.files.some(f=>!ASSETS.has(f.path)))throw new Error('Unexpected static release membership.');
  const files=new Map([['release.json',releaseBytes]]);
  await assertWebStaticTree(distRoot);
  for(const entry of release.files){const p=path.join(distRoot,entry.path),stat=await lstat(p);if(!stat.isFile()||stat.isSymbolicLink()||stat.size>(entry.path==='service-icons-3d.png'?2:1)*1024*1024)throw new Error('Unsafe static release file.');const bytes=await readFile(p);if(bytes.length!==entry.bytes||createHash('sha256').update(bytes).digest('hex')!==entry.sha256)throw new Error('Static release identity mismatch.');files.set(entry.path,bytes);}
  // All TON Center ports share the anonymous upstream budget. Cached reads do
  // not spend it, and rapid balance/token/history reads remain retryable rather than
  // being silently forwarded as two requests per second.
  let toncenterAt=-Infinity;
  const tonFetch=(url,options)=>{
    if(['toncenter.com','testnet.toncenter.com'].includes(new URL(url).hostname)){
      const time=now();if(time-toncenterAt<1100)return Promise.resolve(new Response('{}',{status:429,headers:{'Content-Type':'application/json'}}));toncenterAt=time;
    }
    return fetchImpl(url,options);
  };
  const releaseSha256=createHash('sha256').update(releaseBytes).digest('hex'),clients=new Map(),tonRead=createTonReadProxy({fetchImpl:tonFetch,now}),jettonsRead=createTonJettonsProxy({fetchImpl:tonFetch,now}),transactionsRead=createTonTransactionsProxy({fetchImpl:tonFetch,now}),vpnRead=createVpnPublicProxy({fetchImpl,now}),cardsRead=createCardsPublicProxy({fetchImpl,now}),preordersRead=createCardPreorderPublicProxy({fetchImpl,now}),esimRead=createEsimCataloguePublicProxy({fetchImpl,now}),pricesRead=createAssetPricesProxy({fetchImpl,now});let active=0,yieldActive=false,yieldCache=null;
  const server=createServer(async(req,res)=>{
    const closeAbort=new AbortController();req.once('aborted',()=>closeAbort.abort());res.once('close',()=>{if(!res.writableEnded)closeAbort.abort();});
    function send(status,bytes,type='application/json; charset=utf-8'){res.statusCode=status;res.setHeader('Content-Type',type);res.setHeader('Content-Length',bytes.length);res.end(req.method==='HEAD'?undefined:bytes);}
    try{
      const url=new URL(req.url,'http://localhost');
      res.setHeader('Content-Security-Policy',['/ton-wallet.html','/miniapp.html'].includes(url.pathname)?TON_CSP:['/','/index.html'].includes(url.pathname)?APP_CSP:url.pathname==='/wallet-vault.html'?SERVICES_CSP:url.pathname==='/services.html'?SERVICES_CSP:url.pathname==='/portfolio.html'?MINIAPP_CSP:url.pathname==='/ethereum-transfer.html'?TRANSFER_CSP:url.pathname==='/explorer.html'?WATCH_CSP:CSP);res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('Referrer-Policy','no-referrer');res.setHeader('Permissions-Policy','camera=(), microphone=(), geolocation=(), payment=(), usb=()');res.setHeader('Cross-Origin-Opener-Policy','same-origin');res.setHeader('Cache-Control','no-store');
      if(url.pathname==='/healthz'){
        if(!['GET','HEAD'].includes(req.method))throw new HttpError(405,'Method not allowed.');query(url,[]);send(200,Buffer.from(JSON.stringify({product:release.product,version:release.version,releaseSha256,ethereumSendEnabled,mode:'public-address-observation-and-local-Ethereum-wallet; indicative USD covered-asset estimates, never a complete wallet balance; separate external-wallet test workspaces; native ETH Ethereum transfer relay explicitly gated by ethereumSendEnabled; vault secret document stays network-free; no other local multichain/token signing or commercial checkout; private account/provider runtimes remain separate'})));return;
      }
      if(!url.pathname.startsWith('/api/')){
        if(!['GET','HEAD'].includes(req.method))throw new HttpError(405,'Method not allowed.');const name=url.pathname==='/'?'index.html':url.pathname.slice(1);if(!files.has(name))throw new HttpError(404,'Not found.');
        if(['miniapp.html','portfolio.html','ton-wallet.html'].includes(name)){query(url,['tgWebAppStartParam']);const start=url.searchParams.get('tgWebAppStartParam');if(start!==null&&!/^[A-Za-z0-9_-]{1,512}$/.test(start))throw new HttpError(400,'Unsupported launch parameter.');}
        else if(url.search)throw new HttpError(404,'Not found.');
        if(['tonconnect-manifest.json','tonconnect-mainnet.json','ton-icon-180.png'].includes(name))res.setHeader('Access-Control-Allow-Origin','*');
        send(200,files.get(name),TYPES[name.split('.').pop()]);return;
      }
      if(req.headers.origin&&req.headers.origin!==publicOrigin||req.headers['sec-fetch-site']==='cross-site')throw new HttpError(403,'Same-origin requests only.');
      const timestamp=now(),client=req.socket.remoteAddress||'unknown';for(const [k,v]of clients)if(timestamp-v.start>=60000)clients.delete(k);
      let bucket=clients.get(client);if(!bucket){if(clients.size>=512)throw new HttpError(429,'The read service is busy. Try again later.');bucket={start:timestamp,count:0};clients.set(client,bucket);}if(++bucket.count>requestsPerMinute||active>=maxActive)throw new HttpError(429,'The read service is busy. Try again later.');
      if(url.pathname==='/api/ethereum-transfer/capabilities'){
        if(req.method!=='GET')throw new HttpError(405,'Method not allowed.');query(url,[]);
        send(200,Buffer.from(JSON.stringify({schema:'yldx.ethereum-transfer-capabilities.v1',chainId:1,asset:'ETH',sendEnabled:ethereumSendEnabled})));return;
      }
      if(url.pathname==='/api/ethereum-transfer/rpc'){
        if(req.method!=='POST')throw new HttpError(405,'Method not allowed.');query(url,[]);
        if(req.headers.origin!==publicOrigin||req.headers['sec-fetch-site']&&req.headers['sec-fetch-site']!=='same-origin')throw new HttpError(403,'Same-origin requests only.');
        if(req.headers['content-type']?.split(';')[0]!=='application/json')throw new HttpError(415,'JSON requests only.');
        const length=req.headers['content-length'];if(length&&(!/^\d+$/.test(length)||Number(length)>4096))throw new HttpError(413,'Request exceeds supported limits.');
        let body;try{let size=0;const parts=[];for await(const p of req){size+=p.length;if(size>4096)throw 0;parts.push(p);}body=strictTransferJson(new TextDecoder('utf-8',{fatal:true}).decode(Buffer.concat(parts)),4096);}catch{throw new HttpError(400,'Invalid transfer request.');}
        if(active>=maxActive)throw new HttpError(429,'Transfer service is busy.');
        active++;try{const result=await ethereumTransfer(body,AbortSignal.any([closeAbort.signal,AbortSignal.timeout(timeoutMs)]));if(!res.destroyed)send(200,Buffer.from(JSON.stringify(result)));}finally{active--;}return;
      }
      if(url.pathname==='/api/prices/current'){
        const request=assetPriceReadRequest(url,req.method);
        active++;try{const data=await pricesRead(request,AbortSignal.any([closeAbort.signal,AbortSignal.timeout(9000)]));if(!res.destroyed)send(200,Buffer.from(JSON.stringify(data)));}finally{active--;}return;
      }
      if(url.pathname.startsWith('/api/esim/')){
        const request=esimCataloguePublicReadRequest(url,req.method);
        active++;try{const data=await esimRead(request,AbortSignal.any([closeAbort.signal,AbortSignal.timeout(15500)]));if(!res.destroyed)send(200,Buffer.from(JSON.stringify(data)));}finally{active--;}return;
      }
      if(url.pathname==='/api/cards/preorders/sale'){
        const request=cardPreorderPublicReadRequest(url,req.method);
        active++;try{const data=await preordersRead(request,AbortSignal.any([closeAbort.signal,AbortSignal.timeout(8500)]));if(!res.destroyed)send(200,Buffer.from(JSON.stringify(data)));}finally{active--;}return;
      }
      if(url.pathname.startsWith('/api/cards/')){
        const request=cardsPublicReadRequest(url,req.method);
        active++;try{const data=await cardsRead(request,AbortSignal.any([closeAbort.signal,AbortSignal.timeout(12500)]));if(!res.destroyed)send(200,Buffer.from(JSON.stringify(data)));}finally{active--;}return;
      }
      if(url.pathname.startsWith('/api/vpn/')){
        const request=vpnPublicReadRequest(url,req.method);
        active++;try{const data=await vpnRead(request,AbortSignal.any([closeAbort.signal,AbortSignal.timeout(8500)]));if(!res.destroyed)send(200,Buffer.from(JSON.stringify(data)));}finally{active--;}return;
      }
      if(url.pathname==='/api/ton/mainnet/transactions'){
        const request=tonTransactionsReadRequest(url,req.method);
        active++;try{const data=await transactionsRead(request,AbortSignal.any([closeAbort.signal,AbortSignal.timeout(8500)]));if(!res.destroyed)send(200,Buffer.from(JSON.stringify(data)));}finally{active--;}return;
      }
      if(url.pathname==='/api/ton/mainnet/jettons'){
        const request=tonJettonsReadRequest(url,req.method);
        active++;try{const data=await jettonsRead(request,AbortSignal.any([closeAbort.signal,AbortSignal.timeout(8500)]));if(!res.destroyed)send(200,Buffer.from(JSON.stringify(data)));}finally{active--;}return;
      }
      if(url.pathname.startsWith('/api/ton/')){
        if(req.method!=='GET')throw new HttpError(405,'Method not allowed.');const request=tonReadRequest(url);
        active++;try{const data=await tonRead(request,AbortSignal.any([closeAbort.signal,AbortSignal.timeout(['trace','mainnet-trace'].includes(request.kind)?18000:timeoutMs)]));if(!res.destroyed)send(200,Buffer.from(JSON.stringify(data)));}finally{active--;}return;
      }
      const match=/^\/api\/watch\/(base|ethereum|sepolia)\/(rpc|tokens|transactions)$/.exec(url.pathname);let upstream,options={method:'GET'},limit=1024*1024,isYield=false,yieldTarget=null;
      if(url.pathname==='/api/watch/yields'){
        if(req.method!=='GET')throw new HttpError(405,'Method not allowed.');yieldTarget=yieldQuery(url);
        if(yieldCache&&timestamp-yieldCache.at<300000){send(200,projectYieldRows(yieldCache,yieldTarget,timestamp));return;}
        if(yieldActive)throw new HttpError(429,'A pool data request is already in progress. Try again later.');
        isYield=true;upstream=new URL('https://yields.llama.fi/pools');limit=16*1024*1024;
      }else if(match){
        const [,key,kind]=match;
        if(kind==='rpc'){
          if(req.method!=='POST')throw new HttpError(405,'Method not allowed.');query(url,[]);
          if(req.headers['content-type']?.split(';')[0]!=='application/json')throw new HttpError(415,'JSON requests only.');
          const rawLength=req.headers['content-length'];if(rawLength&&(!/^\d+$/.test(rawLength)||Number(rawLength)>4096))throw new HttpError(413,'Request exceeds supported limits.');
          const body=validateRpc(await jsonBody(req,4096),key);upstream=new URL(NETWORKS[key].rpc);options={method:'POST',body:JSON.stringify(body)};limit=131072;
        }else{
          if(req.method!=='GET')throw new HttpError(405,'Method not allowed.');query(url,['address','cursor']);upstream=indexerUrl(key,kind,url.searchParams.get('address'),url.searchParams.get('cursor'));
        }
      }else throw new HttpError(404,'Not found.');
      // Recheck after the asynchronous request-body read, then reserve synchronously.
      if(active>=maxActive)throw new HttpError(429,'The read service is busy. Try again later.');
      active++;if(isYield)yieldActive=true;try{
        const signal=AbortSignal.any([closeAbort.signal,AbortSignal.timeout(timeoutMs)]);
        if(isYield){const payload=await upstreamJson(fetchImpl,upstream,options,limit,signal,true);yieldCache={rows:normalizeYieldFeed(payload),at:now()};if(!res.destroyed)send(200,projectYieldRows(yieldCache,yieldTarget,now()));}
        else{const bytes=await upstreamJson(fetchImpl,upstream,options,limit,signal);if(!res.destroyed)send(200,bytes);}
      }finally{active--;if(isYield)yieldActive=false;}
    }catch(e){const known=e instanceof HttpError||e instanceof TonReadError||e instanceof VpnPublicReadError||e instanceof CardsPublicReadError||e instanceof TonJettonsReadError||e instanceof TonTransactionsReadError||e instanceof CardPreorderPublicReadError||e instanceof EsimCataloguePublicReadError||e instanceof AssetPricesError||e instanceof TransferProxyError;if(!res.destroyed&&!res.headersSent)send(known?e.status:502,Buffer.from(JSON.stringify({error:known?e.message:'The public data request could not complete. Try again later.'})));else if(!res.destroyed)res.end();}
  });
  server.requestTimeout=20000;server.headersTimeout=10000;server.maxHeadersCount=32;server.keepAliveTimeout=5000;server.maxConnections=128;server.maxRequestsPerSocket=64;return server;
}
if(process.argv[1]&&fileURLToPath(import.meta.url)===path.resolve(process.argv[1])){
  const port=Number(process.env.PORT||8080),host=process.env.HOST||'0.0.0.0';if(!Number.isInteger(port)||port<1||port>65535)throw new Error('Invalid listen port.');
  const server=await createWalletWebServer();server.listen(port,host,()=>console.log('YLDX Wallet static and public-read service ready.'));
  for(const signal of ['SIGTERM','SIGINT'])process.on(signal,()=>server.close(()=>process.exit(0)));
}
