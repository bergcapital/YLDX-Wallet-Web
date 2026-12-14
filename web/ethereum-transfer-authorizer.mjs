// SPDX-License-Identifier: Apache-2.0
// Network-free secret-side operation. Only an encrypted one-shot handoff escapes.
import {signEthereumTransfer} from './ethereum-transfer-signing.mjs';
import {sealTransferHandoff} from './ethereum-transfer-handoff.mjs';
import {fail, profile, hash, reviewFingerprint, freshClock} from './ethereum-transfer-values.mjs';
export function createEthereumTransferAuthorizer({vaultStore, transferStore, crypto, profileId, stamp,
  sign = signEthereumTransfer, seal = sealTransferHandoff} = {}) {
  profile(profileId); let epoch = 0, closed = false, flight = false;
  const current = n => !closed && epoch === n;
  const scope = row => ({profileId, vaultRevision: row.vaultRevision, from: row.plan.from, stamp: stamp()});
  const cancel = () => {epoch++;};
  const stop = transferStore.subscribe?.(cancel);
  async function authorize(id, password, expectedReviewHash, {confirmed = false, signal} = {}) {
    if (closed || flight || confirmed !== true || signal?.aborted) fail('TRANSFER_CONSENT');
    hash(expectedReviewHash); flight = true; const n = ++epoch; let secret, claimed = false, row, handoff, signed;
    const check = () => {if (!current(n) || signal?.aborted) fail('TRANSFER_CANCELLED');};
    try {
      row = await transferStore.get(id, profileId, {signal}); check();
      if (!row || row.state !== 'review' || reviewFingerprint(row) !== expectedReviewHash) fail('TRANSFER_REVIEW_CHANGED'); freshClock(row.anchor, stamp());
      const before = await vaultStore.load(profileId, {signal}); check();
      if (!before || before.revision !== row.vaultRevision) fail('TRANSFER_VAULT_CHANGED');
      secret = await crypto.openVault(JSON.parse(before.text), password, {profileId, network: 'ethereum', chainId: 1}); check();
      if (secret.address !== row.plan.from) fail('TRANSFER_SIGNER_CHANGED');
      const reread = await vaultStore.load(profileId, {signal}); check(); if (!reread || reread.revision !== before.revision || reread.text !== before.text) fail('TRANSFER_VAULT_CHANGED');
      row = await transferStore.claimSigning(id, scope(row), {signal, expectedReviewHash}); claimed = true; check();
      signed = sign({mnemonic: secret.mnemonic, plan: row.plan, profileId, nowMs: stamp().wall}); secret = null; check();
      handoff = await seal(row, signed); signed = null; check(); freshClock(row.anchor, stamp());
      const saved = await transferStore.saveSigned(id, scope(row), handoff.hash, handoff.envelope, {signal, expectedReviewHash}); check();
      const currentRow = await transferStore.get(id, profileId, {signal}); check();
      if (!currentRow || currentRow.state !== 'signed' || currentRow.hash !== saved.hash || reviewFingerprint(currentRow) !== expectedReviewHash || JSON.stringify(currentRow.envelope) !== JSON.stringify(saved.envelope)) fail('TRANSFER_SAVE_UNVERIFIED');
      const finalHead = await vaultStore.load(profileId, {signal}); check(); if (!finalHead || finalHead.revision !== before.revision || finalHead.text !== before.text) fail('TRANSFER_VAULT_CHANGED');
      return Object.freeze({row: currentRow, key: handoff.key});
    } catch (e) {
      if (claimed && row) try {await transferStore.unknown(row.id, scope(row));} catch {}
      fail(claimed ? 'TRANSFER_SIGNING_UNKNOWN' : e?.code === 'TRANSFER_CANCELLED' ? 'TRANSFER_CANCELLED' : 'TRANSFER_AUTHORIZE_FAILED');
    } finally {secret = null; signed = null; handoff = null; password = ''; flight = false;}
  }
  return Object.freeze({authorize, cancel, dispose() {cancel(); closed = true; stop?.();}});
}
