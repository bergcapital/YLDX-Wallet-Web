# Manual token transfer contract

This milestone extends the existing Sepolia native ETH path to fungible ERC-20
tokens, including LP tokens represented by ERC-20 contracts. The LP marker and
symbol are user supplied metadata, not protocol verification or a valuation.
NFT positions, approvals, permits, swaps, arbitrary calldata and automatic rebalancing are outside this milestone. The initial milestone was Sepolia-only; mobile 0.3.0+10 applies this same typed intent to an isolated, immutable Ethereum build profile. See [MAINNET-PROFILE-CONTRACT.md](MAINNET-PROFILE-CONTRACT.md) for the exact handshake, chain binding and storage boundaries; the web companion remains Sepolia-only.

## Native protocol

The existing ETH draft retains its exact ten fields. An ERC-20 draft adds only
`kind: "erc20"` and `token`, whose exact five fields are `contract`, `recipient`,
`amount`, `decimals`, and `symbol`. Amount is a positive canonical uint256 decimal
string in base units; decimals is an integer from 0 through 36. Symbol follows
the local registry's bounded ASCII format and is explicitly unverified.

The EVM `to` is the contract and native `valueWei` is zero. Native code derives
the sole permitted calldata: `a9059cbb`, followed by the padded recipient and
amount. No arbitrary input data crosses this interface. The contract and
recipient must be ordinary nonzero addresses outside the reserved low-address
range; contract differs from sender and recipient. Gas is bounded from 21,000
through 3,000,000; existing chain, fee, nonce, expiry and authentication rules
remain. Native ETH uses an exact-intent live estimate with a rounded-up 20% margin,
bounded to 21,000–300,000 gas, and empty calldata. The estimate binds sender,
recipient, amount, nonce, chain, type and reviewed fees. A later estimate above
the reviewed limit blocks authentication/signing/broadcast at the corresponding
refresh fence; a signed/reserved failure is not treated as safely retryable.
This supports Sepolia state-creation gas after Glamsterdam without allowing ETH
contract calls; the recipient-code guard remains. See the
[current acceptance report](IOS-LP-ACCEPTANCE-2026-10-18.md).

The protected native review includes full sender, contract, recipient, exact
amount and base units, precision, unverified symbol, network and maximum ETH
fee. Native and Dart independently bind the complete signed transaction,
including calldata, to that review. Recovery phrases, entropy and private keys
remain within native custody; journals contain only public metadata.

## Network and reconciliation

Public RPC access requires explicit consent. Preparation and confirmation
re-read bounded contract code, precision, balances, gas estimate and a strict
successful transfer simulation. A token without the supported ABI responses
is rejected. Revocation, lifecycle changes and review expiry invalidate work;
uncertain submission never triggers an automatic retry.

A transaction hash means submission only. Reconciliation binds the actual
transaction to its reviewed sender, chain, nonce, contract, zero native value
and exact calldata. It checks canonical block membership, receipt status and
the contract's exact `Transfer(from, recipient, amount)` event. A successful
EVM receipt without the matching event must not be displayed as token credit.
These checks trust the selected RPC/provider and contract; they do not prove
economic value or honest token behavior. Reorg and unavailable evidence retain
the applicable unresolved transaction fence.

Token terminal admission requires a finalized block anchor on web and mobile.
Legacy web records lacking a reserved nonce cannot be cleared using an older identical
transaction. Native mobile retains its durable nonce reservations and existing
canonical context floors. Source tests, SDK tests, native runtime, public-chain
outcomes and store approval are separate evidence categories.

References: [ERC-20](https://eips.ethereum.org/EIPS/eip-20),
[Ethereum JSON-RPC](https://ethereum.org/developers/docs/apis/json-rpc/).
