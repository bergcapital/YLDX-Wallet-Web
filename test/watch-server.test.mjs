// SPDX-License-Identifier: Apache-2.0
import test,{before,after} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,readFile,writeFile,mkdir,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {WEB_STATIC_ASSETS} from '../tool/static-assets.mjs';
import {createHash} from 'node:crypto';
import {request as httpRequest} from 'node:http';
import {createWalletWebServer,validateRpc,indexerUrl,normalizeYieldFeed,projectYieldRows,MINIAPP_CSP,TON_CSP,APP_CSP,SERVICES_CSP,TRANSFER_CSP} from '../tool/wallet-web-server.mjs';
import {NETWORKS,abiAddress} from '../web/watch-domain.mjs';
const A='0x1111111111111111111111111111111111111111',B='0x2222222222222222222222222222222222222222';
const YIELD_QUERY='/api/watch/yields?network=ethereum&token0='+A+'&token1='+B;
let dist;
before(async()=>{dist=await mkdtemp(path.join(tmpdir(),'yldx-watch-server-'));const entries=[];for(const name of WEB_STATIC_ASSETS){const bytes=await readFile(new URL('../web/'+name,import.meta.url));await mkdir(path.dirname(path.join(dist,name)),{recursive:true});await writeFile(path.join(dist,name),bytes);entries.push({path:name,bytes:bytes.length,sha256:createHash('sha256').update(bytes).digest('hex')});}await writeFile(path.join(dist,'release.json'),JSON.stringify({product:'YLDX Wallet',version:'0.3.0',files:entries}));});
after(async()=>{await rm(dist,{recursive:true,force:true});});
async function local(t,options={}){const server=await createWalletWebServer({distRoot:dist,...options});await new Promise(r=>server.listen(0,'127.0.0.1',r));t.after(()=>new Promise(r=>server.close(r)));return 'http://127.0.0.1:'+server.address().port;}
const rpc=(method,params=[])=>({jsonrpc:'2.0',id:1,method,params});
const post=(body,headers={})=>({method:'POST',headers:{'Content-Type':'application/json',...headers},body:JSON.stringify(body)});
test('server serves exact hashed assets, separates CSP, exposes release identity and refuses unknown files',async t=>{
  const url=await local(t,{fetchImpl:()=>assert.fail('Static read contacted an upstream')});
  const index=await fetch(url+'/'),explorer=await fetch(url+'/explorer.html'),health=await fetch(url+'/healthz');
  assert.equal(index.status,200);assert.equal(index.headers.get('content-security-policy'),APP_CSP);assert.equal(explorer.status,200);assert.match(explorer.headers.get('content-security-policy'),/connect-src 'self'/);assert.equal(explorer.headers.get('cache-control'),'no-store');assert.equal(explorer.headers.get('referrer-policy'),'no-referrer');
  const h=await health.json();assert.equal(h.version,'0.3.0');assert.match(h.releaseSha256,/^[a-f0-9]{64}$/);
  for(const p of ['/mobile/pubspec.yaml','/.env','/tool/wallet-web-server.mjs','/explorer.html?address='+A,'/%2e%2e/README.md'])assert.equal((await fetch(url+p)).status,404);
  assert.equal((await fetch(url+'/watch-app.mjs')).headers.get('content-type'),'text/javascript; charset=utf-8');
  const icons=await fetch(url+'/app-icon-view.mjs');assert.equal(icons.status,200);assert.equal(icons.headers.get('content-type'),'text/javascript; charset=utf-8');assert.equal(await icons.text(),await readFile(new URL('../web/app-icon-view.mjs',import.meta.url),'utf8'));
  assert.match(await(await fetch(url+'/styles.css')).text(),/\[hidden\]\{display:none!important\}/);
});
test('public proxy denies all signing, sending, approval and arbitrary-call tunnels before any upstream request',async t=>{
  let calls=0;const url=await local(t,{fetchImpl:async()=>{calls++;return new Response('{}',{headers:{'Content-Type':'application/json'}});}});
  for(const method of ['eth_sendRawTransaction','eth_sendTransaction','eth_sign','personal_sign','eth_signTypedData_v4','wallet_switchEthereumChain','debug_traceTransaction'])assert.equal((await fetch(url+'/api/watch/base/rpc',post(rpc(method,[])))).status,400);
  for(const request of [rpc('eth_call',[{to:A,data:'0x095ea7b3'+abiAddress(B)+'f'.repeat(64)},'0x1']),rpc('eth_call',[{to:A,data:'0x18160ddd',value:'0x0'},'0x1']),rpc('eth_call',[{to:A,data:'0x18160ddd'},'latest']),rpc('eth_getBalance',[A,'latest']),[{...rpc('eth_chainId')}],{...rpc('eth_chainId'),url:'http://169.254.169.254'}])assert.equal((await fetch(url+'/api/watch/base/rpc',post(request))).status,400);
  assert.equal(calls,0);
});
test('only the isolated Mini App route permits its Telegram SDK and bounded inert launch parameter',async t=>{
  const url=await local(t,{fetchImpl:()=>assert.fail('Static Mini App request contacted an upstream')});
  const plain=await fetch(url+'/miniapp.html'),launched=await fetch(url+'/miniapp.html?tgWebAppStartParam=review_34');
  assert.equal(plain.status,200);assert.equal(launched.status,200);
  assert.equal(plain.headers.get('content-security-policy'),TON_CSP);
  assert.match(MINIAPP_CSP,/frame-ancestors https:\/\/web\.telegram\.org/);
  assert.match(MINIAPP_CSP,/script-src 'self' https:\/\/telegram\.org\/js\/telegram-web-app\.js/);
  assert.equal(await plain.text(),await launched.text(),'launch input never selects an account, service or action');
  for(const path of ['/','/index.html','/explorer.html','/privacy.html']){
    const r=await fetch(url+path);assert.doesNotMatch(r.headers.get('content-security-policy'),/https:\/\/telegram\.org\/js|web\.telegram\.org/);assert.match(r.headers.get('content-security-policy'),/frame-ancestors 'none'/);
  }
  for(const query of ['?tgWebAppStartParam=x&tgWebAppStartParam=y','?tgWebAppStartParam='+ 'a'.repeat(513),'?tgWebAppStartParam=https%3A%2F%2Fexample.com','?wallet=0x123'])assert.equal((await fetch(url+'/miniapp.html'+query)).status,400);
  assert.equal((await fetch(url+'/explorer.html?tgWebAppStartParam=x')).status,404);
});
test('RPC factory selector validates its exact ABI length and canonical network-specific target',()=>{
  const data='0xe6a43905'+abiAddress(A)+abiAddress(B);assert.equal(validateRpc(rpc('eth_call',[{to:NETWORKS.base.factory,data},'0x1']),'base').method,'eth_call');
  for(const request of [rpc('eth_call',[{to:A,data},'0x1']),rpc('eth_call',[{to:NETWORKS.ethereum.factory,data},'0x1']),rpc('eth_call',[{to:NETWORKS.base.factory,data:data+'00'},'0x1']),rpc('eth_getCode',['0x'+'0'.repeat(40),'0x1'])])assert.throws(()=>validateRpc(request,'base'));
});
test('same-origin proxy never forwards cookies, authorization, client IP, arbitrary URL or request headers',async t=>{
  const calls=[];const url=await local(t,{fetchImpl:async(u,options)=>{calls.push({u:String(u),options});return new Response('{"jsonrpc":"2.0","id":1,"result":"0x2105"}',{headers:{'Content-Type':'application/json'}});}});
  const good=await fetch(url+'/api/watch/base/rpc',post(rpc('eth_chainId'),{Cookie:'session=private',Authorization:'Bearer private','X-Forwarded-For':'1.2.3.4'}));assert.equal(good.status,200);assert.equal(calls[0].u,'https://mainnet.base.org/');assert.deepEqual(Object.keys(calls[0].options.headers).sort(),['Accept','Content-Type']);assert.equal(calls[0].options.redirect,'error');
  assert.equal((await fetch(url+'/api/watch/base/rpc',post(rpc('eth_chainId'),{Origin:'https://evil.example'}))).status,403);
  assert.equal((await fetch(url+'/api/watch/base/tokens?address='+A+'&url=https://evil.example')).status,400);assert.equal(calls.length,1);
});
test('indicative USD HTTP route forwards only canonical asset IDs and retains cached observation time',async t=>{
  const at=1800000000000,calls=[];let clock=at;
  const url=await local(t,{now:()=>clock,fetchImpl:async(u,options)=>{
    calls.push({url:String(u),options});
    return new Response(JSON.stringify({coins:{'coingecko:ethereum':{price:1450.25,timestamp:at/1000,confidence:0.99}}}),{headers:{'Content-Type':'application/json'}});
  }});
  const query='/api/prices/current?assets=coingecko%3Aethereum';
  const response=await fetch(url+query,{headers:{Cookie:'private',Authorization:'Bearer private','X-Forwarded-For':'1.2.3.4'}});
  assert.equal(response.status,200);assert.equal(response.headers.get('cache-control'),'no-store');assert.equal(response.headers.get('referrer-policy'),'no-referrer');
  assert.equal(response.headers.get('access-control-allow-origin'),null);
  const first=await response.json();assert.equal(first.schema,'yldx.asset-prices.v1');assert.equal(first.observedAt,at);assert.equal(first.prices[0].priceUsd,'1450.25');
  assert.equal(calls.length,1);assert.equal(calls[0].url,'https://coins.llama.fi/prices/current/coingecko:ethereum');
  assert.deepEqual(calls[0].options.headers,{Accept:'application/json'});assert.equal(calls[0].options.credentials,'omit');assert.equal(calls[0].options.redirect,'error');
  clock+=10000;assert.deepEqual(await(await fetch(url+query)).json(),first);assert.equal(calls.length,1);
  for(const path of [query+'&address='+A,query+'&assets=coingecko%3Aethereum','/api/prices/current?assets=https%3A%2F%2Fevil.example'])assert.equal((await fetch(url+path)).status,400);
  assert.equal((await fetch(url+query,{method:'POST'})).status,405);
  assert.equal((await fetch(url+query,{headers:{Origin:'https://evil.example'}})).status,403);
  assert.equal(calls.length,1);
  clock=at+30000;const missing=await fetch(url+query);assert.equal(missing.status,200);assert.equal((await missing.json()).observedAt,clock);assert.equal(calls.length,2);
});
test('a failed price HTTP read is sanitized and cannot expose or substitute a customer balance',async t=>{
  const url=await local(t,{fetchImpl:async()=>{throw new Error('PRIVATE_CUSTOMER_PROVIDER_DETAIL');}});
  const response=await fetch(url+'/api/prices/current?assets=coingecko%3Aethereum');
  assert.equal(response.status,502);assert.deepEqual(await response.json(),{error:'Asset prices are unavailable. Values remain unknown.'});
  assert.equal(response.headers.get('cache-control'),'no-store');
});
test('indexer pagination cannot change network, host, address or override fixed token type',()=>{
  const eth=indexerUrl('ethereum','tokens',A,'safe_next-token==');assert.equal(eth.origin,'https://api.routescan.io');assert.equal(eth.searchParams.get('limit'),'50');assert.equal(eth.searchParams.get('next'),'safe_next-token==');assert.match(eth.pathname,new RegExp('/evm/1/address/'+A+'/erc20-holdings$'));
  const base=indexerUrl('base','tokens',A,JSON.stringify({block_number:42,index:0,items_count:50}));assert.equal(base.searchParams.get('type'),'ERC-20');
  for(const cursor of [JSON.stringify({url:'http://169.254.169.254'}),JSON.stringify({type:'ERC-721'}),JSON.stringify({block_number:-1}),JSON.stringify({hash:'bad'}),'x'.repeat(3001)])assert.throws(()=>indexerUrl('base','tokens',A,cursor));assert.throws(()=>indexerUrl('ethereum','tokens',A,'https://evil.example/'));
});
test('upstream HTML, errors, excessive body and deadlines return fixed unavailable states',async t=>{
  for(const sample of [()=>new Response('<html>challenge</html>',{headers:{'Content-Type':'text/html'}}),()=>new Response('{}',{status:403,headers:{'Content-Type':'application/json'}}),()=>new Response('x'.repeat(131073),{headers:{'Content-Type':'application/json'}}),()=>new Response('{}',{headers:{'Content-Type':'application/json','Content-Length':'9999999'}})]){
    const url=await local(t,{fetchImpl:async()=>sample()});const r=await fetch(url+'/api/watch/base/rpc',post(rpc('eth_chainId')));assert.equal(r.status,502);assert.ok((await r.text()).length<200);
  }
  const url=await local(t,{timeoutMs:20,fetchImpl:async(_url,{signal})=>new Promise((_r,reject)=>signal.addEventListener('abort',()=>reject(new Error('sensitive upstream detail')),{once:true}))});const r=await fetch(url+'/api/watch/base/rpc',post(rpc('eth_chainId')));assert.equal(r.status,502);assert.doesNotMatch(await r.text(),/sensitive/);
});
test('rate limits and in-flight capacity bound anonymous provider usage',async t=>{
  let calls=0;const url=await local(t,{requestsPerMinute:2,fetchImpl:async()=>{calls++;return new Response('{}',{headers:{'Content-Type':'application/json'}});}});
  for(let i=0;i<2;i++)assert.equal((await fetch(url+'/api/watch/base/tokens?address='+A)).status,200);assert.equal((await fetch(url+'/api/watch/base/tokens?address='+A)).status,429);assert.equal(calls,2);
  let entered,release;const started=new Promise(r=>entered=r),waiting=new Promise(r=>release=r);const busy=await local(t,{maxActive:1,fetchImpl:async()=>{entered();await waiting;return new Response('{}',{headers:{'Content-Type':'application/json'}});}});const first=fetch(busy+'/api/watch/base/tokens?address='+A);await started;assert.equal((await fetch(busy+'/api/watch/base/tokens?address='+A)).status,429);release();assert.equal((await first).status,200);
});
test('large yield feed permits only one upstream fetch and uses one bounded five minute cache',async t=>{
  let calls=0,entered,release;let clock=0;const started=new Promise(r=>entered=r),waiting=new Promise(r=>release=r);
  const url=await local(t,{now:()=>clock,fetchImpl:async()=>{calls++;entered();await waiting;return new Response('{"status":"success","data":[]}',{headers:{'Content-Type':'application/json'}});}});
  const first=fetch(url+YIELD_QUERY);await started;assert.equal((await fetch(url+YIELD_QUERY)).status,429);release();assert.equal((await first).status,200);
  const cached=await fetch(url+YIELD_QUERY);assert.equal(cached.status,200);assert.equal((await cached.json()).cacheAgeSeconds,0);assert.equal(calls,1);clock=300001;assert.equal((await fetch(url+YIELD_QUERY)).status,200);assert.equal(calls,2);
});
test('unfiltered yield feeds, unsupported networks, repeated params and unordered underlying addresses never reach upstream',async t=>{
  let calls=0;const url=await local(t,{fetchImpl:()=>{calls++;assert.fail('Invalid yield request contacted upstream');}});
  for(const query of ['/api/watch/yields',YIELD_QUERY+'&network=base',YIELD_QUERY+'&url=http://169.254.169.254','/api/watch/yields?network=sepolia&token0='+A+'&token1='+B,'/api/watch/yields?network=arbitrum&token0='+A+'&token1='+B,'/api/watch/yields?network=ethereum&token0='+B+'&token1='+A,'/api/watch/yields?network=ethereum&token0='+A+'&token1='+A,'/api/watch/yields?network=ethereum&token0=alice.eth&token1='+B])assert.equal((await fetch(url+query)).status,400);
  assert.equal(calls,0);
});
test('yield proxy returns only minimal matching pool rows rather than forwarding the multi-megabyte feed',async t=>{
  const target={pool:'702fff16-4bfa-4c1f-8c02-e0ea0f5ecde6',chain:'Ethereum',project:'uniswap-v2',underlyingTokens:[B,A],apy:2.5,secret:'must not forward',logo:'https://untrusted.example/token.svg'};
  const feed={status:'success',data:[...Array.from({length:1200},()=>({...target,project:'other-protocol',description:'x'.repeat(1024)})),target,{...target,chain:'Base'}]};let calls=0;
  const url=await local(t,{fetchImpl:async requestUrl=>{calls++;assert.equal(String(requestUrl),'https://yields.llama.fi/pools');return new Response(JSON.stringify(feed),{headers:{'Content-Type':'application/json'}});}});
  const response=await fetch(url+YIELD_QUERY),body=await response.text(),payload=JSON.parse(body);assert.equal(response.status,200);assert.ok(body.length<1000);assert.equal(payload.data.length,1);assert.deepEqual(Object.keys(payload.data[0]).sort(),['apy','chain','pool','project','underlyingTokens']);assert.equal(payload.data[0].apy,2.5);assert.equal(payload.ambiguous,false);assert.equal(calls,1);assert.doesNotMatch(body,/must not forward|untrusted.example|description/);assert.ok(Number.isFinite(Date.parse(payload.providerFetchedAt)));
  const baseResponse=await fetch(url+YIELD_QUERY.replace('network=ethereum','network=base'));assert.equal((await baseResponse.json()).data[0].chain,'Base');assert.equal(calls,1);
});
test('three matching provider rows remain ambiguous even when a malformed estimate is among the first two',()=>{
  const p={pool:'702fff16-4bfa-4c1f-8c02-e0ea0f5ecde6',chain:'Ethereum',project:'uniswap-v2',underlyingTokens:[A,B],apy:2.5};const rows=normalizeYieldFeed({status:'success',data:[p,{...p,apy:'invalid',pool:'invalid'},p]});assert.equal(rows.length,3);
  const projected=JSON.parse(projectYieldRows({rows,at:1000},{chain:'Ethereum',token0:A,token1:B},6000));assert.equal(projected.ambiguous,true);assert.equal(projected.data.length,2);assert.equal(projected.data[1].apy,null);assert.equal(projected.cacheAgeSeconds,5);
  assert.throws(()=>normalizeYieldFeed({status:'success',data:Array(50001).fill(p)}));assert.throws(()=>normalizeYieldFeed({status:'success',data:Array(5001).fill(p)}));assert.throws(()=>normalizeYieldFeed({status:'error',data:[]}));
});
test('simultaneous partial POST bodies cannot race past the upstream concurrency reservation',async t=>{
  let headers=0,headersReady,release,entered,calls=0;const allHeaders=new Promise(r=>headersReady=r),gate=new Promise(r=>release=r),started=new Promise(r=>entered=r);
  const server=await createWalletWebServer({distRoot:dist,maxActive:1,fetchImpl:async()=>{calls++;entered();await gate;return new Response('{}',{headers:{'Content-Type':'application/json'}});}});
  server.on('request',()=>{if(++headers===3)headersReady();});await new Promise(r=>server.listen(0,'127.0.0.1',r));t.after(()=>{release();return new Promise(r=>server.close(r));});
  const body=JSON.stringify(rpc('eth_chainId')),requests=[];
  const responses=Array.from({length:3},()=>new Promise((resolve,reject)=>{const req=httpRequest({host:'127.0.0.1',port:server.address().port,path:'/api/watch/base/rpc',method:'POST',headers:{'Content-Type':'application/json'}},res=>{res.resume();res.on('end',()=>resolve(res.statusCode));});req.on('error',reject);req.write(body.slice(0,10));requests.push(req);}));
  await allHeaders;requests.forEach(req=>req.end(body.slice(10)));await started;
  let timer;try{const firstStatus=await Promise.race([...responses,new Promise((_resolve,reject)=>{timer=setTimeout(()=>reject(new Error('Capacity rejection never arrived.')),2000);})]);assert.equal(firstStatus,429);assert.equal(calls,1);}finally{clearTimeout(timer);release();}
  assert.deepEqual((await Promise.all(responses)).sort(),[200,429,429]);
});

test('TON workspace alone permits pinned SDK/bridges while public manifest and icon have credential-free CORS',async t=>{
  const url=await local(t,{fetchImpl:()=>assert.fail('Static route contacted a provider')});
  const response=await fetch(url+'/ton-wallet.html?tgWebAppStartParam=review_35');assert.equal(response.status,200);
  const policy=response.headers.get('content-security-policy');assert.match(policy,/https:\/\/unpkg\.com\/@tonconnect\/sdk@5\.1\.2\/dist\/tonconnect-sdk\.min\.js/);assert.match(policy,/https:\/\/web\.telegram\.org/);assert.doesNotMatch(policy,/unsafe-inline|unsafe-eval|https:\*/);
  for(const name of ['services.html','explorer.html','sepolia.html','portfolio.html']){const r=await fetch(url+'/'+name);assert.doesNotMatch(r.headers.get('content-security-policy'),/unpkg\.com|tonbridge|tonconnectbridge/);}
  const service=await fetch(url+'/services.html');assert.match(service.headers.get('content-security-policy'),/frame-ancestors https:\/\/web\.telegram\.org/);assert.match(service.headers.get('content-security-policy'),/connect-src 'none'/);
  const manifest=await fetch(url+'/tonconnect-manifest.json');assert.equal(manifest.status,200);assert.equal(manifest.headers.get('access-control-allow-origin'),'*');const value=await manifest.json();assert.equal(value.url,'https://wallet.yldx.ai/ton-wallet.html');assert.equal(value.iconUrl,'https://wallet.yldx.ai/ton-icon-180.png');
  const icon=await fetch(url+'/ton-icon-180.png');assert.equal(icon.headers.get('content-type'),'image/png');assert.equal(icon.headers.get('access-control-allow-origin'),'*');assert.equal((await icon.arrayBuffer()).byteLength,2335);
  assert.equal((await fetch(url+'/ton-wallet.html?account=x')).status,400);
});
test('TON proxy HTTP boundary is GET-only with fixed networks and forwards no incoming credentials or arbitrary destinations',async t=>{
  const calls=[];const url=await local(t,{fetchImpl:async(u,options)=>{calls.push({url:String(u),options});return new Response(JSON.stringify({ok:true,result:'0'}),{headers:{'Content-Type':'application/json'}});}});
  const owner='0:'+'1'.repeat(64),response=await fetch(url+'/api/ton/testnet/balance?address='+encodeURIComponent(owner),{headers:{Cookie:'ignored',Authorization:'ignored'}});
  assert.equal(response.status,200);assert.deepEqual(await response.json(),{network:'-3',address:owner,nanoTon:'0'});assert.equal(response.headers.get('access-control-allow-origin'),null);assert.equal(calls.length,1);assert.equal(new URL(calls[0].url).hostname,'testnet.toncenter.com');assert.deepEqual(calls[0].options.headers,{Accept:'application/json'});
  const count=calls.length;
  for(const path of ['/api/ton/mainnet/send','/api/ton/mainnet/trace?messageHash='+'3'.repeat(64)+'&network=-3','/api/ton/testnet/send','/api/ton/testnet/trace?boc=AAAA','/api/ton/testnet/balance?address='+owner+'&url=https://example.com','/api/ton/testnet/balance?address='+owner+'&address='+owner])assert.ok([400,404].includes((await fetch(url+path)).status));
  assert.equal((await fetch(url+'/api/ton/testnet/balance?address='+owner,{method:'POST',body:'{}'})).status,405);
  assert.equal((await fetch(url+'/api/ton/testnet/balance?address='+owner,{headers:{Origin:'https://example.com'}})).status,403);assert.equal(calls.length,count);
  const trace='/api/ton/mainnet/trace?messageHash='+'3'.repeat(64);
  assert.equal((await fetch(url+trace,{method:'POST'})).status,405);
  const unavailable=await fetch(url+trace,{headers:{Cookie:'ignored',Authorization:'ignored'}});
  assert.equal(unavailable.ok,false);
  assert.equal(calls.length,count+1);
  assert.equal(calls.at(-1).url,'https://tonapi.io/v2/traces/'+'3'.repeat(64));
  assert.deepEqual(calls.at(-1).options.headers,{Accept:'application/json'});
});

test('mainnet TON HTTP capability exposes only a consent-driven anonymous native balance read',async t=>{
 const calls=[];const url=await local(t,{fetchImpl:async(u,options)=>{calls.push({url:new URL(u),options});return new Response(JSON.stringify({ok:true,result:'1200000001'}),{headers:{'Content-Type':'application/json'}});}});const owner='0:'+'1'.repeat(64);
 const response=await fetch(url+'/api/ton/mainnet/balance?address='+encodeURIComponent(owner),{headers:{Cookie:'ignored',Authorization:'ignored'}});assert.equal(response.status,200);assert.deepEqual(await response.json(),{network:'-239',address:owner,nanoTon:'1200000001'});assert.equal(response.headers.get('access-control-allow-origin'),null);assert.equal(calls.length,1);assert.equal(calls[0].url.origin,'https://toncenter.com');assert.equal(calls[0].url.pathname,'/api/v2/getAddressBalance');assert.deepEqual(calls[0].options.headers,{Accept:'application/json'});assert.equal(calls[0].options.credentials,'omit');assert.equal(calls[0].options.body,undefined);
 assert.equal((await fetch(url+'/api/ton/mainnet/balance?address='+owner,{method:'POST',body:'{}'})).status,405);assert.equal((await fetch(url+'/api/ton/mainnet/balance?address='+owner,{headers:{Origin:'https://example.com'}})).status,403);assert.equal((await fetch(url+'/api/ton/mainnet/balance?address='+owner+'&network=-3')).status,400);assert.equal(calls.length,1);
});

test('local vault HTTP document has no remote or network authority and only exact shipped vendor assets',async t=>{
 const url=await local(t,{fetchImpl:()=>assert.fail('Vault static asset contacted an upstream')});
 const r=await fetch(url+'/wallet-vault.html');assert.equal(r.status,200);assert.equal(r.headers.get('content-security-policy'),SERVICES_CSP);
 assert.match(r.headers.get('content-security-policy'),/connect-src 'none'/);assert.match(r.headers.get('content-security-policy'),/script-src 'self';/);assert.match(r.headers.get('content-security-policy'),/frame-ancestors https:\/\/web\.telegram\.org/);
 assert.equal(r.headers.get('cross-origin-opener-policy'),'same-origin');assert.equal(r.headers.get('referrer-policy'),'no-referrer');assert.equal(r.headers.get('cache-control'),'no-store');
 assert.doesNotMatch(await r.text(),/https?:|telegram|miniapp\.mjs|iframe/i);
 for(const name of ['crypto-bundle.mjs','receive-qr.mjs','crypto-bundle.LICENSES.txt','receive-qr.LICENSES.txt'])assert.equal((await fetch(url+'/vendor-wallet/'+name)).status,200);
 for(const name of ['/test/support/fake-indexeddb.mjs','/vendor-wallet/source-lock.json','/vendor-wallet/unknown.mjs','/wallet-vault.html?profile=other'])assert.equal((await fetch(url+name)).status,404);
});


// All new relay HTTP tests inject an upstream. No public fixtures reach a real RPC.
const transferPost=(value,headers={})=>post(value,{Origin:'https://wallet.yldx.ai','Sec-Fetch-Site':'same-origin',...headers});
test('native ETH relay is explicitly OFF by default and its public page does not widen secret-page CSP',async t=>{
 let calls=0;const url=await local(t,{ethereumSendEnabled:false,fetchImpl:()=>{calls++;assert.fail('OFF relay contacted upstream');}});
 const cap=await fetch(url+'/api/ethereum-transfer/capabilities');assert.equal(cap.status,200);assert.deepEqual(await cap.json(),{schema:'yldx.ethereum-transfer-capabilities.v1',chainId:1,asset:'ETH',sendEnabled:false});
 assert.equal((await fetch(url+'/api/ethereum-transfer/rpc',transferPost(rpc('eth_chainId')))).status,503);assert.equal(calls,0);
 const page=await fetch(url+'/ethereum-transfer.html'),vault=await fetch(url+'/wallet-vault.html');assert.equal(page.status,200);assert.equal(page.headers.get('content-security-policy'),TRANSFER_CSP);assert.match(TRANSFER_CSP,/connect-src 'self'/);assert.match(TRANSFER_CSP,/frame-ancestors https:\/\/web\.telegram\.org/);assert.doesNotMatch(TRANSFER_CSP,/telegram-web-app|unsafe-inline|unsafe-eval/);assert.equal(vault.headers.get('content-security-policy'),SERVICES_CSP);assert.match(SERVICES_CSP,/connect-src 'none'/);
 for(const path of ['/ethereum-transfer.html?wallet=browser-v1','/api/ethereum-transfer/capabilities?enabled=true'])assert.ok([400,404].includes((await fetch(url+path)).status));
});
test('native ETH relay demands same-origin POST, bounded strict JSON and fixed native-only method policy',async t=>{
 let calls=0;const url=await local(t,{ethereumSendEnabled:true,fetchImpl:()=>{calls++;assert.fail('Invalid request contacted upstream');}}),route=url+'/api/ethereum-transfer/rpc';
 for(const headers of [{},{Origin:'https://evil.example'},{Origin:'https://wallet.yldx.ai','Sec-Fetch-Site':'same-site'}])assert.equal((await fetch(route,post(rpc('eth_chainId'),headers))).status,403);
 assert.equal((await fetch(route)).status,405);assert.equal((await fetch(route,transferPost(rpc('eth_chainId'),{'Content-Type':'text/plain'}))).status,415);
 for(const body of ['{"jsonrpc":"2.0","id":1,"id":1,"method":"eth_chainId","params":[]}',JSON.stringify(rpc('eth_sendTransaction',[{}])),JSON.stringify(rpc('eth_sendRawTransaction',['0x02c0'])),JSON.stringify(rpc('eth_call',[{to:A,data:'0xa9059cbb'},'0x64'])),JSON.stringify({...rpc('eth_chainId'),url:'http://169.254.169.254'})])assert.equal((await fetch(route,{...transferPost({}),body})).status,400);
 assert.equal((await fetch(route,{...transferPost({}),body:'x'.repeat(4097)})).status,413);assert.equal(calls,0);
});
test('enabled relay forwards one fixed public request with no client credentials and exact response identity',async t=>{
 const calls=[];const url=await local(t,{ethereumSendEnabled:true,fetchImpl:async(u,options)=>{calls.push({url:String(u),options});return new Response('{"jsonrpc":"2.0","id":1,"result":"0x1"}',{headers:{'Content-Type':'application/json'}});}});
 const health=await(await fetch(url+'/healthz')).json();assert.equal(health.ethereumSendEnabled,true);assert.match(health.mode,/explicitly gated/);
 const response=await fetch(url+'/api/ethereum-transfer/rpc',transferPost(rpc('eth_chainId'),{Cookie:'private',Authorization:'Bearer private','X-Forwarded-For':'1.2.3.4'}));assert.equal(response.status,200);assert.deepEqual(await response.json(),{jsonrpc:'2.0',id:1,result:'0x1'});assert.equal(response.headers.get('access-control-allow-origin'),null);assert.equal(calls.length,1);assert.equal(calls[0].url,'https://ethereum-rpc.publicnode.com');assert.deepEqual(Object.keys(calls[0].options.headers).sort(),['Accept','Content-Type']);assert.equal(calls[0].options.credentials,'omit');assert.equal(calls[0].options.redirect,'error');assert.equal(calls[0].options.body,JSON.stringify(rpc('eth_chainId')));
});
test('native ETH relay keeps its global physical slot until upstream body cancellation finishes',async t=>{
 let release,cancelled,entered=false;const cancelling=new Promise(r=>cancelled=r),gate=new Promise(r=>release=r),bytes=new TextEncoder().encode('{"jsonrpc":"2.0","id":1,"result":"0x1"}');let seen=false;
 const url=await local(t,{ethereumSendEnabled:true,maxActive:1,fetchImpl:async()=>({status:200,redirected:false,headers:new Headers({'Content-Type':'application/json'}),body:{getReader:()=>({read:async()=>seen?{done:true}:(seen=true,{done:false,value:bytes}),cancel:()=>{entered=true;cancelled();return gate;},releaseLock(){}})}})});t.after(()=>release());
 const first=fetch(url+'/api/ethereum-transfer/rpc',transferPost(rpc('eth_chainId')));await cancelling;assert.equal(entered,true);assert.equal((await fetch(url+'/api/ethereum-transfer/rpc',transferPost(rpc('eth_chainId')))).status,429);release();assert.equal((await first).status,200);
});
