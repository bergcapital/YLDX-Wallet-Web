# TON mainnet indexed history — source candidate

This addition is an explicit public account-history view inside the existing TON
mainnet address lookup. It is separate from the local testnet transfer journal.
It does not connect a wallet, load a signer, submit messages, infer a transfer,
credit a recipient, establish finality or calculate profit. Source/tests/build
are not deployment or physical-device acceptance.

## Fixed public reader

The only new application capability is
`GET /api/ton/mainnet/transactions?address=<one nonzero lowercase basechain raw address>`.
No alternate URL, pagination, account list, message lookup, credentials or
customer identifiers are accepted. The upstream is exactly
`https://toncenter.com/api/v3/transactions` with `account`, `limit=21`, `offset=0`
and `sort=desc`. It uses anonymous GET, JSON Accept, a fixed project User-Agent,
no credentials and no redirects. [Official endpoint](https://docs.ton.org/api/v3/blockchain-data/get-transactions).

Official authentication documentation allows keyless reads at **1 request per
second**. The server shares its existing 1100ms TON Center budget across balance,
jetton and history readers; fresh cached reads do not spend another request.
A maximum 64-owner process cache expires each observation after 30 seconds.
A failure never falls back to expired data or an invented empty history.
[Authentication](https://docs.ton.org/api/v3/authentication),
[rate limits](https://docs.ton.org/api/rate-limit).

A bounded anonymous audit of a synthetic nonzero raw fixture returned HTTP 200
and one account-bound, non-emulated row. Raw response bodies were discarded;
no customer profile, signed message or financial action was involved. A separate
probe with the default library User-Agent returned HTTP 403. Availability is not
unconditional; this candidate uses an explicit project User-Agent and preserves
provider refusal as unavailable. No key, account or agreement was created.

The provider's linked [terms](https://toncenter.com/toncenter_gtc.pdf), updated
1 June 2024, include retrieval of public transaction history in section 2.2,
subject to sections 2.4–2.5 on own-site display, caching and redistribution.
This is a fixed own-site account view, not a resold data feed or unrestricted API
relay. These observations are not a blanket legal, redistribution or store approval.

## Output and lifecycle

The normalized envelope is `yldx.ton-mainnet-transactions.v1`, network `-239`,
requested address, exact source, observation/expiry, `transactions`, `complete`
and `truncated`. At most 20 rows are displayed. A 21st row establishes truncation
and is still identity-validated; no additional page is automatically requested.
Every row is bound to the exact owner and `emulated:false`, with a unique canonical
lowercase transaction hash and strictly descending uint64 logical time.

Only five row fields survive: hash, decimal-string logical time, uint32 UTC seconds,
exact decimal-string uint120 transaction fee in nanotons and `aborted` boolean or
null. A false aborted flag is not displayed as payment success. Message bodies,
comments, counterparties, account-state BOCs, address-book metadata and external
artwork are neither interpreted nor exposed. Empty rows only describe this
indexed page; they do not prove the account has never transacted. Indexing may lag.

Upstream raw JSON is bounded to 256KiB, normalized JSON to 16KiB. A total 8-second
server deadline settles even an injected transport that ignores abort. The client
has an 8.5-second deadline, exact owner/schema/bounds validation, 30-second expiry,
four complete locales and separate explicit load/refresh/cancel controls. Mount,
locale change and expiry do not fetch. Address edits, revoked consent, dialog
close and stale completions invalidate pending and visible history. Existing
mainnet disclosure explicitly covers indexed history; the testnet journal and
all native files remain unchanged.

No production deployment, credential, payment, account order, Main Mini App
configuration or App Store/Google Play submission is performed by this source work.
