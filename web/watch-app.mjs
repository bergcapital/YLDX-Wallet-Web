// SPDX-License-Identifier: Apache-2.0
import {WatchController} from './watch-controller.mjs';
import {NETWORKS,units} from './watch-domain.mjs';
const byId=id=>document.getElementById(id);
const node=(tag,value,className)=>{const e=document.createElement(tag);if(value!==undefined)e.textContent=value;if(className)e.className=className;return e;};
const anchor=(text,url)=>{const a=node('a',text,'text-link');a.href=url;a.target='_blank';a.rel='noopener noreferrer';return a;};
let latest;
const controller=new WatchController(state=>{
  latest=state;const n=NETWORKS[state.network],working=state.busy||!!state.inspecting;
  byId('watch-result').hidden=!state.owner;
  byId('watch-submit').disabled=working||!byId('watch-consent').checked;
  byId('watch-inspect-button').disabled=working||!state.owner;
  byId('watch-balance').textContent=state.balance?units(state.balance.amount):'—';
  byId('watch-balance-context').textContent=state.balance?n.name+' · chain '+n.id+' · RPC block '+BigInt(state.balance.tag).toString():(state.balanceError??'A current RPC observation, separate from indexed tokens.');
  byId('watch-token-count').textContent=state.owner?(state.tokenPages?String(state.tokens.length):'N/A'):'—';
  byId('watch-token-context').textContent=state.tokenError?'Discovery unavailable. Inspect a known contract below.':state.tokenPages?'Loaded rows only · '+state.tokenPages+' / 3 pages. Token metadata and indexed amounts may be stale.':'No full portfolio or fiat valuation is claimed.';
  byId('watch-status').textContent=state.error??(state.inspecting?'Reading contract data…':state.busy?'Reading public data…':state.owner?'Search complete. Review coverage and any unavailable sources.':'Enter an address to begin. No data request has been made.');
  byId('watch-status').className=state.error?'watch-status error':'watch-status';
  byId('watch-owner').textContent=state.owner??'';
  if(state.owner)byId('watch-explorer-link').href=n.explorer+'/address/'+state.owner;
  byId('watch-observed').textContent=state.owner?n.name+' · chain '+n.id+' · '+(state.observedAt?'Observed '+new Date(state.observedAt).toLocaleString():'Request in progress')+' · Source: '+n.indexer+' + public RPC. '+(state.omitted?state.omitted+' malformed or unsupported indexed rows omitted.':''):'';
  for(const [id,error] of [['watch-token-error',state.tokenError],['watch-transaction-error',state.transactionError]]){byId(id).hidden=!error;byId(id).textContent=error??'';}
  byId('watch-tokens').replaceChildren(...(state.tokens.length?state.tokens.map(token=>{
    const row=node('article',undefined,'watch-row'),identity=node('div');identity.append(node('strong',token.name),node('small',token.contract,'watch-mono'),node('small',token.verified?'Read onchain at '+BigInt(token.block).toString():'Indexer metadata · unverified contract/LP identity','muted'));
    const amount=node('div',undefined,'watch-amount');amount.append(node('strong',units(token.amount,token.decimals)),node('small',token.symbol));
    const actions=node('div',undefined,'watch-actions');const inspect=node('button',token.verified?'Refresh contract':'Inspect contract','button ghost');inspect.type='button';inspect.disabled=working;inspect.addEventListener('click',()=>controller.inspect(token.contract));actions.append(inspect);
    row.append(identity,amount,actions);
    if(token.verified){const detail=node('div',undefined,'watch-lp-detail');detail.append(node('strong',token.lp?'Verified Uniswap v2 pair':'LP identity unavailable'),node('p',token.lpReason,'muted'));
      if(token.lp){
        const composition=token.lp.composition;
        if(composition){
          const share=composition.poolShareBelowDisplayPrecision?'<0.00000001':composition.poolSharePercent;
          detail.append(node('h3','Your LP reserve composition'),node('p','Pool share: '+share+'%'+(composition.poolShareRoundedDown&&!composition.poolShareBelowDisplayPrecision?' (rounded down to 8 decimal places)':'')),node('p','Exact LP share in base units: '+composition.balance+' / '+composition.totalSupply,'watch-mono'),node('p',n.name+' · chain '+n.id+' · reserve observation at block '+BigInt(token.lp.block).toString(),'muted'),node('p','Block hash: '+token.lp.blockHash,'watch-mono'));
          for(const [index,underlying] of composition.underlying.entries()){
            let amount='Token quantity: N/A · decimals unavailable or unsupported';
            if(underlying.decimals!==null)amount='Token quantity: '+(underlying.belowOneBaseUnit?'<'+units('1',underlying.decimals)+' (below one base unit)':underlying.normalizedAmount+(underlying.roundedDown?' (rounded down)':''));
            detail.append(node('strong','Underlying token '+(index+1)),node('p',underlying.contract,'watch-mono'),node('p',amount),node('p','Reserve share in base units (rounded down): '+underlying.amount+(underlying.belowOneBaseUnit?' · positive fraction below one base unit':''),'watch-mono'));
          }
          detail.append(node('p','LP balance × stored pool reserve ÷ total LP supply, rounded down to whole base units. This reserve proportion is not a redemption quote, token value or realized return. Fees, token behavior and protocol rules may change withdrawal proceeds.','muted'));
        }else detail.append(node('p','Underlying contracts: '+token.lp.token0+' + '+token.lp.token1,'watch-mono'));
        const estimate=state.yields[token.contract];detail.append(node('p','Pool APY: '+(estimate?.apy!==null&&estimate?.apy!==undefined?estimate.apy.toLocaleString(undefined,{maximumFractionDigits:5})+'% · DefiLlama':'N/A'),'watch-pool-apy'));if(estimate)detail.append(node('p',estimate.reason+(estimate.providerFetchedAt?' Provider feed retrieved '+new Date(estimate.providerFetchedAt).toLocaleString()+'; cache age '+estimate.cacheAgeSeconds+' seconds. Provider APY observation time is not supplied.':estimate.observedAt?' Retrieved '+new Date(estimate.observedAt).toLocaleString()+'.':''),'muted'));else detail.append(node('p','Optional request sends no wallet address to DefiLlama. Matching uses this network, protocol and underlying contracts. A pool estimate is not your realized return.','muted'));
        if(state.network!=='sepolia'){const button=node('button','Load pool estimate · DefiLlama','button ghost');button.type='button';button.disabled=working;button.addEventListener('click',()=>controller.yield(token.contract));detail.append(button);}
        if(estimate?.pool)detail.append(anchor('View provider pool ↗','https://defillama.com/yields/pool/'+estimate.pool));
      }row.append(detail);
    }return row;
  }):[node('p',state.tokenError?'Automatic discovery is unavailable. Use a known token or LP contract to inspect its balance.':state.owner?'No supported ERC20 rows on this loaded page. This is not proof of an empty portfolio.':'Search an address to see tokens.','watch-empty')]));
  byId('watch-transactions').replaceChildren(...(state.transactions.length?state.transactions.map(tx=>{const row=node('article',undefined,'watch-row');const text=node('div');text.append(anchor(tx.hash.slice(0,18)+'… ↗',n.explorer+'/tx/'+tx.hash),node('small',tx.method,'muted'),node('small',(tx.from===state.owner?'From this address':'To this address')+' · '+tx.status,'muted'),node('small',tx.timestamp?new Date(tx.timestamp).toLocaleString():'Timestamp unavailable','muted'));row.append(text,node('div',units(tx.amount)+' ETH','watch-amount'),node('small',tx.block===null?'Pending':'Block '+tx.block,'muted'));return row;}):[node('p',state.transactionError?'Address activity is unavailable from the indexer.':'No normal transactions on this loaded page. Token events or internal activity may still exist.','watch-empty')]));
  for(const [id,prefix,kind] of [['watch-more-tokens','token','tokens'],['watch-more-transactions','transaction','transactions']]){const button=byId(id);button.hidden=!state[prefix+'Next']||state[prefix+'Pages']>=3;button.disabled=working;}
});
byId('watch-search').addEventListener('submit',event=>{event.preventDefault();controller.search({owner:byId('watch-address').value,key:byId('watch-network').value,consent:byId('watch-consent').checked});});
byId('watch-consent').addEventListener('change',()=>{if(!byId('watch-consent').checked)controller.cancel();byId('watch-submit').disabled=!byId('watch-consent').checked||latest.busy||!!latest.inspecting;});
byId('watch-network').addEventListener('change',()=>controller.cancel());
byId('watch-address').addEventListener('input',()=>{if(latest.owner)controller.cancel();});
byId('watch-clear').addEventListener('click',()=>{controller.cancel();byId('watch-address').value='';byId('watch-contract').value='';});
byId('watch-inspect').addEventListener('submit',event=>{event.preventDefault();controller.inspect(byId('watch-contract').value);});
byId('watch-more-tokens').addEventListener('click',()=>controller.more('tokens'));
byId('watch-more-transactions').addEventListener('click',()=>controller.more('transactions'));
window.addEventListener('pagehide',()=>controller.dispose(),{once:true});
