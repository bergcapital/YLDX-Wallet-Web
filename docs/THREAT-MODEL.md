# YLDX Wallet threat model

> 14 December2026 source update: web0.8.0 adds a separate native-ETH Ethereum
> review/sign/single-relay/reconciliation candidate. Relay defaults OFF and the
> last verified installed web remains0.7.1. The original observation and external
> testnet boundaries below remain scoped to those components. The new flow's
> complete origin, provider, session, nonce and upgrade threat contract is in
> [WEB-ETHEREUM-SEND-2026-12-14.md](WEB-ETHEREUM-SEND-2026-12-14.md).

Status: audit specification, 18 October 2026. Controls below are requirements
to inspect and test. Their presence in this document does not mark them passed.
See [SCOPE.md](SCOPE.md) for current platform evidence boundaries.

## Assets and trust boundaries

The 0.3.1 address explorer is a separate read-only route. Mainnet observation
does not expand the transfer companion's Sepolia signing scope. Its server
admits only fixed public RPC methods/read-only ABI selectors and fixed indexer
hosts; it never forwards browser credentials, cookies or signing requests.
Browser consent/search, query cancellation, strict payload limits, limited
concurrency and rate bounds remain explicit controls. Yield responses have one
bounded five-minute cache; no address-search history is stored by the page.
Hosting still receives IP addresses and public queries, and upstream processing
is outside the app's control. A network error must never become a zero holding.

LP labels are untrusted. Supported Uniswap v2 classification requires the
canonical chain factory, registered pair, exact owner balance, decimals, supply,
underlyings and reserves at one block, followed by a canonical-block recheck.
Contradictory balances cannot enable LP/APY classification. Pool estimates from
an external source do not prove realized wallet returns or future income.

The web companion handles public addresses, network/contract identities,
balances, transaction drafts and public transaction identifiers. These can
still reveal financial activity and must be treated as privacy-sensitive.
Recovery phrases, entropy and private keys remain outside the main Mini App/explorer and every backend/telemetry model. The new separate local Ethereum vault document handles mnemonic material only in transient client memory and a password-encrypted IndexedDB capsule. See the dedicated vault threat model below; no support or telemetry flow may request recovery material.

The connected external wallet is a separate signing authority. The browser,
extensions, RPC provider, token contracts, hosting pipeline and dependency
sources are independent trust boundaries. A provider can lie about an address,
chain, balance, fee or result. Wallet confirmation must remain understandable
even if the application or RPC response is misleading.

The recovered Android native vault encrypts entropy using an authentication-
required Android Keystore AES key; WalletCore signs in native software memory.
This is not hardware-wallet or Secure Element secp256k1 signing. The iOS source
uses a device-only, non-synchronizing, passcode-protected Keychain item requiring
user presence, with four SDK tests now executed; protected Keychain/human UI acceptance remains unverified. Neither design justifies a
promise of deterministic memory erasure or immunity to a compromised OS.

## Threats and required controls

| Threat | Required control and acceptance evidence |
|---|---|
| Recovery material handling | No seed field in the main Mini App, explorer, backend, support or external connect. Only the dedicated local vault has an explicit local BIP39 import; its CSP denies connections/forms/remote scripts and words are excluded from state/events/storage plaintext. Inspect the complete separate surface and its supply chain. |
| Provider account/chain changes during review | Bind the draft to the selected account and Sepolia chain; invalidate it on account/chain/disconnect changes. Recheck immediately before the one explicit submission. Late callbacks cannot revive a cancelled review. |
| Recipient/amount/token substitution | Review full recipient, chain, exact base-unit amount, contract, symbol/decimals provenance and fee. Decode and bind the requested operation, not just display a friendly label. Reject zero/invalid recipients and unsupported contracts according to explicit policy. |
| Token transfer becomes arbitrary execution | Admit only explicitly implemented methods and exact ABI shape. ERC20 transfer is distinct from approval, permit, swap, deposit and NFT transfer. An unsupported standard must not fall back to generic calldata. |
| Token metadata/RPC response attacks | Bound response sizes, strings, integers and execution time. Render metadata as text, never executable HTML. Check chain, contract identity, decimals and exact integer arithmetic; no floating-point token accounting. Unknown metadata stays unknown. |
| Misleading balance or LP valuation | Show network, asset identity, observation status and source. Errors are not zero balances. LP quantity is not the underlying-asset quantity, cash value, yield or redemption guarantee. No automatic interaction with a discovered token. |
| Double send after timeout/cancellation | A draft is single-use. Never automatically retry a signing request or broadcast. Distinguish rejection before submission, unknown, pending, reverted and mined success. Reconcile manually using the exact expected transaction. |
| A hash is falsely presented as success | Verify matching transaction fields, receipt and canonical block observations before showing mined success. Provider acknowledgement alone is not a receipt; mined success is not finality. |
| Public-address tracking | No startup wallet connection, silent address lookup, analytics or background polling. Explain which external provider receives addresses/IP and obtain the appropriate explicit action before requests. |
| Web supply-chain compromise | Keep the companion's intended no-runtime-dependency design explicit. Audit any dependency addition. Review HTTPS/CSP/origin rules, release source hashes and deployment access before publishing; never load a remote signing script without review. |
| Native secret disclosure | Keep native secret UI separate from Flutter/web. Channel payloads contain public metadata and signed bytes only. Exclude the native integration-test screenshot plugin from release projections. Inspect final binaries, not only source settings. |
| Vault replacement or lost durable state | Preserve native authentication, exact recovery consent, bounded file reads, generation/content fences and atomic-publication handling. Never claim rollback after an ambiguous durable publication. |
| Journal deletion releases an uncertain nonce | Preserve unresolved reservations and consumed-nonce/mined-block floors. Terminal-history removal requires a separate exact review; it is not wallet erasure. |

## Operational assumptions and limitations

Use empty disposable test profiles and published fixtures marked **NEVER FUND**.
Do not import personal wallets into automation. Real transaction testing needs
separate authorization, a fresh dedicated testnet wallet and an exact-build
record; no such action is authorized or claimed by this document.

A website cannot promise Android-style protected native screens. Mobile screen
capture controls also do not prevent an external camera, compromised device,
malicious keyboard or deliberate user disclosure. The inspectable claim is that our dedicated vault code sends no mnemonic/password to the network. Hosted updates, extensions, keyboards and device compromise can still defeat the composition; this is not an absolute device-secrecy guarantee.

Unreviewed mainnet activation, operator-managed keys, session-key delegation,
cloud backup, recovery services, approvals, arbitrary smart-contract calls and
automated strategies require a new threat-model decision before implementation.

## Telegram profile bootstrap (web 0.5.8)

The account endpoint validates the dedicated bot HMAC, strict launch parsing and bounded freshness before a server-only SQLite resolver provisions a random local profile ID. Browser-supplied tenant/customer IDs are rejected; automatic provisioning grants only `wallet.account.read`, never commercial or signing scopes. The profile ID partitions browser presentation; it is not a bearer token. Source tests cover restart, concurrent-process uniqueness, revoked records, cross-user isolation, bad origin/body and expiry.

Raw launch credentials remain memory-only and use one same-origin no-store POST. Private bot/user/profile binding is retained on the server and needs a separate operator retention/deletion process. Local profile reset cannot delete it. No names/photos/messages/keys/balances are stored in that mapping. Web XSS, host compromise, Telegram compromise, log configuration drift and physical-client compatibility remain separate review risks. Unknown valuation and incomplete LP discovery cannot become an asserted zero or complete portfolio.

## Indicative price boundary (web 0.5.9)

The anonymous same-origin price route accepts only bounded Ethereum/Base contract identifiers and the fixed ETH feed ID. It uses one fixed public DefiLlama GET, strips incoming credentials and never accepts a wallet address or upstream selector. A hard deadline, response-size and strict-JSON limits, one live upstream slot, a one-second request budget and 64-entry cache limit public resource use. A timeout does not release a still-running injected fetch slot. Cached observation time is never renewed.

Provider confidence is a supplier signal, not independent proof. Quotes older than 15 minutes, confidence below0.9, decimal mismatches and unsupported precision do not become zero. Quantity freshness has its own60-second limit and is not extended by a new price. Only verified Uniswap v2 underlying quantities are valued as LP; rounded amounts below precision stay unknown. The UI labels covered-asset value and discloses missing coverage. Exact decimal arithmetic prevents binary floating-point token accounting, but cannot make dishonest provider observations true. Local masking hides all quantity/value details; it is not cryptographic privacy.

## Dedicated local vault candidate (0.7.0)

`wallet-vault.html` loads local vault modules and original local assets only, without Telegram SDK, remote scripts, analytics or a service worker. CSP denies network connections, forms, objects and base URL changes; only official Telegram Web may frame the document. Main-app navigation passes a short-lived nonsecret local profile/locale ticket, never Telegram initData or wallet material. That ticket is local namespace selection, not server ownership verification or account recovery.

English BIP39 words and Ethereum derivation use exact pinned scure/noble modules; an upstream audit is not an audit of this version/composition. CSPRNG creates256bits/24words. The fixed path is m/44'/60'/0'/0/0, no extra BIP39 passphrase; BTC/TON custody and web mainnet signing remain absent. Password encryption uses standard WebCrypto PBKDF2-SHA256/600000/AES256GCM with fresh16-byte salt/12-byte IV and complete profile/network/address/KDF metadata in AAD. Unlock rederives the address; persisted metadata alone never produces a receiving address after reload.

Before a first atomic IndexedDB create, the user must verify three backup words, confirm offline backup and review the address. Replacements require explicit recovery consent and compare-and-swap against the original revision; older encrypted revisions are retained without a historical-selection UI. Concurrent/lost/failed/ambiguous storage operations never imply a successful save or overwrite an unseen head. Cross-context head notifications, fresh-head checks, visibility/pagehide/blur suspension and operation/render epochs reject stale operations. No plaintext phrase/password appears in normal snapshots, URLs, logs, network or clipboard. DOM inputs/word nodes are scrubbed; JS string/process-memory erasure cannot be guaranteed.

A browser origin compromise, malicious hosted update, browser extension, keyboard, screenshot/camera, weak password, source/build dependency compromise or lost/evicted WebView storage can cause loss. Offline words remain the recovery mechanism; Telegram login and support cannot recover/reset keys. Independent security review and physical iPhone/Android WebView backup/recovery/lifecycle acceptance are still required before use with valuable funds. No server custody, absolute security, licensing exemption or Trust/Rabby equivalence follows.
