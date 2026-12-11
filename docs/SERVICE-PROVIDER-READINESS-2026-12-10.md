# Service integration readiness — deployed web 0.5.4

[Actual 0.5.4 delivery and remaining gates](TELEGRAM-VISUAL054-DELIVERY-2026-12-10.md).
The dedicated private bot source/runtime candidate is merged but not activated;
its missing owner token and Telegram acceptance are separate from web delivery.

This inventory separates public information APIs from customer accounts, paid
orders and verified delivery. A catalogue response does not enable purchases. The USD headline is separate
from native quantities; no unconfigured fiat-price or cross-chain valuation is
implied.
No registrations, contracts, payments, issuer accounts or reward funds were
created by this work. English is the default; English, Italian, Spanish and
Russian use the same service screens and selection workflow.

| Module | Working integration / existing capability | Remaining connection gate |
| --- | --- | --- |
| TON | Explicit mainnet native-balance read and indexed jetton-wallet/account-history reads, exact requested owner, atomic balances, bounded list, observation/expiry and incomplete-list state. External TON Connect native transfers remain testnet only. | Mainnet signing, jetton transfers and independent physical-device/security acceptance are separate work. Indexer data is not ownership proof or a complete fiat valuation. |
| EVM / LP portfolio | Existing read-only Ethereum/Base/Sepolia address explorer, token observations and supported Uniswap v2 LP reserve/share calculations; optional protocol APY is separate from wallet return. | Unsupported protocols and unknown/unavailable data remain explicit. No automated investment, rebalance or wallet-profit claim. |
| Cards | Laso's three anonymous public terms endpoints; canonical DeFiGuru paid-preorder aggregate API. The existing card-design/preorder module is linked separately. | Actual issuing, card-account authentication, eligibility, customer verification, funding, refunds and approved resale/programme agreement. A paid preorder is not an issued card. |
| VPN | Existing DeFiGuru public plan API displayed internally. | Customer authentication, actual subscription order, entitlements, delivery and tunnel acceptance. Public prices do not grant a VPN subscription. |
| eSIM | Existing server-side eSIM Access transport/provider/coordinator, signature and uncertain-outcome tests; destination selection/local drafts. | Provider AccessCode/SecretKey, approved reseller terms, catalogue/pricing acceptance, funded authorised order budget, authenticated owner delivery, installation/usage/refunds. Never mount purchase routes without these prerequisites. |
| Telegram Stars / Premium | Local selection and reviewed drafts. Telegram shell/navigation is separate from bot-side identity. | Owner bot token on the server, validated initData, canonical orders, XTR checkout for digital goods, successful_payment verification, exact delivery and refunds. getAvailableGifts is token-authenticated catalogue data, not Stars resale. |
| Steam / gift cards | Region/product selection and local drafts. | Approved distributor credentials, current region/currency catalogue and quote, allowed checkout, idempotent order/unknown reconciliation, verified credit/delivery and refunds. Steam's public developer catalogue is not a wallet top-up API. |
| Fiat / SBP / bank withdrawal | Selection, preparation/review and isolated local drafts. | Contracted payment provider, supported operator/customer territories, exact live quote, authentication, payment callbacks, reconciliation, refunds and banking acceptance. |
| DeFi School | Thirty questions with four answers in each of four languages, explanations, 50:50, hint, progress and reduced-motion support. | Free learning is live. No funded prizes or wallet balance accrual. |
| Post rewards / referrals / promo | Public-post format checks, local preparation; ordinary app-sharing link; no promised accrual. | Authenticated participants, approved campaigns/rules, funded budget, server-side proof/anti-duplication, canonical accrual ledger and authorised payout delivery. |
| Ecosystem products | One product shelf and six internal product pages. | Product-specific account APIs/entitlements remain separate; this shell does not establish client accounting or access to another product. |

## Provider decision and official sources

- **Cards:** retain Laso for anonymous information only. Its `/get-card` is
  documented for the caller's own use and the card is non-transferable. Do not
  resell cards through a shared master account. Evaluate an approved issuing
  programme with [Kripicard](https://home.kripicard.com/api),
  [Sovrae](https://sovrae.io/), [Rain](https://docs.rain.xyz/) or an explicitly
  authorised partner. API-access advertising is not a confirmed total launch
  cost. [Laso OpenAPI](https://laso.finance/openapi.json).
- **eSIM:** eSIM Access is the implemented adapter candidate, not an activated
  reseller account. Current documented HMAC credentials are required even for
  package-list reads; there is no verified anonymous purchase API or sandbox.
  [Official API](https://docs.esimaccess.com/). Commercial comparison and draft
  outreach remain in ESIM-PROVIDER-COMPARISON-2026-12-10.md.
- **Telegram:** use the owner's existing bot and official server API; never put
  the token in browser assets. [Gifts catalogue](https://core.telegram.org/bots/api#getavailablegifts),
  [digital-goods payments](https://core.telegram.org/bots/payments-stars).
- **Digital goods:** evaluate a contracted distributor, such as
  [Reloadly](https://docs.reloadly.com/gift-cards/Orders/Order-Gift-Card).
  Its sandbox and authenticated catalogue do not establish our pricing or
  permission to sell. Steam's key-authenticated
  [store catalogue](https://partner.steamgames.com/doc/webapi/IStoreService)
  and [item-price API](https://partner.steamgames.com/doc/webapi/ISteamEconomy)
  do not provide Steam Wallet funding.
- **TON:** the exact fixed production endpoint is
  `https://toncenter.com/api/v3/jetton/wallets`, restricted to one validated
  owner and at most 51 upstream rows / 50 displayed rows. No arbitrary URL,
  remote token artwork or metadata fetch is allowed.
  [Endpoint and anonymous rate limit](https://docs.ton.org/api/v3/jettons/get-jetton-wallets),
  [production origins](https://docs.ton.org/api/v3/overview).

Official-source review: 2026-12-10. No provider email was sent. Unavailable
credentials cannot be replaced with mock success, public fixtures, another
bot's credentials or customers' wallet authority.

## Acceptance order for commercial modules

1. Bind the real operator/provider programme and server-owned credentials;
   establish permitted products, territories, fees and customer terms.
2. Add authenticated account/capability reads and a persistent canonical order
   store. Validate Telegram initData on the server where applicable.
3. Obtain a live, expiring, exact quote. Require explicit customer confirmation
   before a paid action; preserve idempotency and uncertain-outcome reservations.
4. Verify provider payment and delivery independently, reconcile retries and
   refunds, protect delivery secrets, and test the actual supported devices.
5. Enable only the accepted module. Preserve source, release and deployment
   identities separately from commercial and store-readiness evidence.

The YLDX bot's Main Mini App/menu and actual Telegram launch still require a
verified owner-token setup; previous API acknowledgements did not prove that
configuration. Current web publication is not proof of bot registration or
App Store / Google Play acceptance. Native binaries were not rebuilt by this
web release.
