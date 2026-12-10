# Service API boundaries and integration contract

The public Mini App has no authenticated commercial order backend. Its local
selection/draft workspace is useful without a provider and must remain distinct
from a quote, reservation, application, order, payment or delivered product.
The default provider port returns `API_NOT_CONFIGURED`; client preferences,
URL parameters, Telegram presentation fields or browser storage never enable
checkout. The existing `service-domain.mjs` contains pure guarded quote/order
transitions for future server integration, not a deployed ledger.

## Required server boundary

These routes are a proposed integration contract, not installed HTTP endpoints:

| Operation | Required result and checks |
|---|---|
| `GET /api/services/capabilities` | Server-approved service/territory/platform/payment-rail readiness, source time and unavailable reasons. A country list is not coverage. |
| `POST /api/services/quotes` | Validated SKU/options, exact integer amount/asset/network/currency/fee, provider and quote identity, expiry, cancellation/refund terms. No provider means no quote. |
| `POST /api/services/orders` | Verified customer session, fresh accepted quote, explicit confirmation, canonical durable idempotency key and authorization. A retry resolves the same order. |
| `GET /api/services/orders/:id` | Authorized customer readback, independently recorded payment, delivery and refund observations, immutable source/event references and unknown/stale reasons. |
| `POST /api/services/orders/:id/cancel` | Cancel only a cancellable state. Unknown payment/delivery requires reconciliation before another attempt. |
| `POST /api/services/orders/:id/refunds` | Approved refundable amount and policy, own idempotency key, exact provider receipt and customer readback. A request is not a paid refund. |
| Provider callback ingress | Authenticate the exact raw payload and provider, deduplicate event/receipt identities, reject mismatched order/amount/currency/network, apply canonical transitions atomically with an outbox. |

Server authentication must verify raw Telegram init data, freshness and replay
before creating identity or session. OAuth identity must be verified server side;
linking/unlinking and device revocation need explicit authenticated flows.
`initDataUnsafe`, a Telegram display name, a wallet address or a local alias is
not authentication or proof of ownership. Credentials remain on the server;
no provider key, token, PAN/CVV, recovery phrase or signing secret belongs in
public code, URLs, telemetry, browser drafts or exported diagnostics.

## Service-specific prerequisites

| Service | API and operational prerequisites before enabling execution |
|---|---|
| YLDX Cards | Approved issuer/processor, eligible territories, identity checks, fees/limits/terms, issuer-hosted sensitive fields and PIN/3DS/freeze flows, verified issuance/readback. Keep the existing canonical DeFiGuru module; do not create a second card sale ledger. |
| SBP/top-up/QR/bank payout | Approved bank/payment partner and supported routes; verified recipient/QR; fresh final quote; canonical payment receipt, bank-result reconciliation, cancellation/refund/support. An onchain transfer is not bank credit. |
| eSIM | Supplier catalogue with confirmed countries/SKUs, device requirements, quote validity, permitted payment, idempotent issue/top-up, protected activation delivery, actual activation/status and refunds. The private mock-tested eSIM foundation is unmounted and is not production fulfilment. |
| Stars/Premium | Platform-compliant Telegram digital-goods channel, authenticated recipient validation, exact invoice/quote and server-confirmed purchase/delivery/refund. Never silently substitute crypto or bank payment for a required Stars flow. |
| Steam | Supplier-confirmed region/currency/account rules, allowed funding rail and exact credit/fee, server-side delivery evidence, unsupported-region handling and refunds. Never request a Steam password. |
| Referrals | Approved funded programme/terms, verified participant identity, anti-abuse and immutable pending/earned/revoked/paid ledger. Sharing a normal app link creates no reward. |
| Promo code | Server validity, budget, expiry, eligible SKU/territory/customer and atomic one-use redemption tied to a confirmed order. Local syntax validity is not a discount or entitlement. |

The current TON testnet transfer journal stays separate. Quote/order code must
not bypass external-wallet review, change the network, release unknown-outcome
reservations or turn a local service draft into a blockchain send. Mainnet public
address observation remains separate from signing and financial execution.

## Acceptance before enabling a supplier

For each enabled service, prove verified identity → live provider quote → explicit
review → idempotent order → authenticated receipt → canonical order readback →
actual delivery/activation/credit → customer-visible result. Exercise cancellation,
timeout, late duplicate callback, changed price, wrong identity/amount/network,
partial/unavailable delivery, refund and unknown-outcome recovery. Mock tests,
source merge, a loader, HTTP 200 or an open screen do not establish fulfilment.
