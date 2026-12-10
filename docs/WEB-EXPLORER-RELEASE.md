# Public web explorer 0.3.2 — 18 October 2026

> 10 December 2026: web 0.3.3 adds LP reserve composition; see [the new candidate report](LP-COMPOSITION-2026-12-10.md). The 0.3.2 deployment and measurements below retain their original scope. A new source commit is not a new live deployment.

The website is deployed at <https://wallet.yldx.ai/> with valid public HTTPS.
The address explorer is <https://wallet.yldx.ai/explorer.html>. The separate
transfer workspace remains Sepolia only and uses an external browser wallet.
Neither website route accepts recovery phrases or private keys.

Version 0.3.2 applies the owner's supplied YLDX BrandBook: original outlined
wordmark and icon, violet `#6846F4`, graphite `#16181F`, and glass surfaces.
The nine browser JavaScript modules and all read/transfer policies are unchanged
from 0.3.1. The server adds only the exact wordmark SVG to its static allowlist.
See [BRAND-APPLICATION.md](BRAND-APPLICATION.md) for provenance and accessibility
fallbacks. Mobile remains 0.2.7+9; this is a web visual release.

## What is implemented

Paste a public hexadecimal EVM address, choose one network and explicitly allow
the public search. No wallet connection, ownership proof, account or signature
is required. Results stay in page memory; changing the address/network,
revoking consent or clearing results invalidates pending observations. There
is no background polling. The server has no custody, signing or account backend.

| Observation | Implemented coverage and limitation |
|---|---|
| Native ETH | Base, Ethereum and Sepolia; correct RPC chain and canonical block checks |
| ERC20 discovery | Ethereum Routescan and Sepolia Blockscout; up to three manual pages of 50 rows, with bounded/validated metadata and quantities |
| Base ERC20 discovery | Blockscout is currently unavailable; explicitly shown as unavailable, not an empty portfolio. A known contract can still be inspected through RPC. |
| Address activity | Normal indexed transactions involving the address; up to three manual pages. Internal calls, token-only events and full account history are not established. Indexer status is not finality. |
| Manual contract inspection | Exact `balanceOf` and decimals on the chosen network. A symbol or name is not proof of token/LP identity. |
| Fungible LP identification | Canonical Uniswap v2 factory registration, ordered underlying contracts, owner balance no larger than supply, v2 decimals, supply and reserves at one block, with canonical-block recheck |
| Pool APY | Separate explicit DefiLlama request; unique chain/protocol/underlying-contract match. Ambiguous, unsupported, failed and testnet results remain N/A. The server caches only supported pool fields for at most five minutes; the public response contains at most two matching rows, with provider-fetch time and cache age. The full 11.3 MB provider catalogue is never sent to the browser. |
| Wallet return | N/A: historical deposits, withdrawals, prices, realized P&L and fees have not been reconstructed. Pool APY is not wallet performance. |

No NFT/concentrated-liquidity positions, staking/gauge discovery, swaps,
approvals, investment recommendations, automatic rebalancing or multi-chain
portfolio total is claimed. Unknown or malformed indexed rows are omitted with
a visible count. Fiat valuation is not implemented.

## Verification and exact release

The fifteen public assets are bound by the deployed [release manifest](https://wallet.yldx.ai/release.json):

`3ec06830c9249a44310c9889941fab9b66205a26150c5c03f010b39a73cbb9be`

The current web suite has **156 passing tests**, including all 128 preserved
transfer/history cases. Independent peer review reproduced and then verified
fixes for asynchronous proxy concurrency and contradictory LP balances.
Browser testing found and fixed native `fetch` receiver binding and hidden
pagination controls. Desktop and 390-pixel mobile layouts were checked.

Baseline 0.3.1 read-only checks retrieved Ethereum balance plus two pages each of 50
tokens and 50 normal transactions; Sepolia balance, two tokens and two
transactions; and Base native balance with unavailable discovery kept visible.
A genuine Ethereum USDC/WETH Uniswap v2 pair was verified at one block and its
uniquely matched external pool APY was retrieved. Those reads do not establish
future provider availability, full coverage, token value or wallet profit.
No search test signed or sent a transaction.

## Hosting and privacy boundary

The deployment uses an official Node 24 Alpine image pinned to digest
`sha256:44fce696f38ba8c987c4db89954051000bbd05ffd8d8659ba15ed4a8602e937f`.
Only the fifteen public assets, their manifest and the self-contained server
enter the image. Mobile source, Git history, tools, publisher material and
secrets are excluded. The dedicated container is non-root, read-only, bounded
to 256 MiB/0.5 CPU and has no published host ports. Caddy serves only the new
hostname; all 25 other routes were preserved and ingress was not restarted.

Mainnet RPC writes/signing, arbitrary URLs/calldata, user credentials and
cross-site API calls are rejected. Upstream responses have deadlines, content
and size limits; proxy concurrency and request rate are bounded. The companion
has `connect-src 'none'`; the explorer has `connect-src 'self'`. Public queries
go through YLDX hosting to fixed public services. Hosting receives browser IP
and requested addresses; upstreams see public queries and server IP. The wallet
host's access logger discards request records; this is not a blanket promise
about infrastructure, upstream-provider or operating-system retention.

The repository remains private for audit. The public web manifest and served
JavaScript can be inspected; this is not a declaration that all recovered
mobile code has cleared publication rights or passed an external security audit.

## Reproduce and deploy

```sh
npm test
npm run build
npm run serve
```

Open `http://127.0.0.1:3891/explorer.html`. The public-read server requires Node
24 and no external packages. Tests use controlled fixtures; public reads above
are separate evidence. Production inputs are in `deploy/Dockerfile.wallet`,
`deploy/compose.wallet.yml` and `deploy/Caddyfile.wallet-proxy`. Append only the
wallet host to a freshly verified existing ingress; never replace its complete
configuration. Pin source/assets/server/image hashes, validate the new config,
retain a private rollback copy and verify public TLS, headers and file hashes.

Provider references: [Routescan address API](https://routescan.io/docs/api/addresses),
[Blockscout API migration](https://docs.blockscout.com/devs/apis),
[canonical Uniswap deployments](https://developers.uniswap.org/docs/protocols/v2/deployments),
[Uniswap v2 yield adapter](https://raw.githubusercontent.com/DefiLlama/yield-server/master/src/adaptors/uniswap-v2/index.js).
Free provider availability is not an SLA; adapters need maintenance when their
interfaces or access policy change.
