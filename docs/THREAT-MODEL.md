# YLDX Wallet threat model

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
Recovery phrases, entropy and private keys are outside the web application's
data model. No support or telemetry flow may request them.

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
| A page asks for recovery material | No seed/private-key field, secret import handler, background clipboard reader or secret-bearing API. Inspect source, dependencies, DOM and request payloads. External-wallet connect never requests a seed. |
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
malicious keyboard or deliberate user disclosure. “YLDX does not request a seed
in the web companion” is narrower and more verifiable than “the seed can never
leave your device.”

Unreviewed mainnet activation, operator-managed keys, session-key delegation,
cloud backup, recovery services, approvals, arbitrary smart-contract calls and
automated strategies require a new threat-model decision before implementation.

## Telegram profile bootstrap (web 0.5.8)

The account endpoint validates the dedicated bot HMAC, strict launch parsing and bounded freshness before a server-only SQLite resolver provisions a random local profile ID. Browser-supplied tenant/customer IDs are rejected; automatic provisioning grants only `wallet.account.read`, never commercial or signing scopes. The profile ID partitions browser presentation; it is not a bearer token. Source tests cover restart, concurrent-process uniqueness, revoked records, cross-user isolation, bad origin/body and expiry.

Raw launch credentials remain memory-only and use one same-origin no-store POST. Private bot/user/profile binding is retained on the server and needs a separate operator retention/deletion process. Local profile reset cannot delete it. No names/photos/messages/keys/balances are stored in that mapping. Web XSS, host compromise, Telegram compromise, log configuration drift and physical-client compatibility remain separate review risks. Unknown valuation and incomplete LP discovery cannot become an asserted zero or complete portfolio.

## Indicative price boundary (web 0.5.9)

The anonymous same-origin price route accepts only bounded Ethereum/Base contract identifiers and the fixed ETH feed ID. It uses one fixed public DefiLlama GET, strips incoming credentials and never accepts a wallet address or upstream selector. A hard deadline, response-size and strict-JSON limits, one live upstream slot, a one-second request budget and 64-entry cache limit public resource use. A timeout does not release a still-running injected fetch slot. Cached observation time is never renewed.

Provider confidence is a supplier signal, not independent proof. Quotes older than 15 minutes, confidence below0.9, decimal mismatches and unsupported precision do not become zero. Quantity freshness has its own60-second limit and is not extended by a new price. Only verified Uniswap v2 underlying quantities are valued as LP; rounded amounts below precision stay unknown. The UI labels covered-asset value and discloses missing coverage. Exact decimal arithmetic prevents binary floating-point token accounting, but cannot make dishonest provider observations true. Local masking hides all quantity/value details; it is not cryptographic privacy.
