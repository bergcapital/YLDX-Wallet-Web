# YLDX Wallet audit checklist

Status: review checklist, 18 October 2026. Every item is open until an exact
source/build/run record closes it. A checked document is not a security
certification. Historical results from the recovered mobile product must be
identified as historical and cannot close a changed standalone implementation.

Use the [wallet security baseline](WALLET-SECURITY-BASELINE.md) for upstream
source/license comparisons and evidence requirements; similarity is not an audit.

## Reviewer handoff

- [ ] Record the reviewed repository commit and a complete source manifest with
  path, size and SHA-256; identify excluded inputs and the separate baseline.
- [ ] Supply build/test commands, pinned tool versions, lockfiles and dependency
  notices. Distinguish mock, host-only, emulator, physical-device and live tests.
- [ ] Supply a feature inventory and data-flow diagram matching
  [SCOPE.md](SCOPE.md) and [THREAT-MODEL.md](THREAT-MODEL.md).
- [ ] Keep a finding register with severity, affected commit, reproduction,
  remediation, retest and remaining limitation. Neither Makweb nor another
  reviewer is described as having approved the product without their actual
  scoped report.
- [ ] Verify that audit inputs contain no customer seed/key, live token, signing
  material, wallet data or private support conversation. Use public fixtures
  clearly marked **NEVER FUND**.

## Scope and source admission

- [ ] Private audit source includes only intended companion/mobile files;
  unrelated cards, investments, catalogue photos and historical backend/CTO
  material remain outside this standalone product.
- [ ] No hidden/deferred investment features, arbitrary-call entry points,
  remote feature switch or deep link contradicts the stated scope.
- [ ] No build/cache/SDK archives or binaries, environment files, publisher
  keys, runtime databases, device screenshots of secrets or raw secret logs.
- [ ] Per-path license scope and provenance are clear; no mass relicensing of
  recovered code. Third-party fonts/notices remain under their own licenses.

## Web external-provider boundary

- [ ] No recovery-phrase/private-key input or generation, secret clipboard import,
  background clipboard inspection, cloud backup, secret persistence or telemetry.
- [ ] Connection occurs only after explicit user action. The selected provider,
  account and exact compiled chain are visible; web transfers remain Sepolia-only. Native Ethereum/Sepolia profiles must pass the exact handshake before custody and reject wrong-chain drafts/RLP/RPC. No fallback or automatic seed migration is permitted.
- [ ] Rejection, unavailable provider, wrong chain, disconnect, account change,
  chain change, late result and page teardown leave a safe state.
- [ ] A reviewed draft belongs to one account/chain/revision and is consumed
  once. Duplicate taps, asynchronous changes and cancellation cannot send twice.
- [ ] Mock/provider fixtures never become evidence of a real signature, live
  balance, broadcast or receipt. The page never reports success from a hash alone.
- [ ] Browser checks cover narrow screens, keyboard access, visible focus,
  accessible labels, large text and EN/RU copy without hiding important fields.
- [ ] Hosting/build policy covers HTTPS, CSP, script origins, no unreviewed CDN
  dependencies and exact deployed-source identity. Deployment is a separate gate.

## Asset reads and manual transfers

- [ ] Asset identity includes chain and contract; metadata is untrusted text.
  Decimals, integer/body/string limits, malformed ABI and timeouts fail safely.
- [ ] LP holdings are classified explicitly. Fungible tokens and NFT positions
  have separate support. Unsupported/nontransferable positions cannot be sent
  through a generic fallback; quantity is not represented as guaranteed value.
- [ ] Exact amount parsing covers zero, fractional precision, maximum integers,
  overflows, invalid recipients, gas funding and stale balance/fee contexts.
- [ ] The request and review bind the actual token contract, operation, recipient,
  base-unit amount, chain and fee. No approval, permit, deposit or swap is encoded
  under a transfer label.
- [ ] Independently review the implemented native ERC20/LP path across Dart
  policy, channel, native review, signer, signed-byte validation and finalized
  receipt/event verification. Existing native ETH tests do not close this item.
- [ ] Unknown outcomes never replay automatically. Manual reconciliation checks
  the intended transaction, receipt, canonical block and reorg/rollback cases.
- [ ] Optional real testnet execution, if separately authorized, uses a fresh
  dedicated wallet and exact build. Never fund public fixtures or personal test
  automation profiles; preserve both successful and failed observations.

## Mobile custody and lifecycle

- [ ] Build/test the standalone exported source itself, including identifiers,
  local stores, native capability gates and the old-to-new migration decision.
- [ ] Android artifact manifest, pinned SDK bytes, signer role, ABI, ELF/ZIP
  page alignment and notices match the tested binary. Test advertised OS/device
  coverage; API36 emulator acceptance does not prove every API28+ device.
- [ ] Full Xcode compiles default and explicit SDK iOS modes. Execute the four
  intended SDK XCTest cases with zero skips, then actual UIKit/Keychain/WalletCore
  flows. Host Foundation or channel mock tests cannot close this item.
- [ ] Human backup/import/recovery, wrong words, cancellation, OS authentication,
  background/lock, process death and upgrade pass on advertised physical devices.
- [ ] Secrets never cross the public channel; release projections/artifacts
  exclude the native integration-test screenshot plugin. Native screen controls
  and memory-clearing limitations are represented accurately.
- [ ] Recovery retains old vault identity/content fences and cannot replace a
  wallet silently. Bounded file handling rejects unsafe/special/oversized inputs.
- [ ] Journal persistence, ambiguous sends, failure fences, terminal-history
  cleanup and consumed nonce/block floors remain safe across restart/upgrade.

## Publication and stores

- [ ] The public source release has an explicit rights/license inventory and
  preserves the original full product separately; check source and history for
  accidental disclosures before changing repository visibility.
- [ ] Publisher identity, organization eligibility, app records, distribution
  territories, signing inputs and operator contact/policy facts are verified.
- [ ] Final artifact signatures/privacy resources/dependency notices match the
  exact submitted build. No internal signer is labelled publisher signing.
- [ ] Website, store screenshots, descriptions and reviewer notes describe the
  same implemented functions. Required declarations and account testing are
  completed from facts, not assumed from “non-custodial.”
- [ ] Keep upload, testing, review and release receipts separate. Record unresolved
  findings and accepted limitations before any public claim.

Current private review materials: `SECURITY-LICENSE-REVIEW-2026-10-18.md` and
`PHYSICAL-DEVICE-ACCEPTANCE.md`. The final Android protobuf remediation has new
exact-build evidence; historical Android artifacts remain separate. These private
run materials are not part of the limited public web-source export.
