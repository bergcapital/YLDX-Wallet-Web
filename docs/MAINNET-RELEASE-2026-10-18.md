# YLDX Wallet 0.3.0+10 — immutable network candidate

**Android dependency update:** the final protobuf3.25.8 candidate supersedes the
Android runtime input below. See [security/license review](SECURITY-LICENSE-REVIEW-2026-10-18.md)
and its exact artifact/runtime evidence. Historical hashes below are retained.

Engineering candidate, 18 October 2026. No publisher signature, store upload,
independent security acceptance or real-money custody acceptance is established.
Web remains the separately deployed 0.3.2 release.

## Later iOS-only source correction

The [iOS import-consent follow-up](IOS-IMPORT-CONSENT-2026-10-18.md) fixes
mainnet test-wallet wording and records a new unsigned iPhone build. The
checkpoint and binary hashes below remain historical; they do not describe
the corrected iOS binary. Android/Dart/web inputs are unchanged.

## Subsequent actual iOS runtime acceptance

The [iOS runtime acceptance report](IOS-RUNTIME-ACCEPTANCE-2026-10-18.md) records
four real SDK XCTest passes with zero skips and bounded public UI/restart/local
LP-metadata smoke on the corrected source. It binds the new Simulator binary,
including installed bytes; the earlier artifact hashes below remain historical.
Protected custody, physical devices and publisher/store gates remain open.

## What changed

One build contains exactly one network: default Sepolia (11155111) or Ethereum
(1). Selection uses `YLDX_NETWORK_PROFILE` at compile time. App ID, native bridge,
vault namespace, key identifiers, public storage, registry, journal and consent
are isolated. No automatic seed migration or runtime network switch exists.
Before wallet inspection or secret operations Dart requires the exact native
`inspectNetwork` response. Unknown/mismatched profiles fail closed. Draft policy,
SDK input, signed RLP, RPC and reconciliation bind the same compiled chain.
[Full contract](MAINNET-PROFILE-CONTRACT.md).

Both profiles retain manual native ETH and standard fungible ERC20/LP transfers,
protected native review, explicit authentication, fee/gas limits, review expiry,
lifecycle fences, durable nonce reservations and manual finalized receipt/event
reconciliation. The mainnet UI says Ethereum and real assets in EN/RU. LP labels
are unverified metadata. No approvals, permits, arbitrary calldata, swaps,
bridging, NFTs, portfolio mandates or automatic strategies were introduced.

## Verification and exact limits

| Check | Recorded result | What it does not prove |
|---|---|---|
| Flutter default suite | 275 pass, one historical iOS opt-in skip | Native custody or device execution |
| Ethereum-specific Dart/widget controls | 17 pass, including EN/RU narrow-screen review | Real transaction broadcast |
| Analyzer and unknown-profile compilation | Analyzer passes; `base` compilation rejected | Native binary acceptance |
| Android Java policy | 101 checks + 6 invalid-profile controls per network | Keystore/UI/SDK runtime |
| Android native UI/bridge compilation | Both profiles compile against actual Android/Flutter APIs | Authentication, custody or install behavior |
| Android Gradle profile admission | Exact Kotlin selection block compiled/executed on 15 configurations | Full Gradle artifact build |
| iOS host checks | 54 default + 54 Ethereum Foundation checks, 20 Swift policy cases, 22 helper tests pass | UIKit, Keychain or iOS SDK runtime |
| Chain1 public offline vectors | 3 exact ETH/ERC20 vectors independently verified in Dart; wrong-chain/altered intents rejected | An actual iOS WalletCore SDK test or funded transaction |
| Public web export | Explicit path/license policy and deterministic Git snapshot; 21 adversarial export tests pass; 57-file snapshot builds the exact web 0.3.2 fifteen-asset manifest | Mobile redistribution rights, audit certification or public repository visibility |

## Current native artifacts and runtime

Product source checkpoint: `7d66a2aaa49099a86fd1079c3972be942b118d9f`.
Subsequent audit-tool/documentation updates do not change shipped mobile code.

| Artifact | SHA-256 / identity | Result |
|---|---|---|
| Ethereum release APK, internal verification signer | `0ca6e0b33de82f2da0112d47f3877ec6059f806f184a167e5b10a60c49cea412` | Exact APK installed and tested; non-debuggable, ARM64/API28 minimum/API36 target; static artifact audit passes |
| Ethereum AAB, same verification-only signer | `ea8dddf26d32eb12a74c74ea3ec12a8e3841a150d3ab55cb9876e6ad36ae9a23` | DEX/R8 and bundled SDK bound to tested APK; static artifact audit passes; not a publisher AAB |
| Internal public certificate | `d35181efa6f99c0d3119f864f2956f4c995715ea53b52f323805d311e2f20c3b` | YLDX Verification Only / Not Publisher; disposable private signer deleted |
| Unsigned iPhone build | Bundle `ai.yldx.wallet.ethereum`, `0.3.0+10`, 165 files; bundle manifest `2a3d421a1778393cacda9ebff4f66ae4345d4a6b2b35753c0e3d68fb71999e6c` | Actual Xcode27.1/iPhoneOS27.1 compilation passes; no publisher signature |
| Unsigned iOS Simulator app | Ethereum bundle `0.3.0+10` | Actual Simulator SDK compilation passes; runtime execution tracked separately |

The optional literal GNU_RELRO-end alignment diagnostic is false for Flutter's shared library. Rounded 16KB protection does not overlap writable LOAD bytes; mandatory ELF/ZIP alignment and actual 16KB execution pass. The separate diagnostic is retained and is not renamed to PASS.

The Android runtime used a NEW empty API36 ARM64 emulator with actual 16,384-byte
pages and compatibility mode disabled. All **12 groups passed**, including
actual minified BIP39 restore/derivation, native CSPRNG roundtrip, authenticated
AES-GCM persistence, authorization expiry and six real OS credential prompts,
exact chain1 native ETH (normal/high gas) and ERC20 signatures, changed-intent and
wrong-Sepolia rejection, authenticated replacement, native corruption/recovery UI,
and stale-file/size fences. Target APK/AAB DEX, R8 mapping and SDK bytes were bound.
The separate test APK bundles no production classes. Protected text was not read.

All signing used publicly compromised fixtures with network disabled; **no
broadcast or financial outcome** is claimed. Native human create/write-down/
backup and exact transfer-review UI were not completed. This is not physical
Android-device acceptance or external audit. The unfunded test profile is stopped
and retained; it must never be funded. Reproducible private audit tooling and
host admission tests are in [audit/android-mainnet](../audit/android-mainnet/README.md). A compact source/artifact-bound [evidence record](../audit/evidence/wallet-0.3.0-10-ethereum.json) is retained in this private repository.

No physical iPhone/Android was connected at the current device inventory, and no
valid publisher signing identity was installed. At that checkpoint four SDK cases
compiled for arm64/x86_64 and zero had executed. The subsequent actual execution
and its different Simulator bundle are recorded in the runtime report above.
Historical 0.2.6 binaries and the old Desktop CTO packet remain unchanged.

## Build and audit starting point

Use [MOBILE-RELEASE.md](MOBILE-RELEASE.md) with explicit `ethereum` or `sepolia`.
Never reuse customer profiles. Public signing fixtures are compromised by design:
never fund or broadcast them. Native SDKs remain external, pinned and opt-in.
The helpers do not accept legal agreements or configure publisher accounts.

`store_submission_preflight.py --network-profile ethereum --json` inventories
four distribution tracks. It always reports `NOT_AUTHORIZED_TO_SUBMIT`; file
presence and self-authored evidence cannot establish an organization, legal
scope, signing authority or security acceptance.

## Remaining release gates

1. Exact-build device validation of create, human backup, import, recovery,
   sign, send/reconciliation, cancellation, background/lock, restart and upgrade.
   Run native iOS SDK tests with zero skips, then physical iPhone/Android flows.
2. Independent security review of custody, transaction policy and immutable
   profiles; resolve findings against the frozen commit and tested artifacts.
3. Confirm recovered-mobile publication rights and complete the compiled SDK
   license/notice map. Prepared web-only source is separately licensed; the full
   private audit repository has not been made public.
4. Confirm operator, territories, support contact and approved mobile privacy,
   financial/privacy declarations, reviewer instructions and screenshots.
5. Owner-configured store accounts/agreements, approved app IDs and external
   publisher signing. Produce verified publisher AAB and signed iOS archive/IPA;
   complete applicable TestFlight/Play testing and retain submission receipts.

A clean build is necessary engineering evidence, not a security, legal or store
approval. Mainnet code is not evidence that real assets have been tested safely.
