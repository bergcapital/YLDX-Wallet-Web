// SPDX-License-Identifier: Apache-2.0
// Decorative first-party artwork only. No account, storage, API or payment capability.
export const APP_ICON_SLOTS=Object.freeze({cards:[0,0],sbp:[1,0],esim:[2,0],stars:[3,0],'bank-withdraw':[4,0],play:[0,1],steam:[1,1],referrals:[2,1],onchain:[3,1],promo:[4,1],send:[0,2],receive:[1,2],exchange:[2,2],services:[3,2],vpn:[4,2]});
for(const slot of Object.values(APP_ICON_SLOTS))Object.freeze(slot);
const ALIASES=Object.freeze({premium:'stars','bank-topup':'receive',qr:'cards','post-rewards':'stars'});
export function mountAppIcon({document:doc,container:frame,id,fallback='◇'}={}){
  if(typeof doc?.createElement!=='function'||typeof frame?.replaceChildren!=='function')return ()=>{};
  let disposed=false;
  const resolved=typeof id==='string'?(Object.hasOwn(APP_ICON_SLOTS,id)?id:Object.hasOwn(ALIASES,id)?ALIASES[id]:null):null;
  frame.className=[...new Set((frame.className||'').split(/\s+/).filter(Boolean).concat('app-art-icon'))].join(' ');
  frame.setAttribute('aria-hidden','true');frame.setAttribute('data-icon-state',resolved?'loading':'fallback');
  const node=(tag,className)=>{const value=doc.createElement(tag);value.className=className;return value;};
  const crop=node('span','app-sprite-crop'),symbol=node('span','app-sprite-fallback');symbol.textContent=typeof fallback==='string'&&fallback.length<=16?fallback:'◇';
  crop.append(symbol);frame.replaceChildren(crop);
  if(!resolved){frame.removeAttribute?.('data-icon-sprite');return ()=>{disposed=true;};}
  frame.setAttribute('data-icon-sprite',resolved);
  const image=node('img','app-sprite-image');image.setAttribute('alt','');image.setAttribute('width','1619');image.setAttribute('height','971');image.setAttribute('draggable','false');
  const detach=()=>{image.removeEventListener('load',loaded);image.removeEventListener('error',failed);};
  const finish=state=>{if(disposed)return;frame.setAttribute('data-icon-state',state);detach();};
  const failed=()=>finish('fallback');
  const loaded=()=>finish(image.naturalWidth===1619&&image.naturalHeight===971?'ready':'fallback');
  image.addEventListener('load',loaded);image.addEventListener('error',failed);crop.append(image);image.setAttribute('src','./service-icons-3d.png');
  if(image.complete){if(image.naturalWidth>0)loaded();else failed();}
  return ()=>{if(disposed)return;disposed=true;detach();};
}
