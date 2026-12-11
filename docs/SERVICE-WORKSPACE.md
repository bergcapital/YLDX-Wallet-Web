# Integrated service workspace — web 0.5.0

The home has one ecosystem shelf, immediately after the four wallet actions.
Alpha Platform, White Label, Trading, Prediction Market, TerraSim and DeFiGuru VPN
open native pages inside the same Mini App. Each has working overview,
capabilities, readiness and back navigation. Existing platform/client books,
tenants and payment routes remain canonical; these pages create no replacement
customer account, investment book or financial data. The Alpha promotion reuses
the existing second landing character; the wallet balance retains its brain.

English is the default for a fresh local profile. Italiano, Español and Русский
are complete Mini App choices. Previously saved Russian preferences remain valid.
Language changes close stale modal copy; they do not change asset, network,
identity, transaction or payment authority.

## Local preparation and review

Commercial service screens support preparing a non-sensitive selection,
reviewing it, explicitly checking readiness, saving/reopening/editing/deleting a
local draft, cancelling and returning to the prior screen. Twenty bounded drafts
use their own versioned browser key; corruption, unavailable storage and stale
edits/removals are handled without overwriting newer choices or wallet journals.
Only service-specific primitive preferences are stored. No recipient username,
phone, PAN/CVV, recovery phrase, API key, password or promo-code text is saved.

| Screen | Working local selection | Execution gate |
|---|---|---|
| Cards | Existing visual collection and canonical DeFiGuru card module | Issuer/eligible route/terms and verified issuance; draft is not an application |
| SBP/top-up/QR/bank payout | Method and service preparation, review and draft | Approved payment partner, recipient, final quote, verified payment/bank result |
| eSIM | Thirty destination choices, region/search, review/draft | Confirmed live SKU, coverage, price, device eligibility and supplier fulfilment |
| Stars/Premium | Quantity/duration and self/gift choice | Verified recipient, permitted Telegram checkout and actual delivery |
| Steam | Region and selection draft | Supplier region/currency rules, quote, permitted payment and credit |
| Promo | Local format check and preparation; entered code is not persisted | Server validity, eligibility, budget and atomic redemption |
| Invitations | Ordinary app sharing | No referral earnings, levels or payment entitlement is asserted |

The default provider port returns `API_NOT_CONFIGURED`. It never manufactures a
price, quote, order, card, invoice, payment or delivery. Machine states are
separate from simple translated user messages. See [production API boundaries](SERVICE-API-CONTRACT.md).
The existing private eSIM supplier foundation remains separately mock-tested and
unmounted; credentials, authenticated orders, durable storage and fulfilment
acceptance are not established by this UI.

## Internal VPN

An explicit action reads sanitized public plans from the existing DeFiGuru VPN
service through one fixed same-origin GET route. Only plan id, duration, USD
price, device allowance, trial metadata and source/freshness fields are returned.
Payment routes, addresses, identities, devices and customer records are stripped.
The server forwards no incoming credentials and has bounded bytes, time, rate
and inflight work; stale plans cannot be selected as current offers.

Users can review a public plan inside Wallet. This creates no subscription,
trial grant, payment, device or VPN tunnel. Existing VPN login is bound to another
Telegram bot audience and origin. Wallet needs an additive verified-identity
integration preserving existing accounts, plus actual device import/revoke and
platform-payment acceptance. No transition to another bot is used by this screen.

## DeFi School and wallet navigation

This version has a working educational quiz with fifteen levels, four answers,
one-use 50:50 and hint, explicit next question, explanations, retry and completion.
Scores remain local to the open screen and have no monetary reward. The owner's
new video-based thirty-question expansion and post-reward service are subsequent
work, not functionality claimed for this release.

Wallet refresh failures preserve the last dated observation as stale/unavailable,
never a fresh zero. Full history identifies the public account, record and time.
Saved EVM addresses prefill the existing explorer through a strict fragment;
consent and manual search remain required. TON testnet addresses use the fixed
correct-network public explorer. Native Telegram Back closes the current inner
screen before leaving its tab; source/mocks do not replace real Telegram-device
acceptance. No new signed or funded transfer is claimed.

## 0.5.1 preparation

DeFi School expands to 30 four-choice lessons in four languages. The original first 15 are retained; the added questions are authored educational material informed by the old game video, not a purported exact transcription. Learning points have no monetary value. The interactive welcome uses only first-party mage/brain assets, real shell/image readiness, optional tap effects and reduced-motion support; no progress percentage or artificial minimum loading time is used.

The Post tasks screen supports platform/format preparation, memory-only public post URL validation, review and a separate local preference draft. It does not publish to social accounts. Campaign listing, submission and status ports remain unbound in production. No campaigns, funded budgets, approved claims, earnings or payments are invented. The optional server adapter must verify identity, campaign eligibility, proof, funding and an exact-once canonical reward ledger before any earned balance can be displayed.

| Module | Working without commercial credentials | Remaining binding |
|---|---|---|
| Wallet | External-wallet TON testnet workspace, public address/balance reads | Real Telegram/device acceptance; mainnet signing is separate |
| DeFi School | Local 30-question quiz, explanations, hints, four locales | No paid game or reward entitlement |
| Ecosystem | Six internal product overviews and capabilities | Verified existing-account data; books remain separate |
| VPN | Real sanitized public plans and local plan review | Additive Wallet bot audience/account policy, subscription and client acceptance |
| Cards | Existing canonical design/preorder module and local preparation | Issuer contract/API credentials, KYC/eligibility, funding and delivery |
| eSIM | Country navigation, local selection, mock-tested private provider adapter | Supplier credentials, live package catalogue, durable order/payment/delivery |
| Digital/fiat | Selection, review, local drafts and availability boundary | Supported provider, quotes, payment-policy compliance and delivery |
| Post tasks | Local preferences, public URL format review, local draft | Authenticated/funded campaign backend, proof verification, exact-once ledger |

A clickable screen is not proof of provider fulfilment. API_NOT_CONFIGURED/API_NOT_BOUND outcomes cannot become a paid order, delivered service or payable reward.

## 0.5.2 public card information

Cards can explicitly load the supplier’s public product fee parameters and country restrictions through `GET /api/cards/laso/terms`. This is an anonymous metadata capability only; account, eligibility, quote and issuing remain unbound. Data expires after 30 seconds and is then hidden until a new explicit read. No stale observation becomes a price guarantee. [API access audit and contract](PUBLIC-CARD-API-2026-12-10.md). DeFi School progress is based on actual correctly answered questions; animated feedback adds no points or financial claims.
