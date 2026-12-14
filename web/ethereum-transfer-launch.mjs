// SPDX-License-Identifier: Apache-2.0
// Non-secret, one-tab navigation. No address/key/raw bytes in URL parameters.
import {exact, fail, profile, identifier, milliseconds} from './ethereum-transfer-values.mjs';
import {writeVaultLaunch} from './vault-launch.mjs';
export const TRANSFER_LAUNCH_KEY = 'yldx:ethereum-transfer:launch:v1';
export function writeTransferLaunch(win, {profileId, locale = 'en', attemptId = null}, now = Date.now()) {
  profile(profileId); milliseconds(now); if (!['en', 'it', 'es', 'ru'].includes(locale)) fail('TRANSFER_SESSION'); if (attemptId !== null) identifier(attemptId);
  try {win.sessionStorage.setItem(TRANSFER_LAUNCH_KEY, JSON.stringify({version: 1, profileId, locale, attemptId, createdAt: now}));} catch {fail('TRANSFER_SESSION');}
  return '/ethereum-transfer.html';
}
export function readTransferLaunch(win, now = Date.now()) {
  try {
    const raw = win.sessionStorage.getItem(TRANSFER_LAUNCH_KEY); if (typeof raw !== 'string' || raw.length > 512) fail('TRANSFER_SESSION');
    const t = exact(JSON.parse(raw), ['version', 'profileId', 'locale', 'attemptId', 'createdAt']);
    profile(t.profileId); milliseconds(t.createdAt); milliseconds(now); if (t.attemptId !== null) identifier(t.attemptId);
    if (t.version !== 1 || !['en', 'it', 'es', 'ru'].includes(t.locale) || t.createdAt > now || now - t.createdAt >= 300000) fail('TRANSFER_SESSION');
    return Object.freeze(t);
  } catch {fail('TRANSFER_SESSION');}
}
export function openVaultTransferReview(win, ticket, id, now = Date.now()) {
  writeTransferLaunch(win, {...ticket, attemptId: id}, now);
  return writeVaultLaunch({window: win, account: ticket.profileId === 'browser-v1' ? {status: 'browser'} : {status: 'verified', accountId: ticket.profileId}, locale: ticket.locale, now});
}
export function clearTransferLaunch(win) {try {win.sessionStorage.removeItem(TRANSFER_LAUNCH_KEY);} catch {}}
