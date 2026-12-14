# YLDX Wallet scope

> 14 December 2026: **web 0.8.0 is installed as a review candidate**.
> The local native-ETH transfer implementation has an **OFF-by-default relay**;
> physical acceptance and valuable-fund activation remain open.
> [Current public release identity](https://wallet.yldx.ai/release.json) and
> [transfer contract](WEB-ETHEREUM-SEND-2026-12-14.md).
> Historical checkpoints below retain their original scope and dates.

> 10 December 2026: the expanded product target is recorded in [the service plan](SERVICE-PLAN-2026-12-10.md). Future partner/dApp/multichain modules are planned scope, not enabled features of the historical mobile candidate or this read-only web release. The evidence below retains its original checkpoint.

Status: private audit preparation, 18 October 2026. This document defines the
standalone product boundary; it is not evidence of deployment, a completed
security audit, store acceptance or production custody.

## Product boundary

The public web address explorer added in 0.3.1 reads Ethereum, Base and Sepolia
addresses without wallet connection. It has no signing authority. A fixed-host,
read-only proxy provides public RPC/indexer responses; tokens and normal
transactions have bounded, incomplete coverage. Base automatic discovery is
currently unavailable; native balance and manual contract inspection remain
separate. Canonical Uniswap v2 fungible LP identification and an optional pool
APY estimate do not establish wallet profit. See
[WEB-EXPLORER-RELEASE.md](WEB-EXPLORER-RELEASE.md).

YLDX Wallet is intended to be user-controlled wallet software. The standalone
product excludes cards, issuer onboarding, investing, managed strategies,
rebalancing, lending, yield recommendations and promises of returns. Asset
holdings describe public token quantities, not a managed investment portfolio.
Removing these functions narrows the product; it does not establish a legal
exemption by itself.

The separate transfer companion is limited to an explicitly connected external
wallet/provider and Ethereum Sepolia, chain ID `11155111`. It must not accept,
generate, import, store, back up or transmit recovery phrases or private keys.
The external wallet retains custody and its own confirmation interface. Merely
connecting an address does not prove ownership; a returned transaction hash does
not prove mining or success. The web transfer scope remains Sepolia-only; it has no automatic network fallback.

Mobile 0.3.0+10 adds an explicitly compiled Ethereum profile, isolated from default Sepolia. It supports the same narrow native ETH/standard ERC20 transfer intent, with a strict native handshake and separate custody/storage identities. Source and host verification are not mainnet custody acceptance. [Immutable profile contract](MAINNET-PROFILE-CONTRACT.md), [candidate report](MAINNET-RELEASE-2026-10-18.md).

Planned asset support is public native-ETH/token observation and individually
reviewed manual transfers. Each supported token is identified by network and
contract, not its symbol. LP holdings require explicit protocol/standard
identification: a fungible receipt and an NFT position are different assets.
Unsupported positions remain view-only or unavailable. Displaying a holding
does not promise that it is transferable, redeemable or worth a quoted amount.

## What existing evidence covers

| Component | Established boundary | Not established for this standalone repository |
|---|---|---|
| Recovered Android baseline `0.2.3+5` | Separate native Sepolia ETH wallet; recorded minified-artifact crypto/vault/recovery execution on an API36 ARM64 emulator with 16 KB pages | Standalone mobile export/build, physical-device acceptance, full human backup, mainnet, ERC20/LP transfer or publisher signing |
| iOS `0.2.6+8` | Unsigned device compilation passed; four native SDK XCTest cases compiled for simulator arm64/x86_64, with zero executed | UIKit/Keychain/WalletCore iOS runtime acceptance, human backup, physical-device acceptance, publisher-signed archive or IPA |
| Current mobile source `0.3.0+10` | 275 default host tests + one historical opt-in iOS skip, 17 Ethereum controls, clean analyzer; isolated native/Dart profiles and EN/RU review copy | Device custody acceptance for this version, mainnet financial outcome, independent audit, publisher signing or store submission; see the candidate report for exact build evidence |
| Web `0.3.2` | 156 passing web tests; exact fifteen-asset public HTTPS release, browser address search and brandbook glass layout; separate external-wallet Sepolia transfer companion | Native mobile custody, complete portfolio/DeFi coverage, wallet P&L, independent security audit or store approval |
| Mobile ERC20/LP support `0.2.4+6` | Implemented manual standard ERC20 flow, native-derived calldata, bounded simulation and finalized event reconciliation | Public-chain token transfer outcome, independent audit, physical-device and iOS runtime acceptance |

The separate `0.2.5` public LP test used a memory-only SDK harness and verified
one finalized Sepolia transfer. It did not prove the native vault, human backup,
device authentication or the current mobile application's complete user path.
See the versioned receipts in [BUILD-REPORT.md](BUILD-REPORT.md). Current web
scope and the exact deployed manifest are in
[WEB-EXPLORER-RELEASE.md](WEB-EXPLORER-RELEASE.md); the read-only explorer remains
a web feature rather than a feature shipped in Flutter 0.3.0.

The recovered baseline is `BergMindset/yldx_mobile_card`, PR11 merge
`c93abe23b6f84635126fb4f65327506a12941dd0`. Its historical results do not
transfer automatically to new entry points, changed source, new binaries or a
website. The separate native-only mobile project has one standalone entry point
and no full-product modules. Current source, host, Android artifact/runtime and
iOS limitation evidence is recorded in [BUILD-REPORT.md](BUILD-REPORT.md), with
reproduction commands in [MOBILE-RELEASE.md](MOBILE-RELEASE.md). Web mocked-provider
cases are not a real wallet/chain acceptance result.
The original full product remains separately preserved.

## Features excluded from this launch boundary

- Server-held keys, recovery phrases, remote signing authority or account-based
  recovery of a seed.
- Automatic transfers, operator mandates, investment recommendations, swaps,
  bridges, deposits/redemptions or staking actions disguised as transfers.
- Arbitrary calldata, `approve`/permit flows, unlimited allowances and blind
  signing. A later proposal needs its own threat model and review.
- Cards, issuer/KYC/funding/settlement services and production account APIs.
- Hidden routes or remotely enabled investment features. Website copy, store
  listings, review notes and actual binaries must describe the same functions.

## Regulatory and store interpretation

MiCA recital 83 distinguishes non-custodial wallet software providers, while
Article 3 separately defines advice, discretionary portfolio management and
transfers on behalf of clients. Whether an actual service crosses those
boundaries depends on its operations, authority and territories. Token rights
also matter; exclusion from MiCA does not mean exclusion from other law.
[MiCA official text](https://eur-lex.europa.eu/eli/reg/2023/1114/oj/eng)

For the current Google declaration/country-form procedure, use
[the updated store notes](STORE-REVIEW-NOTES.md) (checked14 December 2026).
Non-custodial design alone does not establish a licensing exemption.
[Wallet policy](https://support.google.com/googleplay/android-developer/answer/16329703?hl=en),
[financial declaration](https://support.google.com/googleplay/android-developer/answer/13849271?hl=en)

Apple requires organization enrollment for cryptocurrency wallet providers,
complete reviewable functionality and truthful disclosure of features. Moving
a function to a website is not a policy or licensing workaround.
[App Review Guidelines, sections 2.1, 2.5.19 and 3.1.5](https://developer.apple.com/app-store/review/guidelines/)

No statement here grants a license, regulatory approval or store eligibility.

## Web0.7.0 local wallet candidate

The separate network-free `wallet-vault.html` adds user-controlled BIP39 creation/import, fixed Ethereum address derivation, backup challenge and password-encrypted local IndexedDB storage. Main Mini App/explorer and external-wallet transfer scopes above retain their restrictions; this is a distinct reviewed source surface. No server receives words/passwords, no Telegram-based recovery or ownership proof is created, and no web mainnet send/BTC/TON vault is enabled. Independent composition review and physical-device acceptance remain open. See [vault core](WEB-VAULT-CORE-REVIEW-2026-12-11.md) and [threat model](THREAT-MODEL.md).


## Web 0.8.0 installed review candidate — native ETH only

A same-tab public preparation screen and network-free password review complete
the local native-ETH Ethereum chain 1 source path: exact fee/recipient review,
offline signing, additive durable journal, one broadcast claim and exact
transaction/receipt/canonical-finalized reconciliation. Existing encrypted heads
and capsules are retained by a guarded v1→v2 migration. An unknown signature or
send cannot release its sender+nonce reservation or authorize automatic retry.
The recent-transfer list follows verified durable states, including pending,
finalized success, revert, cancellation and unresolved outcomes.

The server reports the actual `ethereumSendEnabled` capability. It defaults OFF;
public address reads remain separate from this narrow signed-byte relay. No
ERC20/LP/BTC/TON local signing, paid card/eSIM checkout, backend custody,
independent audit completion or store acceptance is added. The existing external
Sepolia/TON test workspaces keep their own explicit networks and restrictions.

RPC finality is a consistent observation from one configured provider, not an
independent light-client proof. The two documents share an origin; CSP and
at-rest handoff encryption cannot isolate against malicious same-origin code.
Nonce reservations are browser-local and do not provide cross-device
exactly-once after site data loss or recovery elsewhere. Physical iPhone and
Android backup/recovery/consent/lifecycle tests remain separate gates before
valuable customer funds. Source/build/publication identity is not deployment,
customer credit or financial settlement evidence.
