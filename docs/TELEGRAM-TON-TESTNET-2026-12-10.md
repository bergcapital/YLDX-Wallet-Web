# Telegram TON testnet candidate — 10 December 2026

Version 0.3.5 extends the existing source. It does not replace the recovered
Flutter/native application. Native source and its previous engineering artifacts
are unchanged; physical acceptance, publisher signing and store review remain
separate. Source/tests, hosted CI, installed website, actual external-wallet
approval and actual on-chain receipt are different evidence gates.

## Available source and boundaries

- `/ton-wallet.html`: explicit consent, official headless TON Connect picker,
  external-wallet testnet connection, manually requested public balance, receiving
  address/copy, exact native-transfer review, confirmation in the selected wallet,
  separate durable public journal, export and manual receipt lookup.
- `/miniapp.html`: retained read-only Ethereum/Base/Sepolia address portfolio,
  canonical Uniswap v2 LP reserve observations and optional provider pool APY.
  Pool APY is not realized wallet income. New same-origin navigation links the
  separate TON and services pages.
- `/services.html`: six RU/EN native expandable sections, search and categories:
  cards, fiat/SBP, eSIM, Telegram goods, Steam and referrals. Every provider/rule
  programme is unconfigured. No checkout, issuance, fulfilment or rewards occur.
- `service-domain.mjs`: pure, tested quote/order state machine. An intent,
  payment observation, delivery and refund are distinct. Idempotency/revision
  guards do not implement durable storage, verified callbacks, authentication or
  an activated order backend. Do not wire financial dispatch directly to it.

TON is fixed to testnet `-3`, basechain 0, one simple native message, exact
nanoTON, non-bounceable checksummed testnet destination, no payload or StateInit.
Review expiry is at most 60 seconds. Review requires a fresh public balance and
positive headroom; the external wallet must display and validate actual fees.
Mainnet TON, Jettons, swaps, arbitrary contract calls, approvals, bridging,
embedded key vaults and seed import/generation are not enabled here.

Creation/recovery happen in the user's external wallet. YLDX never needs the
recovery phrase or spending key for this flow. This is a scoped implementation
claim, not a guarantee against a compromised site, wallet, OS or supply chain.
Inspect the final wallet confirmation and never enter funded secrets in tests.

## Connection, privacy and dependency identity

The unmodified official SDK `@tonconnect/sdk@5.1.2` loads after consent plus an
explicit action from the exact versioned unpkg URL, with anonymous CORS, no
referrer and SHA384 SRI. The selected bytes match the npm archive: 217852 bytes,
SHA256 `345b153f25d5d13ca18ffe4feda1064f62c92e036cf2b90f0c50ff986ebda350`.
The picker retains the entire official wallet registry; only protocol capability
and transport availability affect connection. New registry bridge origins need
an explicit CSP review; no wildcard bridge permission is granted.

SDK analytics is explicitly off. SDK transport session keys live only in page
memory; they are not spending keys. No restoreConnection, ton_proof, Telegram
identity/authority or payment-account authentication is requested. The Telegram
SDK's own launch-data handling remains its separate trust boundary. No bot token
is present in the browser or source.

The public TON Connect manifest and 180px own-brand PNG have credential-free
public HTTPS/CORS metadata routes. Other APIs retain same-origin controls.
Only the TON page permits the pinned TON SDK and reviewed bridge origins in CSP;
standalone EVM/explorer/service permissions are unchanged.

Explicit GET reads go through YLDX hosting to fixed Toncenter testnet balance and
TonAPI testnet trace/block-header routes. No arbitrary URL, auth/cookie forwarding,
BOC upload, send endpoint or background polling is implemented. Toncenter uses
one global 1.1-second budget and a two-second bounded public balance cache. TonAPI
requests are spaced by at least 4.2 seconds, including block headers; errors and
rate limits remain unavailable, never zero or receipt success. Hosting may see
public address/hash query parameters and IP metadata; provider retention policies
remain separate. See the in-app consent and privacy page.

## Receipt evidence and unknown outcomes

The response BOC from the selected wallet remains in page memory. The official
core observation codec derives a TEP-467 normalized external-message identity
and checks the sender destination. Only that hash/public parameters are retained.
A submitted response is not a transaction hash or proof of receipt.

Manual lookup requests the hash, receives a bounded raw-only provider trace and
matching provider block headers with global_id -3. The browser parses original
transaction cells and checks transaction hashes/accounts, original outgoing and
incoming internal-message cell identity, exact value/recipient, timestamps,
plain native body, successful sender/recipient execution and no onward messages.
Parsed messages are not reserialized to establish their original hashes. Provider
JSON int64 amounts/lt are not used; exact quantities come from raw cells.

Only this narrow executed two-transaction profile can be marked
`observed-testnet-receipt`. Uninitialized recipients, contracts, multiple actions,
bounces, emulated/incomplete traces, malformed data and provider failures stay
unconfirmed. This is a TonAPI-observed testnet receipt, not independent consensus
verification, commercial fulfilment, accounting credit or a mainnet-finality claim.

Before dispatch, an awaiting-wallet reservation is durably saved/read back under
an exclusive Web Lock. Unknown outcomes survive reload and block repeat sends;
expiry, a balance change or missing indexer data cannot clear them. The normalized
hash cannot close two history records. A verified receipt is also saved before
releasing the local reservation. A newly fetched observation that the verifier returns as UNCONFIRMED removes
its current positive claim and reinstates the unknown barrier. A transport error
does not supply a new observation: the dated historical receipt is retained and
the lookup failure is displayed separately. Explicit wallet rejection is separate.
No automatic trimming or manual unknown override is supplied. Clearing browser
site data, switching browser/device or using another dapp bypasses this local
journal: it is not chain-wide replay protection or a global payment ledger.

## Shipped code and licence evidence

The browser observation bundle uses selected official `@ton/core@0.63.1` APIs.
The own wrapper plus seven MIT/BSD-3-Clause runtime components are inventoried
with full notices, exact source hashes, package archive pins and metafile in
`tool/ton-codec/`; no signing/mnemonic entrypoints or remote runtime imports are
included. Own application code is Apache-2.0; the derived bundle retains all
upstream licences. The raster brand icon retains the owner's separate brand scope.

The pinned isolated rebuild fetches only official registry archives, verifies
SHA512, runs no npm/lifecycle scripts and uses no credentials. Local macOS arm64
reproduction is recorded. Linux byte reproduction is a required hosted CI step;
claim it only from an actual successful run. Hash/SRI/reproduction are integrity
measures and do not replace an independent security audit.

## Acceptance still required

1. Owner configures the actual Telegram bot/launch URL after reviewing the
   applicable platform/operator agreements. No bot is registered by this source.
2. Test the actual published HTTPS manifest/SDK/complete registry and connection
   in real Telegram iOS and Android clients, including cancel, back, close/reopen,
   safe areas, injected/mobile transports and network switching. Browser viewport
   and synthetic SDK tests do not establish this.
3. With newly created **private disposable testnet wallets**, a human validates
   fresh balance, exact destination/amount/fees, external approval, known SDK
   rejection, lost response, reload, durable reservation and real matched receipt.
   Never fund public fixtures; never collect seed phrases, private keys or signed
   wallet payloads in screenshots/logs. Unsupported cases must stay unconfirmed.
4. Independent wallet/supply-chain review, operator/privacy/territorial review,
   support and incident procedures before any mainnet or commercial expansion.
   Self-custody alone establishes no universal licensing exemption.
5. Each service needs a real authorised supplier, approved countries/conditions,
   pricing/quote expiry, authenticated backend identity, durable CAS/outbox,
   verified callbacks, provider lookup, exact-once payment/delivery/refund records,
   support and end-to-end acceptance. Digital goods in Telegram require the
   applicable Stars checkout/support/refund flow, not a crypto replacement.
6. Native physical iPhone/Android tests, signed release identity, publisher
   accounts, disclosures, TestFlight/Play tracks and store review remain their
   separate release process. Website publication does not submit either app.

## Primary technical and platform references

- [TON Connect integration](https://docs.ton.org/applications/ton-connect/get-started)
- [Native transfer request](https://docs.ton.org/applications/ton-connect/how-to/send-transaction)
- [Message identity and lookup](https://docs.ton.org/applications/ton-connect/how-to/message-lookup)
- [Official wallet registry](https://github.com/ton-connect/wallets-list)
- [Toncenter balance RPC](https://docs.ton.org/api/v2/rpc/get-address-balance)
- [TonAPI documentation](https://docs.tonconsole.com/tonapi/)
- [Telegram blockchain guidelines](https://core.telegram.org/bots/blockchain-guidelines)
- [Telegram Bot Developer Terms](https://telegram.org/tos/bot-developers)

References document integration/policy constraints; they do not prove this
operator's legal eligibility, supplier rights, deployed receipt or store approval.
