# Local Ethereum web transfer — 2026-12-14

**Deployment update,14December2026:** web0.8.0 is now installed with its relay OFF;
[public release identity](https://wallet.yldx.ai/release.json) verified89assets/114publicchecks. The source-review/browser checkpoint below remains historical and does not establish a real transfer or physical acceptance.

## Scope and release gate

**At the source-review checkpoint: version0.8.0 candidate; installed version0.7.1.** No new
production deployment or physical acceptance is claimed by this document.

This change completes a source-level transfer path for **native ETH on Ethereum,
chain 1**, using the existing local BIP39/password vault. It does not add ERC20,
LP, BTC or TON signing, contract calls, approvals, smart/delegated accounts,
transaction replacement, service checkout, card issuing or eSIM fulfilment.
Existing token/LP observations and the independent external-wallet workspaces
retain their scopes.

The relay is **OFF by default**. Its server setting is
`WALLET_ETHEREUM_SEND_ENABLED=true`; capability discovery reports the real
setting. Neither a static build, signature, RPC acknowledgement nor this
document proves a customer payment or authorizes production activation.
Independent source review, isolated browser acceptance and physical iPhone /
Android acceptance remain separate gates. Never fund or relay public fixtures.

## User journey and files

1. Mini App Send writes only a public, five-minute local profile ticket and
   navigates in the same tab to `ethereum-transfer.html`. No Telegram credential,
   phrase, key, address or raw transaction is passed in a URL. An unavailable
   account cannot silently become `browser-v1` or a different wallet.
2. The public transfer page reads its capability and the public receiver
   registered by an authenticated local vault unlock. It collects recipient and
   ETH amount, obtains consistent bounded chain observations and reserves a
   reviewed nonce in IndexedDB before any signing operation.
3. The existing network-free `wallet-vault.html` shows exact sender, recipient,
   Ethereum network, ETH value, maximum fee and maximum total. A fresh password
   and checked human review are required. The actual decrypted derived sender,
   immutable review fingerprint and active encrypted vault revision must match.
4. The vault signs offline, encrypts the signed transaction into the durable
   attempt and hands a one-shot decryption ticket to the public page through
   same-tab session storage. The password and recovery words stay in the local
   vault operation; they are not passed to the public page or relay.
5. A separate **Send ETH once** action rechecks fresh chain data and atomically
   claims broadcasting before the single `eth_sendRawTransaction` call. No
   automatic retry, replacement, cancellation transaction or fee bump exists.
6. Manual **Check transaction** compares the exact signed intent, transaction,
   receipt, canonical inclusion/index, gas and effective fee, repeated canonical
   anchors and covering `finalized` block. An unresolved result retains its lock.

Implementation entry points:

| Boundary | Source |
| --- | --- |
| Public presentation and four locales | `web/ethereum-transfer-page.mjs`, `ethereum-transfer-copy.mjs`, `ethereum-transfer.css` |
| Public operation/lifecycle controller | `web/ethereum-transfer-controller.mjs` |
| Network-free password/revision/signing consent | `web/vault-page.mjs`, `ethereum-transfer-authorizer.mjs` |
| Pure intent policy / offline signer / canonical decoder | `web/ethereum-transfer-domain.mjs`, `ethereum-transfer-signing.mjs`, `ethereum-signed-transfer.mjs` |
| Durable journal and additive schema | `web/ethereum-transfer-store.mjs`, `vault-database.mjs`, `vault-store.mjs` |
| Bound encrypted one-shot handoff | `web/ethereum-transfer-handoff.mjs`, `ethereum-transfer-launch.mjs` |
| Public observation/recheck/reconciliation | `web/ethereum-transfer-rpc.mjs`, `ethereum-transfer-values.mjs` |
| OFF-by-default fixed-provider transport | `tool/ethereum-transfer-proxy.mjs`, `wallet-web-server.mjs` |

English remains the default; Italian, Spanish and Russian cover preparation,
review, consent, unknown, pending, finalized success and reverted outcomes.
The flow retains the existing YLDX violet/glass design. It does not embed the
Telegram SDK or a provider script in the password document.

## Durable states and nonce exclusion

| State | Meaning / permitted next action |
| --- | --- |
| `review` | Unsigned intent; explicit cancellation alone may release its nonce. |
| `signing` | Durable claim before signing; interruption becomes unresolved. |
| `signed` | Bound encrypted raw transaction exists; a one-shot key is required. |
| `broadcasting` | Durable single broadcast claim; encrypted envelope already removed. |
| `pending` | Exact acknowledgement or observed transaction; finality still required. |
| `unknown` | Timeout, missing/malformed result, lifecycle interruption or lost handoff; do not retry or reuse nonce. |
| `success` | Exact successful receipt with verified covering finalized anchor under the configured RPC trust model. |
| `reverted` | Exact finalized revert; nonce and network fees are consumed, payment did not succeed. |
| `cancelled` | Unsigned review cancelled; no spend authorization was created. |

The reservation key is `[chainId, lowerCase(derivedSender), nonce]` across local
profiles and recovery revisions, not a Telegram ID. Actual readwrite IndexedDB
transactions atomically check the active vault head, immutable human review
fingerprint and lock. Signing and broadcasting use independent one-winner CAS
claims. Failed writes never report success. No signed/unknown/terminal lock is
removed. History has a 4096-attempt hard cap rather than silently deleting nonce
floors; the UI presents the latest 64 attempts per local profile.

**This is browser/origin-local exclusion, not global cross-device exactly-once.**
Clearing site/WebView data, reinstalling or recovering the same words on another
device loses local unresolved reservations. A node's pending nonce cannot prove
that an earlier relayed transaction is absent from every mempool. Users must
retain transaction hashes and reconcile unresolved sends before reusing a
recovered account elsewhere. The client cannot revoke already signed bytes.

## Existing wallet preservation

The database remains `yldx-local-wallet-v1` and upgrades additively from schema
version 1 to 2. Existing `heads` and `capsules` are neither rewritten nor deleted.
The new manual-key stores are `receivers`, `transferAttempts`, `transferLocks`.
Unknown stores, unexpected key paths/auto-increment/indexes cause the upgrade to
abort; prior data and database version remain intact. Old clients opening version
1 fail closed after upgrade. Blocked/late opens are fenced and bounded; a version
change invalidates pending authorizer/controller work before export or relay.
Recovery keeps old encrypted capsules and cannot clear another profile's sender
nonce reservation.

The user should retain the offline recovery backup before any software update.
A browser export or rollback of the JavaScript does not downgrade schema 2 to 1;
old software must not be used to overwrite an upgraded vault.

## Security and trust limits

- The secret page retains its accepted CSP: local scripts only,
  `connect-src 'none'`, and only the existing `https://web.telegram.org` frame
  ancestor. The transfer page allows only same-origin network requests and the
  same Telegram frame ancestor. Opener-bearing launch contexts are rejected.
  This preserves existing framed storage partitioning; it does not migrate a
  framed wallet to a separate top-level browser or claim Telegram/platform
  operators cannot observe their own environment.
- These pages share one origin. CSP and document separation reduce accidental
  exposure, but **do not isolate secrets from a compromised same-origin script,
  malicious hosting release, browser extension, OS or device**. The handoff's
  AES-256-GCM protects persisted ciphertext at rest and binds attempt ID,
  profile/revision, complete review, sender/chain/nonce and signed hash through
  authenticated data. Its transient session-storage key is accessible to other
  same-origin code; it is not an origin confidentiality guarantee. JavaScript
  string/garbage-collector memory erasure cannot be guaranteed.
- Raw signed transactions are spend authorizations. They are never persisted as
  ordinary plaintext journal state, put in URL parameters or application logs.
  The network page intentionally decrypts only the authorized raw transaction
  for the one relay. The relay/provider necessarily receive those signed bytes.
  They never need the seed, private key or vault password. Infrastructure access
  logs must not record request bodies or session storage.
- A 60-second review uses `Date.now()` and absolute monotonic-reference
  `performance.timeOrigin + performance.now()`: both elapsed times must remain
  nonnegative, below the TTL and within one second of each other. Every admission
  and post-sign export repeats this check. Navigation assumes the browser keeps
  that reference continuous. Missing, stale, reversed or inconsistent session /
  clock evidence fails closed. Session restoration and browser crash recovery
  are platform-dependent; no claim is made that session storage is erased by
  every browser restart. Losing the one-shot handoff cannot release a nonce.
  **Local expiry is not on-chain expiry.**
- The relay uses only `https://ethereum-rpc.publicnode.com` with no incoming
  cookies, authorization headers, alternate destinations, redirects or retries.
  Its POST requires the exact configured Origin and same-origin fetch metadata
  when supplied, strict duplicate-key-free JSON, a 4096-byte body, bounded native
  method policy, client rate limit and global physical upstream capacity. It
  validates canonical type-2 signed raw bytes and the returned hash. A forged
  Origin from a nonbrowser is not account authentication: this is a rate-limited
  public signed-transaction relay, not custody or private customer access.
- The RPC adapter checks chain, block age, code, canonical/pending nonce, balance,
  gas and fees before review and again before sending. Reconciliation checks
  repeated block hash/height/base fee/timestamp consistency, exact inclusion,
  receipt and effective fee, and canonical nonregressing finalized coverage.
  **A fixed RPC provider is trusted for chain truth.** These consistency checks
  are not a light client, independent node quorum or cryptographic proof of
  finality. Provider omission/forks/stale data, missing finalized support or
  missing receipts fail closed; an acknowledgement never becomes settlement.
- Hidden/blur/pagehide, delayed crypto, changed revision, missing session key and
  incompatible schema fence further action. Cross-tab access to the retained
  store cannot produce a second broadcast claim. Physical-device lifecycle,
  trusted Telegram framing and externally restored accounts remain acceptance
  cases, not guarantees inferred from Node tests.

## Verification

All provider calls in the new test suites are injected fakes. Public BIP39/raw
fixtures are permanently unfunded and must never be broadcast. The tests execute
real WebCrypto, actual offline signing, AES handoff, the real controller and an
in-memory IndexedDB engine through the complete prepare → consent → reserve →
sign → claim → mocked relay → finalized reconciliation path. Faults cover lost
ACK, expiry, cancellation, hidden/late work, key loss/tampering, profile/recovery
races, blocked/invalid schema, version change, canonical/finality inconsistency,
exact fees, ignored aborts and physical transport lease cancellation.

Reproduce with the project Node24 environment:

```sh
node --test test/*.test.mjs
python3 -B -m unittest discover -s tool/tests
node tool/build.mjs
```

HTTP tests bind only loopback and may require the host's local-test permission.
The pre-integration source checkpoint executed **1414 Node tests and164 Python
tests**, with zero failures or skips. This historical local result does not
admit later release-integration or recent-history edits. Final integration tests,
static build and exact source identities are recorded in the release owner's
fresh checkpoint. Version0.8.0 includes89public runtime assets; its release hash
must be regenerated after all accepted edits. No Docker daemon, deployment or
physical-device evidence is inferred from a temporary COPY-closure test.
A prior failed run caused solely by hardcoded v1 test inspection handles is not
reported as passing: those fixture handles now use the current schema constant.

## Final source candidate and isolated browser acceptance

The integrated0.8.0 candidate passed1419 Node tests and166 Python tests, with
zero failures or skips. Its89-file static release SHA256 is
`11304ee4d49294f50cc4d389acf951215bca91b261d1ca11c54227990ca156bc`.
Independent final packaging review ran94 Node and41 publication checks and
verified all266 explicitly allowed public files. These counts describe the
pre-merge checkpoint; later GitHub CI binds the integrated repository.

On2026-12-14 root exercised the actual imported-public-fixture flow in the
in-app WebKit browser on a new loopback origin: backup challenge and both
confirmations, encrypted save and receiving address/QR, exact ETH review,
password and checked consent, offline signature, one explicit mocked relay,
manual mocked finalized reconciliation and reload. Recent history updated
immediately to pending and success; reload did not repeat the mocked send.
No external provider call, public-chain broadcast or real customer secret was
used. This is top-level isolated browser evidence, not Telegram-frame or
physical-phone acceptance. The production relay remains OFF.

## Before production activation

1. Independently review and bind the final source/build identities and the
   rollback rule; preserve existing encrypted wallet storage and old revisions.
2. Run isolated real-browser fresh/import/recovery/upgrade, all four locales,
   Telegram-frame partition and lifecycle tests without valuable funds.
3. Complete physical iPhone / Android acceptance including backup, restore,
   password review, interrupted signature, one-shot relay and unresolved-state
   behavior. Any separately authorized financial test requires a private test
   signer and exact chain/recipient/amount review; public fixtures are excluded.
4. Validate the installed server's same-origin routing, fixed-provider chain /
   finalized support, body-log policy and OFF/ON capability. Retain an explicit
   operator activation decision and accurate customer scope disclosure.
5. Keep ERC20/LP and other unsupported send controls unavailable until their own
   intent, fee, authorization, reconciliation and physical tests are complete.
