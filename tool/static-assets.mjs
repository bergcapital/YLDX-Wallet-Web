// SPDX-License-Identifier: Apache-2.0
import {lstat,readdir} from 'node:fs/promises';
import path from 'node:path';
// One exact membership for the build, static host and HTTP release fixtures.
export const WEB_STATIC_ASSETS=Object.freeze([
  'app-customer-status-view.mjs',
  'wallet-vault.html',
  'vault-page.css',
  'vault-page.mjs',
  'vault-launch.mjs',
  'vault-controller.mjs',
  'vault-store.mjs',
  'vault-crypto.mjs',
  'vendor-wallet/crypto-bundle.mjs',
  'vendor-wallet/crypto-bundle.LICENSES.txt',
  'vendor-wallet/receive-qr.mjs',
  'vendor-wallet/receive-qr.LICENSES.txt',
  'index.html',
  'defiguru-strategist.webp',
  'defiguru-brain.webp',
  'service-icons-3d.png',
  'sepolia.html',
  'explorer.html',
  'miniapp.html',
  'portfolio.html',
  'miniapp.css',
  'miniapp.mjs',
  'app-profile-domain.mjs',
  'app-profile-view.mjs',
  'app-account-session.mjs',
  'app-portfolio-domain.mjs',
  'app-portfolio-view.mjs',
  'app-valuation-domain.mjs',
  'app-valuation-repository.mjs',
  'app-icon-view.mjs',
  'app-esim-catalogue-view.mjs',
  'app-wallet-view.mjs',
  'app-services-view.mjs',
  'app-service-intents.mjs',
  'app-ecosystem-view.mjs',
  'app-vpn-view.mjs',
  'defi-school-domain.mjs',
  'app-defi-school-view.mjs',
  'app-post-rewards-domain.mjs',
  'app-post-rewards-view.mjs',
  'app-welcome-view.mjs',
  'app-cards-public-view.mjs',
  'app-card-preorder-view.mjs',
  'app-ton-jettons-view.mjs',
  'app-ton-transactions-view.mjs',
  'telegram-app.mjs',
  'privacy.html',
  'styles.css',
  'mark.svg',
  'wordmark.svg',
  'app.mjs',
  'controller.mjs',
  'wallet-repository.mjs',
  'domain.mjs',
  'journal.mjs',
  'watch-app.mjs',
  'watch-controller.mjs',
  'watch-repository.mjs',
  'watch-domain.mjs',
  'services.html',
  'service-catalog.mjs',
  'service-domain.mjs',
  'ton-wallet.html',
  'ton-wallet-app.mjs',
  'ton-config.mjs',
  'ton-connect-port.mjs',
  'ton-domain.mjs',
  'ton-journal.mjs',
  'ton-wallet-repository.mjs',
  'ton-reconciliation.mjs',
  'ton-codec-0.63.1.mjs',
  'ton-codec-0.63.1.LICENSES.txt',
  'tonconnect-manifest.json',
  'ton-icon-180.png',
]);
export async function assertWebStaticTree(root,{requireComplete=true}={}){
 const expected=new Set([...WEB_STATIC_ASSETS,'release.json']),directories=new Set();
 for(const name of expected){let dir=path.posix.dirname(name);while(dir!=='.'){directories.add(dir);dir=path.posix.dirname(dir);}}
 const seen=new Set(),top=await lstat(root);if(!top.isDirectory()||top.isSymbolicLink())throw new Error('Unsafe static release directory.');
 async function walk(relative=''){
  for(const entry of await readdir(path.join(root,relative),{withFileTypes:true})){
   const name=relative?relative+'/'+entry.name:entry.name;
   if(entry.isSymbolicLink())throw new Error('Unsafe static release symlink.');
   if(entry.isDirectory()){if(!directories.has(name))throw new Error('Unexpected directory in static release.');await walk(name);}
   else if(entry.isFile()){if(!expected.has(name))throw new Error('Unexpected file in static release.');seen.add(name);}
   else throw new Error('Unsafe static release entry.');
  }
 }
 await walk();if(requireComplete&&(seen.size!==expected.size||[...expected].some(name=>!seen.has(name))))throw new Error('Incomplete static release.');
}
