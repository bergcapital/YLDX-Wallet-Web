# YLDX Wallet release plan

Status: private audit preparation, 18 October 2026. This is an ordered plan
from the recovered `0.2.3+5` baseline, not a declaration that the standalone
project is deployed, audited or accepted by a store. Current exact-build results
are in the [current mainnet candidate report](MAINNET-RELEASE-2026-10-18.md);
the [earlier LP report](IOS-LP-ACCEPTANCE-2026-10-18.md) retains historical evidence. Dates depend on
observed gates; no completion estimate is asserted.

| Stage | Deliverable | Acceptance gate |
|---|---|---|
| 1. Freeze the standalone scope | Reviewed web/mobile feature inventory, excluded-feature list and source provenance | [SCOPE.md](SCOPE.md) matches entry points, routes, bundled assets and metadata. Original full product remains separately recoverable. |
| 2. Prepare private audit source | Minimal repository, lockfiles, notices, source manifest and documented build commands | No keys, wallet state, caches, SDK binaries, unrelated commercial photos or private historical handoffs. Copyright/license scope is explicit. |
| 3. Verify the web companion offline | External-provider Sepolia-only flow, accessible presentation (initial web UI English; mobile EN/RU), deterministic mocks and browser checks | No seed handling or server custody; wrong-chain/account-change/disconnect/rejection/timeout/duplicate-action controls pass. Mock results remain labelled as mocks. |
| 4. Add bounded public observation | Explicitly consented public reads for supported chain/contract identities | Deadline/body/integer/metadata bounds, stale/error states and request disposal verified. Record any actual live read separately; no transaction is implied. |
| 5. Add manual token support | Implemented typed manual Sepolia ERC20/LP path; standard ABI only | Read support and transfer support are separate. Exact native review, calldata, canonical receipt/event and finalized-block checks; no approval or arbitrary calldata fallback. No public-chain functional outcome is inferred from mocks or offline signing. |
| 6. Build the standalone mobile export | Separate native-only app projection, build identifiers and dependency wiring | Compile and test the exported source itself. Historical baseline results do not count as standalone build acceptance. Preserve vault/journal formats or document and test a safe migration. |
| 7. Validate custody and upgrade behavior | Exact-build Android/iOS device reports and independent security review | Full human backup/import/recovery, cancellation, background/lock, process restart, upgrade and ambiguous-send cases on the advertised devices. No customer wallet in automated tests. |
| 8. Produce publisher artifacts | Owner-configured signed Android AAB and iOS archive/export | Validate effective build settings, final manifests, licenses/privacy resources, identity and source/binary hashes. Internal debug/disposable verification signatures are not publisher signatures. |
| 9. Complete distribution material | Verified publisher/app records, territories, policy/support pages, accurate declarations and exact-build screenshots | Listing, website and reviewer path match actual functionality. Account deletion is implemented if the final product creates accounts. All operator facts have an accountable owner. |
| 10. Test and submit | TestFlight/Play testing records, fixes and final submission receipts | Required account testing completed, final build verified, reviewer access working; upload, review and release states recorded separately. |

## iOS critical path

Full Xcode27.1 builds the unsigned device app. The corrected Ethereum candidate
now passes all four actual SDK XCTest cases with zero failures/skips on an owned
empty iOS26.5/ARM64 Simulator, plus bounded public UI/local LP-metadata/restart
smoke. [Exact source/binary report and reproducible output-path requirements](IOS-RUNTIME-ACCEPTANCE-2026-10-18.md).
Protected Keychain/authentication, human backup/recovery/transfer review and the
advertised physical iPhone/iPad range remain separate acceptance gates. Host
Foundation/Swift policy tests and Dart mocks remain supporting evidence.

Production archiving must use the verified external source projection that
excludes the native integration-test screenshot plugin through public Flutter
dependency regeneration. Do not hand-edit registrants. Use only an already
configured publisher identity/profile; installing tools, accepting terms and
creating/importing signing keys are separate operator actions.

App Store uploads require Xcode 26 or later and the iOS 26 SDK or later. The
recovered deployment target iOS15 is a different setting.
[Apple upload requirements](https://developer.apple.com/news/upcoming-requirements/)

## Android and store gates

The recovered native profile targets API36, ARM64 and minimum API28. Recorded
API36/16 KB emulator execution does not establish behavior on all minimum-OS
devices or physical hardware. Audit each new standalone artifact and test the
advertised device range, including upgrades and native-library compatibility.
New phone-app submissions require target API36 or later.
[Google target API requirements](https://support.google.com/googleplay/android-developer/answer/11926878?hl=en)

Keep 16 KB ELF/ZIP checks and actual execution with compatibility mode disabled
as artifact gates. The current official guide says apps targeting API35+ must
support 16 KB and identifies 1 February 2027 as the block on releasing
incompatible updates; do not infer an exception for a particular app/account.
[Android page-size guidance](https://developer.android.com/guide/practices/page-sizes)

Some personal Play accounts created after 13 November 2023 require at least 12
testers continuously opted into a closed test for 14 days before applying for
production access. Check the actual account, not an assumed universal rule.
[Google account testing requirements](https://support.google.com/googleplay/android-developer/answer/14151465?hl=en)

Apple wallet organization enrollment, territory-specific product classification,
financial/privacy disclosures and publisher rights remain gates even for a
non-custodial product. See [SCOPE.md](SCOPE.md). The Ethereum profile is now an explicit 0.3.0 source candidate under the [immutable profile contract](MAINNET-PROFILE-CONTRACT.md), not a post-review remote flag. Mainnet custody acceptance remains open; swaps, cards and managed services remain excluded.

## Evidence to retain

For every milestone retain exact commit and source manifest; command/version;
fixture versus actual runtime status; exact binary hash and signer role;
device/OS/page-size scope; failures and limitations; and the resulting receipt.
Mark independent security findings and remediation explicitly. A repository
merge, successful build, completed test, deployment, chain receipt and store
approval are different results.

The [wallet security baseline](WALLET-SECURITY-BASELINE.md) compares the actual
public upstream components and defines remaining YLDX assurance gates. A shared
cryptographic dependency does not transfer a competing product's security rating.
