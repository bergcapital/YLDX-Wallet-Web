# Web 0.5.9 — covered-asset USD valuation

This source revision extends the existing direct-entry YLDX Wallet web and Telegram Mini App. Deployment and real-phone acceptance require their own recorded evidence. Native source, signing, journals and commercial services are not activated by this change.

## User behavior

An explicit public Ethereum/Base portfolio read first obtains exact asset quantities, then requests indicative USD prices for supported asset IDs. Tokens and canonical Uniswap v2 LP positions remain separate. The approximate headline is **Priced assets**, not a complete wallet balance. Missing prices and incomplete discovery remain visible; failures do not become zero. An untouched initial $0 display is presentation, not a financial balance.

Canonical LP value sums supported underlying quantities at the observed block. It is not a redemption quote, realized yield, account credit or proof of ownership. LP quantities rounded below one supported base unit remain unpriced. Raw `totalUsd` and per-asset `usdValue` observations stay null; a separate valuation records its provenance and coverage.

The browser preserves older asset observation times after manual contract inspection. A new price does not refresh an old quantity. Expiry removes stale values without automatic polling. Changing account, address or network cancels and invalidates late work. Balance masking covers token and LP quantities, values, underlying legs and share details. Four existing locales are retained.

## Price trust boundary and speed

The fixed anonymous route is `GET /api/prices/current?assets=...`. Only native ETH's known feed identifier and Ethereum/Base contract identities are admitted, maximum60 unique IDs. No wallet address, Telegram launch data, cookies, incoming authorization or arbitrary URL is forwarded. The fixed upstream is DefiLlama's free public current-price endpoint. Public primary references: [API source reference](https://github.com/DefiLlama/api-docs/blob/main/llms-free.txt), [token pricing and confidence](https://docs.llama.fi/list-your-project/how-to-request-token-pricing).

Server controls include an8-second deadline,128KiB response limit, strict UTF8/JSON, one live upstream slot, a one-second request budget and64-entry cache. Cache hits preserve the original observation and expire within30seconds. The browser independently bounds its request/body. Unknown or throttled price data does not remove previously obtained asset quantities. There is no package installation, remote token artwork or periodic background refresh.

Prices older than15minutes, confidence below0.9, decimal mismatch and unsupported precision are discarded. Quantity freshness is separately limited to60seconds. Native/token value arithmetic uses exact decimal strings and BigInt, with two-decimal display and a positive-under-one-cent indicator. These controls do not establish that provider data is correct, complete or independently verified.

## Reproduction

Use Node24. No npm dependency installation is needed:

```sh
node --test test/*.test.mjs
python3 -B -m unittest discover -s tool/tests
python3 -B tool/verify_public_source.py
node tool/build.mjs
```

The build contains62 exact browser assets. Source tests use synthetic providers and public test addresses; they do not issue cards, buy eSIMs, sign transactions, credit accounts or broadcast.

## Commercial readiness

Public card/VPN terms and existing canonical preorder aggregates remain separate from customer issuance and delivery. The private owned-card reader and authenticated eSIM HTTP flow are excluded from this public snapshot. They are tested server integration boundaries, not configured production commerce. A signed Telegram profile alone grants only the account read operation, never card/eSIM commercial permission.

Cards still require the accepted provider programme, actual nonempty response contract, canonical owner/card mapping and permitted issuing/funding/reconciliation routes. eSIM still requires approved retail/channel/territory policy, canonical settled-payment consumption, managed production stores/keys, procurement budget, reconciliation/refunds and a real purchase-to-install/connectivity acceptance. No fake balance, offer, payment or delivered state is used to bridge missing prerequisites.

The30-question DeFi School remains local/nonfinancial. Other supplier services, reward payouts, mainnet web signing, native physical acceptance and store submissions have separate gates. Open source is inspectable implementation, not an independent security audit or an absolute security guarantee.

## Integrated local verification

The full integrated source suite passed **1157 Node tests and157 Python tests**, zero failures or skips. The static web build produced62 exact assets. Independent focused reviews passed147 frontend checks,30 price/HTTP checks and20 deployment-operator regressions; findings about clock rollback, private error text and last-moment runtime drift were corrected. The private eSIM HTTP flow includes recovery by original idempotency key after timeout, quote expiry and restart without a new supplier purchase. These are source/local proofs, not production commercial fulfilment.

The final source additionally separates client calculation time from server observation time. A permitted server clock lead up to30seconds no longer suppresses fresh valuation. Client clock rollback still denies display, original quantity age is retained and price display cannot exceed30seconds from the client calculation. This correction was prompted by actual public-browser acceptance after the initial0.5.9 installation.
