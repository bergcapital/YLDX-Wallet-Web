# Integrated Telegram Mini App 0.4.2

## Scope

The existing YLDX Wallet web repository is continued, with the 0.3.5 transfer
engine and native source preserved. The new `/` desktop terminal and `/miniapp.html` share one responsive app with home,
services, activity and local profile navigation system with native accessible
sheets. `/portfolio.html` preserves the previous public EVM/LP view.
`/ton-wallet.html`, `/explorer.html`, `/services.html` and the separate Sepolia
workspace (retained at `/sepolia.html`) remain compatible. The main entry is mobile first, with YLDX
violet/graphite tokens, translucent surfaces and reduced-motion/transparency
fallbacks. The original DeFiGuru neural-brain art is reused unchanged, with the original YLDX wordmark retained. The Mini App opens an immediately dismissible welcome screen; it does not simulate loading, delay wallet access or grant connection authority. No competitor artwork or video frames are shipped.

## Working independent features

- Home with explicit external-wallet connection, unknown balance until read,
  native TON units, address, manual refresh and in-memory hide-balance control.
- TON **testnet only** connection/receive/copy/native-transfer review and wallet
  confirmation, local durable public history, unknown-outcome reservation and
  narrow provider receipt reconciliation from the existing repository. No SDK
  or wallet auto-connection on mount. No seed, private key or signed BOC saved.
- Local RU/EN, dark/light/system, preferred-currency and reduced-motion settings.
  Currency is a saved preference: no invented FX conversion or portfolio value.
- Chain-bound public watch-address book (TON testnet, Ethereum, Base, Sepolia),
  exact validation, export and own-key reset. No cross-tab ledger atomicity or
  identity proof is implied. TON/EVM transfer journals are not reset here.
- Services navigation/search/categories and individual screens for cards,
  SBP/top-up/QR/bank withdrawal, eSIM countries, Stars/Premium selection, Steam,
  sharing, promo-format checks and testnet onchain transfers.
- Local memory game with no money, stakes, rewards, referrals or saved score.

## Explicit missing services

The existing YLDX card preorder module is preserved through its canonical DeFiGuru
URL: https://defiguru.ai/services/wallet?brand=yldx#wallet-card-design. The retained
Flutter CTA and ordinary card-order source point to that same module; no second
sale ledger or copied checkout is introduced. A read-only browser check showed
the YLDX design/preorder screen. No wallet was connected, signature requested,
order created, payment sent or issuance verified by this review. Mini App card
previews have no assigned issuer, number, payment network, price or limit. Final
design and terms are chosen in the existing module, on its own origin.
Country search is a navigation list, not confirmed eSIM coverage or plans.
Stars/Premium options are local drafts, without prices or recipient collection.
Promo format does not prove validity or apply a discount. Sharing the public app
URL grants no referral entitlement. Banking, QR and digital services do not
accept payment or create orders. Missing prerequisites are visible at the action.

The service-order state machine remains preparation, not a deployed authenticated
backend. Needed: operator/territory and rights review; signed provider contracts;
server-held provider credentials; quotes with expiry, currency and exact amounts;
verified Telegram initData backend identity; idempotent order persistence;
authenticated callbacks; payment/fulfilment/refund reconciliation; support and
retention policy. Telegram digital-goods policy must be checked before activation.
Do not enable a paid control solely because its front-end screen exists.

## Trust and publication

New application code is Apache-2.0. Existing YLDX brand marks remain separately
licensed; existing TON codec MIT/BSD notices and SDK pins are preserved. No new
third-party dependency is introduced. Public export is allowlisted from Git
objects: no private history, infrastructure credentials, video, customer profiles,
reference screenshots or publisher signing material.

Open source permits inspection and reproduction. It is not a guarantee of no
vulnerabilities, endpoint correctness, wallet/provider integrity, legal exemption,
independent audit, loss recovery or publisher approval. A compromised web release,
browser, Telegram client or external wallet remains a trust boundary. Users must
verify chain/address/amount/fees in their external wallet. App settings are not
biometric protection or authenticated sessions. No Google/Apple/Telegram account
linking, remote device sessions or push permissions are claimed.

## Acceptance still required

1. Actual Telegram iOS and Android launch with configured bot/domain and verified
   issuer/operator identity where relevant; small-screen/keyboard/safe-area and
   accessibility review on physical phones.
2. An isolated owner-operated test wallet: cancel/approve/timeout/reload, exact
   sender/recipient/amount/fees, external-wallet disconnect, public receipt lookup,
   unknown-result barriers and no repeated transfer after ambiguous outcomes.
   Automated offline fixtures are never funded or submitted.
3. Independent security and dependency review, publisher rights, territory and
   policy review, production monitoring and incident/rollback procedure.
4. Provider-backed services only after end-to-end delivery/refund evidence and
   support readiness. No fake service completion or commercial test charges.
5. Native iPhone/Android physical acceptance, signing, publisher accounts,
   accurate store disclosures/assets, TestFlight/Play tracks and review. This web
   release does not complete or alter the native store-readiness evidence.

Local/CI tests and ordinary-browser screenshots prove their stated scope only.
Source publication, merged PRs and deployment are separate from physical-device,
real-wallet approval, provider delivery and store acceptance.


## Visual update 0.4.1

The home prioritizes a large balance, neural-brain art and larger card artwork.
Repeated service availability captions are replaced by category labels; real
availability remains visible at the service action. Cards use one larger preview,
five compact finish choices and native expandable conditions. Existing card-module
handoff and all transfer guards remain unchanged.

The disconnected initial screen displays 0 with an explicit unconnected hint.
This initial UI is not a network observation and is never written to the wallet
snapshot. A connected account without a fetched valid balance remains unknown.
An observed zero stays zero with its observation time. Hidden balance stays masked.

## Home and mainnet observation update 0.4.2

The home uses four primary actions, three original-art promotions, a ten-service grid and bounded local history. The old card preview, TON asset row and public explorer are retained in an expandable workspace. Exchange and commercial-provider screens still disclose missing fulfilment. The install promotion offers manual guidance, plus an explicitly clicked home-screen shortcut request only on supported Telegram 8.0+ clients. It never simulates App Store/Google Play availability or confirmed installation.

A separate public TON mainnet balance sheet accepts only a checksummed mainnet or canonical basechain raw address, requires separate public-read consent and reads a fixed same-origin GET projection from Toncenter. Unknown/error data never becomes zero. Exact quantities and observation time are displayed only in that read-only sheet. No connection, signing, journal mutation or ownership assertion follows. Mainnet TON transfer, Jettons and arbitrary execution remain unavailable. API cache keys separate the mainnet and testnet observations.

[Telegram launch setup and actual remaining owner action](TELEGRAM-LAUNCH-SETUP-2026-12-10.md). An eSIM server integration foundation is being prepared separately; provider credentials, payment verification and live fulfilment are separate from this UI.
