// SPDX-License-Identifier: Apache-2.0
import {WatchController} from './watch-controller.mjs';
import {NETWORKS,units,publicAddress} from './watch-domain.mjs';
function parseWatchPrefill(fragment){
  const prefix='#yldx-watch?';
  if(typeof fragment!=='string'||!fragment.startsWith(prefix))return null;
  if(fragment.length>160)throw new Error('Unsupported address prefill.');
  const fields=new URLSearchParams(fragment.slice(prefix.length)),keys=[...fields.keys()];
  if(keys.length!==2||new Set(keys).size!==2||!keys.includes('network')||!keys.includes('address')||!Object.hasOwn(NETWORKS,fields.get('network')))throw new Error('Unsupported address prefill.');
  return {network:fields.get('network'),address:publicAddress(fields.get('address'))};
}
const byId=id=>document.getElementById(id);
const node=(tag,value,className)=>{const e=document.createElement(tag);if(value!==undefined)e.textContent=value;if(className)e.className=className;return e;};
const externalLinksEnabled=document.body?.getAttribute('data-external-links')!=='off';
const anchor=(text,url)=>{if(!externalLinksEnabled)return node('span',text.replace(/\s*↗$/,''),'watch-reference');const a=node('a',text,'text-link');a.href=url;a.target='_blank';a.rel='noopener noreferrer';return a;};
const views=Object.freeze({assets:'watch-assets-panel',lp:'watch-lp-panel',activity:'watch-activity-panel'});
let latest,selectionScope,selectedView='assets';

// View selection changes presentation only: never query, connect or authorize.
function renderNavigation(){
  for(const [view,panel] of Object.entries(views)){
    const selected=view===selectedView,button=byId('watch-view-'+view);
    button.setAttribute('aria-pressed',String(selected));
    button.className='portfolio-nav-button'+(selected?' active':'');
    byId(panel).hidden=!selected;
  }
  byId('watch-inspect').hidden=!latest?.owner||selectedView==='activity';
}
function selectView(view){
  if(!Object.hasOwn(views,view))return;
  selectedView=view;
  renderNavigation();
  // Only an explicit navigation click moves the viewport. Async data does not.
  const needsInspection=view==='lp'&&latest?.owner&&!latest.tokens.some(token=>token.verified===true&&token.lp?.verified===true);
  byId(needsInspection?'watch-inspect':views[view]).scrollIntoView?.({block:'start'});
}

function tokenRow(token,state,n,working){
  const row=node('article',undefined,'watch-row'),identity=node('div');
  identity.append(node('strong',token.name),node('small',token.contract,'watch-mono'),node('small',token.verified?'Read onchain at '+BigInt(token.block).toString():'Indexer metadata · unverified contract/LP identity','muted'));
  const amount=node('div',undefined,'watch-amount');amount.append(node('strong',units(token.amount,token.decimals)),node('small',token.symbol));
  const actions=node('div',undefined,'watch-actions'),inspect=node('button',token.verified?'Refresh contract':'Inspect contract','button ghost');
  inspect.type='button';inspect.disabled=working;inspect.addEventListener('click',()=>controller.inspect(token.contract));actions.append(inspect);
  row.append(identity,amount,actions);
  if(token.verified){
    const detail=node('div',undefined,'watch-lp-detail');
    detail.append(node('strong',token.lp?'Verified Uniswap v2 pair':'LP identity unavailable'),node('p',token.lpReason,'muted'));
    if(token.lp){
      const composition=token.lp.composition;
      if(composition){
        const share=composition.poolShareBelowDisplayPrecision?'<0.00000001':composition.poolSharePercent;
        detail.append(node('h3','Observed LP reserve composition'),node('p','Pool share: '+share+'%'+(composition.poolShareRoundedDown&&!composition.poolShareBelowDisplayPrecision?' (rounded down to 8 decimal places)':'')),node('p','Exact LP share in base units: '+composition.balance+' / '+composition.totalSupply,'watch-mono'),node('p',n.name+' · chain '+n.id+' · reserve observation at block '+BigInt(token.lp.block).toString(),'muted'),node('p','Block hash: '+token.lp.blockHash,'watch-mono'));
        for(const [index,underlying] of composition.underlying.entries()){
          let amount='Token quantity: N/A · decimals unavailable or unsupported';
          if(underlying.decimals!==null)amount='Token quantity: '+(underlying.belowOneBaseUnit?'<'+units('1',underlying.decimals)+' (below one base unit)':underlying.normalizedAmount+(underlying.roundedDown?' (rounded down)':''));
          detail.append(node('strong','Underlying token '+(index+1)),node('p',underlying.contract,'watch-mono'),node('p',amount),node('p','Reserve share in base units (rounded down): '+underlying.amount+(underlying.belowOneBaseUnit?' · positive fraction below one base unit':''),'watch-mono'));
        }
        detail.append(node('p','LP balance × stored pool reserve ÷ total LP supply, rounded down to whole base units. This reserve proportion is not a redemption quote, token value or realized return. Fees, token behavior and protocol rules may change withdrawal proceeds.','muted'));
      }else detail.append(node('p','Underlying contracts: '+token.lp.token0+' + '+token.lp.token1,'watch-mono'));
      const estimate=state.yields[token.contract];
      detail.append(node('p','Pool APY: '+(estimate?.apy!==null&&estimate?.apy!==undefined?estimate.apy.toLocaleString(undefined,{maximumFractionDigits:5})+'% · DefiLlama':'N/A'),'watch-pool-apy'));
      if(estimate)detail.append(node('p',estimate.reason+(estimate.providerFetchedAt?' Provider feed retrieved '+new Date(estimate.providerFetchedAt).toLocaleString()+'; cache age '+estimate.cacheAgeSeconds+' seconds. Provider APY observation time is not supplied.':estimate.observedAt?' Retrieved '+new Date(estimate.observedAt).toLocaleString()+'.':''),'muted'));
      else detail.append(node('p','Optional request sends no wallet address to DefiLlama. Matching uses this network, protocol and underlying contracts. A pool estimate is not your realized return.','muted'));
      if(state.network!=='sepolia'){
        const button=node('button','Load pool estimate · DefiLlama','button ghost');button.type='button';button.disabled=working;button.addEventListener('click',()=>controller.yield(token.contract));detail.append(button);
      }
      if(estimate?.pool&&externalLinksEnabled)detail.append(anchor('View provider pool ↗','https://defillama.com/yields/pool/'+estimate.pool));
    }
    row.append(detail);
  }
  return row;
}

const controller=new WatchController(state=>{
  const scope=state.owner?state.network+':'+state.owner:null;
  if(scope!==selectionScope){
    selectedView='assets';
    // Close only for a new address scope. Manual reopening survives RPC updates.
    byId('watch-address-picker').open=!state.owner;
  }
  selectionScope=scope;
  latest=state;
  const n=NETWORKS[state.network],working=state.busy||!!state.inspecting;
  // This is a count of explicitly inspected canonical pairs, including zeros.
  const inspectedLps=state.tokens.filter(token=>token.verified===true&&token.lp?.verified===true);
  byId('watch-result').hidden=!state.owner;
  byId('watch-submit').disabled=working||!byId('watch-consent').checked;
  byId('watch-inspect-button').disabled=working||!state.owner;
  byId('watch-balance').textContent=state.balance?units(state.balance.amount):'—';
  byId('watch-balance-context').textContent=state.balance?n.name+' · chain '+n.id+' · RPC block '+BigInt(state.balance.tag).toString():(state.balanceError??'A current RPC observation, separate from indexed tokens.');
  byId('watch-token-count').textContent=state.owner?(state.tokenPages||state.tokens.length?String(state.tokens.length):'N/A'):'—';
  byId('watch-token-context').textContent=state.tokenError?'Discovery unavailable. Shown rows are manually inspected or already loaded.':state.owner?'Loaded indexed and manually inspected rows · '+state.tokenPages+' / 3 index pages. Not a complete portfolio.':'Indexed and manually inspected rows, not a complete portfolio.';
  byId('watch-lp-count').textContent=state.owner?String(inspectedLps.length):'—';
  byId('watch-lp-context').textContent=state.owner?n.name+' · canonical pairs you inspected. Zero-balance pairs may be included. Not automatic discovery.':'Manually inspected canonical Uniswap v2 pairs only. No automatic LP discovery.';
  byId('watch-status').textContent=state.error??(state.inspecting?'Reading contract data…':state.busy?'Reading public data…':state.owner?'Search complete. Review coverage and any unavailable sources.':'Enter an address to begin. No data request has been made.');
  byId('watch-status').className=state.error?'watch-status error':'watch-status';
  byId('watch-owner').textContent=state.owner??'';
  if(state.owner)byId('watch-explorer-link').href=n.explorer+'/address/'+state.owner;
  byId('watch-observed').textContent=state.owner?n.name+' · chain '+n.id+' · '+(state.observedAt?'Observed '+new Date(state.observedAt).toLocaleString():'Request in progress')+' · Source: '+n.indexer+' + public RPC. '+(state.omitted?state.omitted+' malformed or unsupported indexed rows omitted.':''):'';
  for(const [id,error] of [['watch-token-error',state.tokenError],['watch-transaction-error',state.transactionError]]){byId(id).hidden=!error;byId(id).textContent=error??'';}
  byId('watch-tokens').replaceChildren(...(state.tokens.length?state.tokens.map(token=>tokenRow(token,state,n,working)):[node('p',state.tokenError?'Automatic discovery is unavailable. Use a known token or LP contract to inspect its balance.':state.owner?'No supported ERC20 rows on this loaded page. This is not proof of an empty portfolio.':'Search a public address to see supported token rows. You can inspect a known contract after searching.','watch-empty')]));
  byId('watch-lp-tokens').replaceChildren(...(inspectedLps.length?inspectedLps.map(token=>tokenRow(token,state,n,working)):[node('p',state.owner?'No canonical Uniswap v2 pair has been verified in this search. Inspect a trusted LP contract above; missing positions are not proof of an empty wallet.':'Search an address, then inspect a trusted LP contract to see its verified reserve composition.','watch-empty')]));
  byId('watch-transactions').replaceChildren(...(state.transactions.length?state.transactions.map(tx=>{
    const row=node('article',undefined,'watch-row'),text=node('div');
    text.append(anchor(tx.hash.slice(0,18)+'… ↗',n.explorer+'/tx/'+tx.hash),node('small',tx.method,'muted'),node('small',(tx.from===state.owner?'From this address':'To this address')+' · '+tx.status,'muted'),node('small',tx.timestamp?new Date(tx.timestamp).toLocaleString():'Timestamp unavailable','muted'));
    row.append(text,node('div',units(tx.amount)+' ETH','watch-amount'),node('small',tx.block===null?'Pending':'Block '+tx.block,'muted'));return row;
  }):[node('p',state.transactionError?'Address activity is unavailable from the indexer.':state.owner?'No normal transactions on this loaded page. Token events or internal activity may still exist.':'Search a public address to see its supported indexed activity.','watch-empty')]));
  for(const [id,prefix] of [['watch-more-tokens','token'],['watch-more-transactions','transaction']]){
    const button=byId(id);button.hidden=!state[prefix+'Next']||state[prefix+'Pages']>=3;button.disabled=working;
  }
  renderNavigation();
});
// A profile link fills a validated public selection only. It never grants
// consent, submits, requests data, or consumes Telegram launch parameters.
try{
  const prefill=parseWatchPrefill(window.location?.hash);
  if(prefill){byId('watch-address').value=prefill.address;byId('watch-network').value=prefill.network;byId('watch-consent').checked=false;byId('watch-submit').disabled=true;byId('watch-status').textContent='Saved address filled. Review the network, allow the public lookup and search explicitly. No data has been requested.';}
}catch{byId('watch-status').textContent='The saved-address link was not accepted. Enter a public address and network manually. No data has been requested.';}
for(const view of Object.keys(views))byId('watch-view-'+view).addEventListener('click',()=>selectView(view));
byId('watch-search').addEventListener('submit',event=>{event.preventDefault();controller.search({owner:byId('watch-address').value,key:byId('watch-network').value,consent:byId('watch-consent').checked});});
byId('watch-consent').addEventListener('change',()=>{if(!byId('watch-consent').checked){selectedView='assets';controller.cancel();}byId('watch-submit').disabled=!byId('watch-consent').checked||latest.busy||!!latest.inspecting;});
byId('watch-network').addEventListener('change',()=>{selectedView='assets';controller.cancel();});
byId('watch-address').addEventListener('input',()=>{if(latest.owner)controller.cancel();});
byId('watch-clear').addEventListener('click',()=>{selectedView='assets';controller.cancel();byId('watch-address').value='';byId('watch-contract').value='';});
byId('watch-inspect').addEventListener('submit',event=>{event.preventDefault();controller.inspect(byId('watch-contract').value);});
byId('watch-more-tokens').addEventListener('click',()=>controller.more('tokens'));
byId('watch-more-transactions').addEventListener('click',()=>controller.more('transactions'));
window.addEventListener('pagehide',()=>controller.dispose(),{once:true});
