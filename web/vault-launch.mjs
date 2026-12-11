// SPDX-License-Identifier: Apache-2.0
// Nonsecret local navigation context. This is not a server ownership proof.
export const VAULT_LAUNCH_KEY='yldx:local-vault:launch:v1';
const PROFILE=/^(?:browser-v1|wa_[A-Za-z0-9_-]{32})$/;
const LOCALES=['en','it','es','ru'];
const fail=()=>{throw new Error('VAULT_SESSION_UNAVAILABLE');};
export function writeVaultLaunch({window:win,account,locale='en',now=Date.now()}={}){
 if(!win||!Number.isSafeInteger(now)||now<0||!LOCALES.includes(locale))fail();
 const profileId=account?.status==='verified'&&/^wa_[A-Za-z0-9_-]{32}$/.test(account.accountId)?account.accountId:account?.status==='browser'?'browser-v1':null;
 if(!profileId)fail();
 const ticket={schema:'yldx.local-vault-launch.v1',profileId,locale,createdAt:now};
 win.sessionStorage.setItem(VAULT_LAUNCH_KEY,JSON.stringify(ticket));return '/wallet-vault.html';
}
export function readVaultLaunch({window:win,now=Date.now()}={}){
 try{
  if(!Number.isSafeInteger(now)||now<0)fail();const raw=win.sessionStorage.getItem(VAULT_LAUNCH_KEY);
  if(typeof raw!=='string'||raw.length>512)fail();const v=JSON.parse(raw);
  if(!v||Object.getPrototypeOf(v)!==Object.prototype||Object.keys(v).sort().join('|')!=='createdAt|locale|profileId|schema'||v.schema!=='yldx.local-vault-launch.v1'||!PROFILE.test(v.profileId)||!LOCALES.includes(v.locale)||!Number.isSafeInteger(v.createdAt)||v.createdAt>now||now-v.createdAt>300000)fail();
  return Object.freeze({...v});
 }catch{fail();}
}
export function clearVaultLaunch(win){try{win.sessionStorage.removeItem(VAULT_LAUNCH_KEY);}catch{}}
