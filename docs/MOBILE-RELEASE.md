# Mobile build and publication gates

Current source **0.3.0+10** has isolated immutable profiles: default `sepolia`
uses `ai.yldx.wallet.review`; `ethereum` uses `ai.yldx.wallet.ethereum`. The
original QA application is never replaced. Keep old vaults and historical
artifacts intact. Never fund public fixtures. Profile/handshake/storage rules:
[MAINNET-PROFILE-CONTRACT.md](MAINNET-PROFILE-CONTRACT.md). Exact candidate
checks/build limits: [MAINNET-RELEASE-2026-10-18.md](MAINNET-RELEASE-2026-10-18.md).

On 12 December 2026, analyzer and both full compiled-profile host suites passed:
319 tests per profile, 0 failures / 0 skips, with explicit iOS native opt-in.
See the [dated native ETH finality checks and limitations](NATIVE-ETH-FINALITY-2026-12-12.md).
These do not establish a fresh native build, runtime/physical acceptance or
publisher signing. The [submission checklist](STORE-SUBMISSION-CHECKLIST.md) and
offline inventory distinguish engineering, testing and production gates.

The private native audit repository records a [fresh Android APK/AAB build passed on14 December 2026](https://github.com/bergcapital/YLDX-Wallet/actions/runs/49319897960) with a verification-only signer. The [12 December unsigned iPhone app](https://github.com/bergcapital/YLDX-Wallet/blob/main/docs/NATIVE-BUILD-REFRESH-2026-12-12.md) uses the same 245 mobile-source inventory. Neither is physical/publisher acceptance; the exact current hashes and16KiBdiagnostic limits are in those dated records.

## Reproduce source checks

Use Flutter 3.47.7 / Dart 3.13.5 and the committed dependency lockfile:

```sh
cd mobile
bash tool/verify.sh
python3 tool/verify_native_ios_source.py --output-dir /ABS/new-ios-host-checks
```

The second command executes actual shared Foundation/Swift policy code on a
macOS host. It does not compile UIKit, WalletCore for iOS, Keychain or Flutter
embedding. Candidate-channel mocks do not establish native platform execution.

## Android

Prepare or verify the externally supplied pinned ARM64 WalletCore SDK according
to `mobile/tool/NATIVE-SDK.md`. No SDK binaries belong in this repository.

```sh
export YLDX_NATIVE_SDK_DIR=/ABS/prepared-native-sdk
flutter build apk --debug --target-platform android-arm64 \
  --dart-define=YLDX_NETWORK_PROFILE=ethereum \
  --android-project-arg=yldxNativeWallet=true
```

The release helper requires the existing four `YLDX_ANDROID_*` environment
variables documented in `android/app/build.gradle.kts`. Supply publisher signing
through an approved external credential mechanism; never paste credentials into
source, command output, issues or chat. The helper validates the external
keystore, rejects Android Debug certificates, builds an AAB and verifies each
payload signature against that configured key:

```sh
bash tool/release_android.sh --check --native-wallet --network-profile ethereum
bash tool/release_android.sh --build --native-wallet --network-profile ethereum
```

A verification-only certificate is suitable for a local review build, not a
publisher identity or Google Play upload. A debug APK is also not an upload
artifact. Record certificate fingerprints, application ID, version, hashes,
ARM64/API levels and 16 KB ZIP/ELF alignment with the exact tested artifact.
Test on a new disposable profile, including authentication, recovery, lock and
lifecycle behavior; pure signing vectors do not establish vault acceptance.

For a new Play submission, target API **36** or later under the
[current target API requirements](https://support.google.com/googleplay/android-developer/answer/11926878?hl=en).
Configure the approved upload key and
[Play App Signing](https://support.google.com/googleplay/android-developer/answer/9842756?hl=en)
before uploading a publisher AAB; local verification signatures are not evidence
of enrollment or a successful upload.

Follow the official [16 KB compatibility checks](https://developer.android.com/guide/practices/page-sizes)
for the delivered APK/AAB and test execution with compatibility mode disabled.
The GNU_RELRO range must not cause rounded read-only protection to overlap
subsequent writable data. A nonzero literal end-address modulus can still be
compliant when RELRO occupies its own LOAD segment with no such overlap.
Preserve the separate literal-modulus diagnostic result; do not rename a FAIL
to PASS. The official page currently specifies February 1, 2027 for blocking
incompatible app updates; that date does not replace artifact/runtime checks.

## iOS

Install full Xcode and iPhoneOS/Simulator SDKs through an approved Apple setup.
Command Line Tools cannot build this application. The pinned WalletCore binary
interfaces identify Swift 6.3.3 and SDK 26.5; actual compiler compatibility must
be tested. Prepare the external SDK using `mobile/tool/NATIVE-IOS-SDK.md`, then:

```sh
export YLDX_NATIVE_IOS_SDK_DIR=/ABS/prepared-ios-sdk
export DEVELOPER_DIR=/Applications/Xcode.app/Contents/Developer
bash tool/build_ios.sh --check --network-profile ethereum
bash tool/build_ios.sh --build-simulator --network-profile ethereum --output-dir /ABS/new-ios-simulator-build
bash tool/build_ios.sh --build-device --network-profile ethereum --output-dir /ABS/new-ios-device-build
```

Each output must be a new absolute directory outside the repository, with an
existing parent. Existing artifacts are never removed or overwritten. The runner
copies regular Git-tracked mobile source files into that directory, rejects
symlinks/private configuration, and records source/log hashes. Stage reviewed new
source files before running; untracked files and local ignored files are not
build inputs. Flutter configuration and compilation happen in that snapshot with
separate DerivedData and package-resolution directories. If Flutter migrates a
source input, the runner stops before compilation so the change can be reviewed.
The native SDK embed phase keeps its existing refusal to overwrite frameworks.

The helper enables both native and Dart gates, sets Swift Package Manager only
for its child commands, verifies effective native/unsigned settings and disables
codesigning. The compiled bundle version/build must match the copied pubspec;
after Xcode/test execution, both the original tracked inventory and the copied
snapshot are checked again. Changed source bytes or unexpected files in app
source/asset directories reject acceptance. The report records every regular
file in `Runner.app` with its relative path, byte count and SHA-256, including
`App.framework`/Dart assets, `Flutter.framework` and any `Runner.debug.dylib`.
Bundle symlinks and special files are rejected; the complete bundle inventory is
rechecked before success is recorded.
It does not change the system Xcode selection, Flutter preferences,
Apple accounts, licenses, device credentials or publisher material. Actual version-bound Xcode build results belong in the candidate report; a helper definition is not execution evidence.

The corrected candidate has now [passed all four actual SDK cases](IOS-RUNTIME-ACCEPTANCE-2026-10-18.md).
For reproducible runtime checks, choose an ordinary private user-cache output
outside Documents/Desktop/Downloads and symlink aliases. Xcode can embed an
absolute SwiftPM PackageFrameworks runpath: moving a finished app does not remove
it. `/private/tmp` may be normalized to the `/tmp` symlink and correctly rejected
by the SDK guard. Use a fresh path such as `$HOME/.cache/yldx-ios-NEW-RUN`.
Do not grant Full Disk Access or weaken the SDK guard to work around build paths.

Run the four actual WalletCore XCTest cases on a newly created, booted disposable
Simulator. The operator creates that profile separately with a name beginning
`YLDX_WALLET_IOS_REVIEW_`; an explicit UUID is mandatory and existing review-app
data is rejected. Never point this at a funded, personal or historical QA profile.

```sh
bash tool/build_ios.sh --test-simulator --network-profile ethereum \
  --simulator-udid NEW-DISPOSABLE-SIMULATOR-UUID \
  --output-dir /ABS/new-ios-sdk-xctest
```

The runner retains `result.xcresult` and reads Apple's structured results with
`xcrun xcresulttool get test-results summary/tests --path result.xcresult`. It
requires all four named SDK cases to pass with **4 executed / 0 failures / 0
skips**; the default native-disabled skip and partial/unknown results fail closed.
These cover BIP39 restoration, new entropy, SDK signing and exact ETH/ERC20 signed
bytes. They do not prove protected Keychain, passcode/biometric authentication,
private UI, backup/import/recovery or real-device custody. Complete those checks
before an organization-signed archive, TestFlight and store submission.

The runner's host safety controls can be checked without Xcode or a Simulator:

```sh
python3 -m unittest discover -s tool/tests -p test_ios_review_build.py -v
```

Those modeled controls are not iOS test execution. Apple's
[Xcode result-tool documentation](https://developer.apple.com/documentation/xcode-release-notes/xcode-16_3-release-notes#xcresulttool)
describes the structured test-result commands; unknown output schemas are rejected.

Uploads since April 28, 2026 require **iOS/iPadOS 26 SDK or later** under
[Apple's SDK minimum requirements](https://developer.apple.com/news/?id=ueeok6yw).
Validate privacy manifests and
[required-reason API declarations](https://developer.apple.com/documentation/bundleresources/describing-use-of-required-reason-api)
in the actual archive, plus applicable binary
[SDK signatures/manifests](https://developer.apple.com/support/third-party-SDK-requirements/).

## Before either store submission

An independent security review, reproducible artifact review, compiled component
SBOM and source redistribution rights remain separate gates. Confirm legal
entity, territory and actual noncustodial scope; removing commercial features
does not itself establish licensing exemption. Complete privacy/support URLs,
store privacy and financial declarations, screenshots and reviewer instructions.
Keep testnet labeling accurate. A public-chain functional outcome requires its
own transaction/receipt evidence. Store upload, review and approval require
their own account receipts and are not inferred from a local build or merge.

Wallet publishers require an **Organization** developer account in
[Apple](https://developer.apple.com/app-store/review/guidelines/#cryptocurrencies)
and [Google Play](https://support.google.com/googleplay/android-developer/answer/13634885?hl=en).
Apple's [beta distribution rule](https://developer.apple.com/app-store/review/guidelines/#beta-testing)
directs this review candidate to TestFlight; public suitability of a finished
Sepolia-only app is a separate review question, not a reason to expand mainnet
scope. Under the [October 2026 Google wallet-policy update](https://support.google.com/googleplay/android-developer/answer/16329703?hl=en),
complete the applicable country-specific forms and the Additional Options choice
for the actual non-custodial software-wallet model. Retain supporting evidence;
this is not a blanket local-law exemption and does not replace the
[Financial features declaration](https://support.google.com/googleplay/android-developer/answer/13849271?hl=en).
Declare the real wallet feature rather than "no financial features". Do not
apply the personal-account 12-testers/14-days requirement automatically to an
Organization account. Privacy declarations must cover actual SDK/RPC flows:
[Apple](https://developer.apple.com/app-store/app-privacy-details/) and
[Google](https://support.google.com/googleplay/android-developer/answer/10787469?hl=en-GB).
