// SPDX-License-Identifier: Apache-2.0
// Version2 preserves every version1 head/capsule and adds atomic transfer stores.
export const VAULT_DB_NAME = 'yldx-local-wallet-v1';
export const VAULT_DB_VERSION = 2;
export const VAULT_DB_STORES = Object.freeze(['heads', 'capsules', 'receivers', 'transferAttempts', 'transferLocks']);
function verifyStores(tx) {
  for (const name of VAULT_DB_STORES) {const store = tx.objectStore(name); if (store.keyPath !== null || store.autoIncrement !== false || store.indexNames.length !== 0) throw new Error('VAULT_STORAGE_RECORD');}
}
export function upgradeVaultDatabase(db, transaction) {
  if (Array.from(db.objectStoreNames).some(name => !VAULT_DB_STORES.includes(name))) throw new Error('VAULT_STORAGE_RECORD');
  for (const name of VAULT_DB_STORES) if (!db.objectStoreNames.contains(name)) db.createObjectStore(name);
  verifyStores(transaction);
}
export function verifyVaultDatabase(db) {
  if (Array.from(db.objectStoreNames).sort().join('|') !== [...VAULT_DB_STORES].sort().join('|')) throw new Error('VAULT_STORAGE_RECORD');
  verifyStores(db.transaction(VAULT_DB_STORES, 'readonly'));
}
