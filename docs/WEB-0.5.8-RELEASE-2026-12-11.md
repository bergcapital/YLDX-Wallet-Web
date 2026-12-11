# Web 0.5.8 — direct Telegram profile and mainnet asset sections

This source change removes mandatory Mini App welcome/registration friction.
Telegram launch identity and blockchain signing authority remain separate.
Production image, public acceptance and merge identities are recorded in the
separate final delivery evidence; this source note alone does not prove deployment.

## Entry and profile

- The Mini App opens Home directly. No seed, password or new registration form.
- Only a verified HMAC/freshness check on the private same-origin account service
  can choose the Telegram user's local profile namespace. SQLite stores one
  random account ID per dedicated bot/user pair; repeated launches and restarts
  reuse it. Revoked bindings do not reactivate automatically.
- Launch data stays in memory and travels only to the dedicated same-origin
  endpoint. It is not a URL, cookie, storage entry, log or public source input.
- Browser-only mode is separate. Invalid/expired Telegram launches fail closed;
  they do not inherit another local profile. Public watch addresses do not prove
  ownership or create funds.
- Local storage namespaces are convenience isolation, not a financial ledger or
  encrypted key vault. The account ID is an identifier, not a bearer credential.

## Tokens and DeFi/LP

Explicit Ethereum/Base mainnet reads reuse the existing public RPC/indexer ports.
They obtain native ETH and one indexed ERC20 page, then check at most three held
contracts against the canonical supported Uniswap v2 factory. A familiar token
name only prioritizes checks; it never establishes LP identity. Manual inspection
can check another supported contract. Canonical LP reserve composition uses exact
integer arithmetic. An LP with zero canonical balance is not a held position.

Per-asset source, indexed/canonical block and canonical block hash are retained.
Fetch/cache time is not a block timestamp or proof that indexed data is current.
Failed observations remain unavailable; old or unknown balances are not replaced
with zero. Other protocols, NFT positions and unexamined pages are outside
coverage, so the overall portfolio remains partial. USD valuation is unknown
without an accepted price observation. No provider/merchant balance fills it.

TON mainnet native/jetton/history reads remain available explicitly. The existing
TON/Sepolia test signing workspaces are preserved behind explicit developer entry;
their network checks and labels are not changed into mainnet claims. No new web
mainnet transaction, bridge, swap or custody implementation is asserted here.

## Provider progress and remaining gates

The original dedicated bot webhook/menu/avatar are live; a fresh owner `/start`
has durable SENT=1, message ID=8. That proves API delivery acknowledgement, not
human reading, Main Mini App BotFather setup or physical-client acceptance.

The original private eSIM connection verified two provider reads and 93 normalized
Italy supplier rows. A separate exact-image single-read check then validated those
real rows through the stricter catalogue transformation: **93 input rows, 50
returned plans, truncated=true, complete=false, quote=false, purchase=false**.
Its policy was ephemeral/synthetic for validation, not commercial approval. The
public retail runtime has not been activated by that diagnostic. Supplier funding,
production pricing/scope, authenticated payment attribution, order/delivery route
composition and owned-phone connectivity acceptance remain separate.

The owner supplied an existing Kripicard key; it was transferred only into a
root0600 server file/root0700 directory. No key is included here or in the web
snapshot. The provider UI shows identity review pending. Any actual read result is
recorded separately; no card create/fund/delete/freeze request was made. Merchant
cards must be mapped authoritatively to customers before private frontend access.
HTTP202 with a charged/pending card request must be reconciled by reference/order
ID, never retried as a fresh purchase.

Paid commercial services, independently reviewed security/legal scope, physical
iOS/Android/Telegram acceptance and publisher signing/store submission remain
open. All 242 native source files are preserved unchanged by this web change.

## Verification boundary

Focused tests exercise actual SQLite/HTTP restart/concurrency, signed synthetic
launches, cross-user isolation, revoke/expiry/shape rejection and public portfolio
classification/provenance/cancellation. Automated tests do not fund fixtures,
broadcast blockchain transactions or make paid provider orders. Independent peer
review and final exact-head/merged-main CI results are retained separately.

Private account/eSIM/bot code and operational credentials are excluded from the
curated public web source; the public frontend and its deterministic tests remain
Apache-2.0, with existing separate brand/dependency rights preserved.
