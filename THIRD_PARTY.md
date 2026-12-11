# Third-party components and excluded material

Status: initial audit inventory, 18 October 2026. This is not a complete
compiled-component SBOM or redistribution clearance. License scope for newly
authored source is described in [OPEN-SOURCE.md](docs/OPEN-SOURCE.md); third-party
materials retain their own terms.

## New web companion

### Local Ethereum vault candidate — 11 December 2026

The dedicated network-free `wallet-vault.html` loads locally bundled
`@scure/bip39`2.5.0, `@scure/bip32`2.5.0, `@scure/base`2.5.1,
`@noble/curves`2.5.0 and `@noble/hashes`2.5.0, all MIT. Exact official
archive pins, source/input locks and complete MIT notices accompany
`web/vendor-wallet/crypto-bundle.mjs`. The separate local receive QR uses
`qr`0.7.2 under its upstream MIT-or-Apache2 terms, with both full texts and
the original ZXing attribution retained. `fake-indexeddb`6.2.7 is Apache2
and test-only; the test QR decoder and all `test/support` files are excluded
from static runtime assets. Build-tool esbuild0.28.2 is separately MIT.

See [the exact package inventory](web/vendor-wallet/README.md) and
[vault integration limits](docs/WEB-LOCAL-VAULT-070-2026-12-11.md).
Registry signature metadata is recorded but not cryptographically verified.
Upstream historical audits are not an audit of these exact versions or YLDX's
composition. No LGPL library is introduced by this web vault. This says
nothing new about native compiled SDK linkage or store readiness.

### Isolated Telegram Mini App preview — 10 December 2026

`miniapp.html`, `portfolio.html` and the separate `ton-wallet.html` load the official remote Telegram WebApp SDK. It is not
vendored, bundled into the container or relicensed under Apache-2.0. Telegram's
[integration documentation](https://core.telegram.org/bots/webapps) describes
remote embedding; a separate redistribution licence has not been established.
The reviewed `https://telegram.org/js/telegram-web-app.js?65` response is 127770
bytes, SHA-256 `baa788a6f686f4238db1b82ce8e76470930af7411b18b521ebb95a2c1480a267`.
The HTML requires its exact SHA-384 integrity and anonymous CORS. An upstream
change disables that SDK load until reviewed; `?65` is not an immutable version.
Standalone explorer and the EVM Sepolia transfer page do not load this script. The SDK reads
and session-caches its own launch parameters; YLDX's adapter does not use or send
them for identity, account authority or payments. Telegram configuration,
platform-policy review and real Telegram-device acceptance remain separate.

### YLDX brand assets

`web/mark.svg` and `web/wordmark.svg` are unmodified YLDX trademark artwork
provided by the owner with the DeFi YLDX BrandBook. Their provenance and exact
hashes are recorded in [BRAND-APPLICATION.md](docs/BRAND-APPLICATION.md). They
are separate from the independently authored Apache-2.0 application code; the
repository license does not grant trademark rights or relicense that artwork.
The outlined wordmark requires no downloaded or bundled font.

The intended companion uses browser/platform APIs and an explicitly selected
external wallet provider, with the separately inventoried TON observation codec below. A provider
installed by the user is not thereby bundled, endorsed or licensed by YLDX.
Any added library, font, icon set, remote script or bundled SDK needs an inventory
entry and its applicable notices before inclusion.

Do not copy the recovered commercial catalogue photos/data into this product.
Their provenance explicitly states that commercial-use conditions apply and no
transferable supplier/photo license was verified. Do not copy MetaMask code,
brand assets or its excluded commercial fonts under an assumed permissive license.

## Recovered mobile dependencies: provenance reference

This table describes the separate recovered baseline, not proof that these
components are currently included in the new repository or a standalone binary.
The private native-only mobile source projection retains 76 exact dependency
version/source/hash pins from the baseline and removes 46 unused packages.
Cupertino Icons 1.0.9 is restored from its original baseline pin for required
framework icons. An Android internal-review APK and verification-only AAB now
exist; their exact hashes and limitations are recorded in
[BUILD-REPORT.md](docs/BUILD-REPORT.md). The compiled-component inventory remains
pending; those artifacts do not establish redistribution clearance or publisher
approval.

| Component | Recorded version / provenance | License and retained evidence |
|---|---|---|
| Trust Wallet WalletCore | `4.8.4`, source commit `d40d24a63d92619167903369308bf0e2f7eb3a59` | Root Apache-2.0; individual third-party licenses also apply. Preserve full root license, third-party notices and exact input provenance. |
| Android WalletCore JNI build | Pinned local ARM64 source build; NDK `28.2.13676358`; statically linked C++ runtime | Source/build flags and all accepted hashes belong in the build manifest. This is not an upstream-signed AAR or a proved reproducible build. Preserve NDK distribution notice; finish the compiled-component map. |
| Android protobuf-javalite | `3.25.8`, Maven `com.google.protobuf:protobuf-javalite:3.25.8`; upstream protobuf `v25.8`, commit `a4cbdd3ed0042e8f9b9c30e8b0634096d9532809` | BSD-3-Clause; full matching-version license and source/POM mapping exist in baseline provenance. |
| iOS WalletCore / WalletCoreSwiftProtobuf frameworks | Two official `4.8.4` release archives, SHA-pinned by the offline preparer | Preserve exact full notices and upstream privacy resource. Framework distribution and linking are not established by host-only policy tests. |
| SwiftProtobuf | `1.29.0` | Apache-2.0 with Runtime Library Exception; full matching-version text registered by the recovered app and retained with SDK notices. |
| Inter | Baseline font asset | SIL Open Font License 1.1; preserve full copyright/license. Do not relicense the font under the application license. |
| Cupertino Icons | `1.0.9`, restored original lockfile pin | MIT, copyright Vladimir Kharlampidi. Required by Cupertino framework navigation/control icons; preserve its full package license in Flutter NOTICES. No other existing dependency pin is upgraded. |
| Space Grotesk | Baseline font asset | SIL Open Font License 1.1; preserve full copyright/license and any relevant reserved-name conditions. |
| Flutter/Dart packages | Exact recovered `pubspec.lock`, rather than caret ranges alone | Individual MIT/BSD/Apache and other applicable notices remain. Inventory direct and transitive packages, platform implementations and bundled native code from the actual export. |

The baseline WalletCore aggregate notice includes LGPL-2.1 text as well as other
licenses. Its presence alone does not prove that an LGPL component is linked
into a particular binary, and a root Apache license does not prove its absence.
Resolve source/test/runtime membership and any resulting obligations using the
actual compiled inputs. Do not label the entire dependency stack Apache-2.0.

Official reference sources:

- [Pinned WalletCore source and license](https://github.com/trustwallet/wallet-core/tree/d40d24a63d92619167903369308bf0e2f7eb3a59)
- [WalletCore 4.8.4 release assets](https://github.com/trustwallet/wallet-core/releases/tag/4.8.4)
- [Matching protobuf Java license](https://raw.githubusercontent.com/protocolbuffers/protobuf/a4cbdd3ed0042e8f9b9c30e8b0634096d9532809/LICENSE)
- [SwiftProtobuf 1.29.0 license](https://github.com/apple/swift-protobuf/blob/1.29.0/LICENSE.txt)

## Required release inventory

For every included component record name/version, source URL and immutable
revision, downloaded/compiled hash, license identifier, full notice path,
modifications, and whether it is source-only, build-only or shipped at runtime.
Keep the actual dependency lock and generated license collection with the
corresponding release evidence. Explain exclusions instead of silently removing
notices. Do not ship SDK binaries in the source repository merely because a
historical private audit kit contained them.

No evidence here establishes copyright assignment for the recovered application
itself, approved operator/privacy facts, third-party endorsement or completed
independent security review.


## TON Connect testnet and observation codec — 10 December 2026

The unmodified official headless `@tonconnect/sdk@5.1.2` is loaded remotely,
only after explicit consent/action, from
`https://unpkg.com/@tonconnect/sdk@5.1.2/dist/tonconnect-sdk.min.js`.
The reviewed bytes match the published npm archive: 217852 bytes, SHA256
`345b153f25d5d13ca18ffe4feda1064f62c92e036cf2b90f0c50ff986ebda350`.
The page enforces SHA384 SRI from `web/ton-config.mjs`, anonymous CORS and no
referrer. It is not vendored into the source archive or hosting container.
SDK/protocol/isomorphic-fetch/eventsource packages are Apache-2.0; TweetNaCl
and TweetNaCl util are Unlicense dependencies of this remote SDK. Their licences
remain their own; YLDX does not relicense the remote runtime. Official registry
entries are retained in the picker; capability/transport availability determines
whether they can connect. SDK analytics is explicitly off. Transport keys use
an in-memory SDK storage implementation, separate from the public journal.

The shipped `web/ton-codec-0.63.1.mjs` is a derived public-observation bundle:
@ton/core 0.63.1, @ton/crypto 3.3.0 (official SHA256 module only),
@ton/crypto-primitives 2.1.0, buffer 6.0.3 and base64-js 1.5.1 (MIT), plus
jssha 3.2.0 and ieee754 1.2.1 (BSD-3-Clause). Own entry/shim are Apache-2.0.
All seven full upstream licence/copyright/disclaimer texts are distributed in
`web/ton-codec-0.63.1.LICENSES.txt`. The adjacent upstream legal comments are
included there. Build tools esbuild/native esbuild are MIT and not browser code;
full esbuild notice is retained under `tool/ton-codec/`. TweetNaCl is excluded
from this codec graph. No mnemonic, wallet-key or signing entrypoint is exported.

Exact package archives, hashes, browser resolution, narrowed source entry,
metafile, source hashes and a rebuild without npm/lifecycle scripts are in
`tool/ton-codec/`. Its README distinguishes the macOS reproduction actually run
from Linux execution still awaiting CI. This limited codec graph contains no
LGPL component; that is not a statement about the separate native WalletCore
SDK. Hash/SRI/reproduction are integrity measures, not independent audits.

`web/ton-icon-180.png` is a 180px rasterization of the owner's unchanged
`mark.svg`, not third-party icon artwork. It retains LicenseRef-YLDX-Brand:
2335 bytes, SHA256 `a6f520d978f619a1feeb6d1f93e1a76bb2e3344efc3f7fe5a20b3525d3ac55c0`.
No Telegram, TON Connect, Ape Wallet or other third-party brand asset is copied.
