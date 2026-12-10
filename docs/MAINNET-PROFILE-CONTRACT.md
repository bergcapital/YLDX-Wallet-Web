# Isolated native network profiles: mobile 0.3.0+10

The owner authorized implementation of a mainnet candidate on 18 October 2026.
This contract defines the intended code boundary. It is not acceptance of a
native binary, real-device custody, a mainnet transfer or a store submission.
The public web companion remains unchanged at 0.3.2, with read-only mainnet
observation and a separate Sepolia external-wallet transfer workspace.

## One network per build

| Profile | Chain ID | Native asset | Candidate app identity |
|---|---:|---|---|
| `sepolia` (default) | 11155111 | SepoliaETH | `ai.yldx.wallet.review` |
| `ethereum` (explicit) | 1 | ETH | `ai.yldx.wallet.ethereum` |

`YLDX_NETWORK_PROFILE` is an immutable Dart build define, admitted only as
`sepolia` or `ethereum`. Android and iOS independently select the same native
profile during compilation. Unknown, duplicated, inconsistent or unsupported
build selections fail closed. No preference, remote response, deep link,
transaction field or RPC result may switch the compiled profile.

The Ethereum identity is a technical candidate, not proof of an available or
approved publisher app record. It must not replace the original QA application
`ai.yldx.wallet` or the Sepolia review application. There is no Base/L2 signing
profile in this release; read-only observation does not enable a signing chain.

## Exact public handshake

Before native wallet inspection, secret UI or signing, Dart calls
`inspectNetwork` with no arguments. The native response has exactly four keys:

```json
{"protocolVersion":2,"profile":"ethereum","chainId":1,"nativeSymbol":"ETH"}
```

Sepolia responds with `profile: "sepolia"`, `chainId: 11155111` and
`nativeSymbol: "SepoliaETH"`; `protocolVersion` remains 2. Missing methods,
unknown or extra fields, wrong types and any profile/chain/symbol/version
mismatch reject the operation before entering a secret screen. Existing public
wallet-info and signed-response schemas remain separate and unchanged.

Ethereum uses `ai.yldx.wallet/native_ethereum.v2`; Sepolia preserves its existing
versioned channel. A compiled native implementation handles only its selected
channel/profile. A public handshake is a consistency check, not remote
attestation or proof of uncompromised application/OS code.

## Key and local-data isolation

Ethereum uses separate app, native vault/metadata directory, key aliases or
Keychain service, authenticated-data namespace, public registry and durable
journal keys. Sepolia keeps its existing identifiers and schema. There is no
automatic migration, fallback, entropy copy or reuse of a test consent.
Stored metadata/pointers are admitted only for the compiled profile. Imported
entropy stays within native custody and requires the ordinary explicit native
review; no phrase or key crosses Dart, the journal, clipboard or a server.

## Review, signature and reconciliation

The current typed native ETH and standard ERC20 transfer contracts remain in
force. Native policy admits only the compiled chain; it never accepts both
chains based on an untrusted draft. Dart policy, SDK input and signed RLP each
bind the exact selected chain, sender, recipient, amount, nonce, type, reviewed
fees, gas and permitted calldata. No approvals, arbitrary calls or NFT actions
are introduced. Existing bounds, authentication, expiry, lifecycle invalidation,
simulation, reserved-address and recipient-code checks remain.

The native EN/RU screen displays the actual network and native asset, including
an explicit Ethereum mainnet/real-asset description for that profile. Signing
requires the protected native review and OS authentication. Separate public
RPC endpoints are fixed by profile; chain identity and canonical/finalized
observations are checked. There is no automatic network or provider fallback.

Durable nonce reservations precede any possible submission. Unknown outcomes,
missing or inconsistent receipts and reorgs keep the reservation. Reconciliation
must match exact reviewed transaction/event/finality evidence on the selected
chain. A successful receipt does not prove token value or LP safety.

## Required acceptance

- Default Sepolia regressions and explicit Ethereum host suites, including
  wrong-profile handshake, wrong chain, cross-profile stored records, RPC and
  signed-RLP rejection cases.
- Native Android and Swift policy/SDK checks, with public offline vectors only.
- Separate exact-profile Android/iOS compilation and artifact inspection;
  preserve source, dependency, toolchain and artifact hashes.
- Fresh isolated device profiles for human backup/recovery, OS authentication,
  replacement, lifecycle interruptions and durable unknown-outcome scenarios.
- Independent security/license review, publisher configuration and distribution
  acceptance. Source or mocked tests do not close these gates.

Automated verification must not fund or broadcast public fixtures, inspect an
existing customer vault, or perform a mainnet financial operation. Public read
checks and offline signing vectors are recorded separately from any later
human-authorized financial acceptance.
