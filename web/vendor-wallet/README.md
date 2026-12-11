# Local Ethereum crypto primitives — review candidate

This bundle uses exact official `@scure/bip39`2.5.0, `@scure/bip32`2.5.0,
`@scure/base`2.5.1, `@noble/curves`2.5.0 and `@noble/hashes`2.5.0. All five
packages are MIT; distribute `crypto-bundle.LICENSES.txt` with the bundle.
Source bytes are unmodified; esbuild0.28.2 produces a derivative, tree-shaken
standalone browser ESM. Its local entry exports crypto primitives for the
wrapper/tests, not an accepted account signer. Application code uses
`../vault-crypto.mjs` as its narrower public boundary.

No package manager, lifecycle script, dependency-range resolution, external
runtime import, Node/Buffer shim, CDN, network request or source map is used.
The upstream wordlist and algorithms remain inspectable in the bundle and exact
official archives identified by SHA512 in `package-pins.json`. The adjacent
metafile, per-input SHA256 lock, complete runtime package/licence inventory and
registry archive/file provenance bind the actual inputs. `esbuild-LICENSE.md`
is the separate MIT build-tool notice; it is not a browser dependency.

Reproduce into a **new absolute directory outside the repository**:

```sh
python3 -B tool/prepare_web_wallet_crypto.py --verify --work-dir /absolute/new-empty-build
```

Only `https://registry.npmjs.org` is admitted for pinned metadata/tarballs.
Archive SHA512 and exact published dependency metadata must match committed
pins before safe extraction or execution of the pinned host esbuild executable.
No existing npm config, auth or environment file is consulted. Current tooling
has Darwin ARM64 and Linux x64 build pins. Darwin ARM64 reproduction passed
locally; the exact runtime modules, notices and input locks also reproduced in
[private CI48829895608](https://github.com/bergcapital/YLDX-Wallet/actions/runs/48829895608)
on Linux. This is reproducibility evidence, not an independent security audit. The generated `output`
files are inspected/compared; the tool never writes to the app source directory.

Registry signatures/attestations are recorded as present but **not verified**.
Content hashes are not publisher-signature verification. `advisory-review.json`
records a dated official npm public advisory query for exact versions; an empty
response is not evidence that no vulnerability exists. No private repository,
user data or credential was sent by that query.

The [BIP39](https://github.com/paulmillr/scure-bip39#security) and
[BIP32](https://github.com/paulmillr/scure-bip32#security) upstream pages describe
independent Cure53 audits of1.0.x and later self-audits; their2.5.0 releases and
our composition must not be presented as that original audit target.
[Noble curves](https://github.com/paulmillr/noble-curves#security) also documents
version/scope-specific audits and JavaScript timing limitations. None is an
independent audit of YLDX's vault, UI, backup, lifecycle, persistence or delivery.

Public BIP39/BIP32/Ethereum test vectors are **NEVER TO BE FUNDED**. Tests do not
use customer phrases/keys or perform network signing/broadcast. This foundation
does not activate wallet creation on the existing site by itself.

## Separate public receive QR and offline test fixtures

`receive-qr.mjs` is the separately tree-shaken official `qr`0.7.2 encoder,
14,532 bytes. Distribute its full `receive-qr.LICENSES.txt`: original MIT and
Apache2 texts plus the upstream README's Paul Miller/ZXing attribution. These
are upstream notices, not a new global licence claim. No camera, DOM, reader,
remote image or general QR payload API is exposed by the wallet wrapper.

`extra-package-inventory.json` distinguishes QR runtime from test dependencies.
The matching decoder in `test/support` is TEST ONLY and retains the same QR
notices; raster decode testing uses this upstream implementation, not a physical
scanner or independent-library proof. `fake-indexeddb`6.2.7 is Apache2, zero
dependencies and separately bundled for offline tests only. It exports
`indexedDB`, `IDBFactory` and `IDBKeyRange`; it installs no browser globals.
Neither test module is a production IndexedDB fallback or web release asset.
Their build graphs/input locks live next to their test files. All are generated
by the same pinned offline-after-fetch tool, without npm installation in CI.
