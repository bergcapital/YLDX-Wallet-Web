# Ethereum transfer preparation and offline signing — source foundation

> Historical12December checkpoint retained. Web0.8.0 candidate now connects
> this foundation through a separate public adapter, network-free vault review,
> durable journal and an OFF-by-default relay. Installed0.7.1 remains a separate
> checkpoint. [Current flow and gates](WEB-ETHEREUM-SEND-2026-12-14.md). The
> historical counts and hashes below have not been rewritten.

Status: **SOURCE_ONLY_NOT_ACTIVATED**. These modules are intentionally absent
from the74-file static release and are not imported by the deployed Mini App,
vault page or existing Sepolia workspace. Installed web0.7.1 has no local-vault
send button or enabled mainnet broadcasting. No network request, real wallet
secret, funding or transaction is needed for the offline tests below.

This foundation is the next part of local Ethereum sending. It is not a
completed wallet transfer flow, financial acceptance or an independent audit.

## What the source does

`web/ethereum-transfer-domain.mjs` accepts exact plain-data fields, copies them
without calling supplied getters and returns a frozen review. It supports
Ethereum chain1, native ETH and one exact EIP55 sender/recipient only. Inputs
cannot introduce an RPC URL, key, derivation path, calldata, approval,
authorization list, access list, another asset or another chain.

Amounts use decimal strings and integer wei, without floating-point rounding,
truncation, exponent/locale parsing or an implied send-all operation. All
transaction quantities are bounded uint256; the nonce must be strictly less
than2^64−1. Zero and the low reserved recipient range below65536 are refused.
Mixed-case addresses must have a valid EIP55 checksum. The prepared review keeps
only canonical checksummed addresses.

Gas uses the supplied bounded estimate, with an explicit20% ceiling rounded
upwards, capped at300000. It does not assume every native transfer costs21000.
The EIP1559 fee ceiling is twice the observed base fee plus the supplied
priority fee. The policy caps maxFeePerGas at500gwei and the total fee ceiling
at0.1ETH. The observed balance must cover the amount plus this maximum fee;
exact equality is allowed. These are conservative local limits, not a quote
guarantee, a provider price or the eventual fee paid.

The review is admissible for exactly60000ms from its observation timestamp.
Future timestamps, clock rollback relative to the observation, expired input,
unsafe integers and manipulated lifetime are rejected. The block number/hash,
balance, nonce, fee inputs and timestamp are **unverified input observations**.
This module does not contact a node or establish their truth, canonicality or
freshness. In particular it cannot prove the recipient or sender has no code.

`web/ethereum-transfer-signing.mjs` validates a reviewed plan against a freshly
derived sender at the existing fixed `m/44'/60'/0'/0/0` path and empty BIP39
passphrase. It uses the already pinned official noble/scure bundle; there are
no new runtime dependencies or changed vendor bytes/notices. The small private
RLP encoder only receives the fixed, validated EIP1559 fields.

The signer produces type2 chain1 transactions with empty data and empty access
list. It signs the Keccak256 digest with `prehash:false`, deterministic ECDSA
and low-S, verifies the signature and recovers the sender, rejecting recovery
identifiers other than0/1. It returns a frozen object with exactly
`{rawTransaction,hash,from}`. No key, seed or mnemonic is exported. Fixed error
codes never include supplied values or lower-level exception text. Typed key
buffers are wiped as a best effort; JavaScript strings/BigInts, library copies,
hosted updates and a compromised browser/OS remain outside an erasure guarantee.

**The local review expiry is not an on-chain transaction expiry.** A signed
transaction remains a potentially valid spend after a timeout, cancellation,
logout or tab close. Its raw bytes are an authorization to spend and must not
be treated as harmless public UI state or an ordinary analytics/log payload.

## Requirements before connecting this source to customers

1. A separate public transport adapter must obtain consistent, fresh canonical
   observations: chain1, sender/recipient code, canonical and pending nonce,
   balance, block identity, gas estimate and fee inputs. Refuse code-bearing
   sender/recipient, pending≠canonical nonce, inconsistent blocks or stale data.
   Use wall-clock **and monotonic** admission checks and recheck after signing.
   RPC claims alone do not provide trustless verification; document the trust
   model and node/provider failures.
2. Add a durable write-ahead attempt journal with atomic reservation before
   signing/export. Scope nonce exclusion to **chain+derived sender across all
   profiles and recovery revisions**. Same words in two profiles are the same
   on-chain account. A vault-head CAS or a Telegram profile is not a nonce lock.
   Persist exact immutable review and vault revision and read them back before
   raw bytes can escape. Lock/abort races must retain an unresolved reservation.
3. Keep passwords/phrases in the dedicated network-free document. Require a
   fresh password and explicit human recipient/amount/network/maximum-fee
   review per operation; fence profile, vault-head, page lifecycle and delayed
   work. Define a narrow verified handoff that does not expose seed material or
   broaden the current vault CSP. This library API alone proves no human consent.
4. Perform a single explicit broadcast of the exact signed bytes after durable
   admission. No automatic retry, replacement, cancellation, fee bump or nonce
   reuse. A timeout, mismatched hash, rejection or missing ACK stays UNKNOWN
   until exact reconciliation proves the outcome. A signed hash is not a receipt.
5. Reconciliation must compare sender, recipient, chain, type, nonce, value,
   empty calldata/access list and reviewed fee limits; verify canonical block
   inclusion, receipt/index/gas/fee identity and a finalized anchor. Pending,
   missing, conflicting or reorganized results retain nonce reservations.
   Finalized revert consumes the nonce and fee; it is not a successful payment.
6. Exercise the complete durable/crypto/UI/transport path, crash/reload and
   multi-tab/profile races with never-funded fixtures and isolated test nodes.
   Complete independent review and physical iPhone/Android acceptance before
   valuable customer funds. Public fixtures must never be funded or broadcast.

ERC20/LP transfers, token approvals, smart-account/delegated senders, BTC/TON
custody, service purchases and store signing/submission are not added here.
No live deployment or native binary is produced by these source modules.

## Reproduce the offline verification

With the project's pinned Node24 environment:

```
node --test test/ethereum-transfer-domain.test.mjs test/ethereum-transfer-signing.test.mjs
node --test test/*.test.mjs
python3 -B -m unittest discover -s tool/tests
node tool/source-manifest.mjs
node tool/build.mjs
```

Tests use the already published BIP39 fixture and fixed, never-funded identities.
Thirteen new golden raw transactions/hashes are checked against a separate cached ethers6.17
serializer/API, first matched to the historical native public vectors. Ethers
transitively uses older noble-curves1.2/noble-hashes1.3, so this is not independence
of the entire crypto family. A second offline PointyCastle4.0 implementation
independently regenerated all13 new vectors plus2 historical native vectors:
15 exact raw/hash/parity matches, with separate HD/RLP/RFC6979/Keccak code and
no application/noble imports. These are execution and cross-implementation
checks, not a new cryptographic audit.
The test fixtures do not authorize any public broadcast.

Executed locally:1355 Node tests and164 Python checks passed with0 failures or
skips. The first sandboxed Node attempt could not bind its local test servers;
its failure log was retained. The complete permitted-loopback run passed.
The deterministic74-asset web0.7.1 build remains exactly
`c88e507bcec7622f3a007b51b829b0bc8ff56bcc0b13f2162172dbc73ff7494d`.
See [the dated source evidence](../audit/evidence/ethereum-transfer-foundation-2026-12-12.json).

Primary specifications: [EIP1559](https://eips.ethereum.org/EIPS/eip-1559),
[EIP2681 nonce limit](https://eips.ethereum.org/EIPS/eip-2681),
[Ethereum JSON-RPC](https://ethereum.org/developers/docs/apis/json-rpc/) and
[noble-curves](https://github.com/paulmillr/noble-curves).
