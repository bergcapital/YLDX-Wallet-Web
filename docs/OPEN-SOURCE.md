# YLDX Wallet source publication and licensing

Status: private audit preparation, 18 October 2026. The intended repository
name is **YLDX-Wallet** and product name is **YLDX Wallet**. This document is
an opening plan, not a claim that the repository is public or that every
recovered file has a transferable open-source license.

## Provenance is not a copyright assignment

The recovered `0.2.3+5` source is associated with
`BergMindset/yldx_mobile_card`, PR11 merge
`c93abe23b6f84635126fb4f65327506a12941dd0`. The supplied source copies contain
no root project `LICENSE` or `COPYING`, and no copyright-assignment evidence was
established by this review. A GitHub owner namespace, repository access, author
metadata or merge receipt does not establish copyright ownership of every file.

The user's instruction authorizes preparing and publishing the project's own
work. It does not change existing third-party licenses or establish missing
assignments for recovered material. Do not invent a legal entity, assignment or
blanket relicensing grant. Keep the original full product separately preserved.

GitHub distinguishes publicly viewable source from licensed open-source code;
without a license, ordinary copyright restrictions remain.
[GitHub licensing guidance](https://docs.github.com/en/repositories/managing-your-repositorys-settings-and-features/customizing-your-repository/licensing-a-repository)

## Licensing policy

New independently authored web companion code may be released under Apache-2.0
within the owner's authorized scope. Include the complete license and define
the covered paths clearly. Retain required attribution/modified-file notices;
the license does not grant rights to another party's trademark or font.
[Apache License 2.0](https://www.apache.org/licenses/LICENSE-2.0)

The supplied YLDX logo artwork in `web/mark.svg` and `web/wordmark.svg` retains
its separate trademark status; it is not relicensed under Apache-2.0. See the
source hashes and brand rules in [BRAND-APPLICATION.md](BRAND-APPLICATION.md).

Do not apply that choice automatically to recovered native/mobile source,
generated third-party code, photos, fonts or SDK components. If recovered code
is later included, document its exact provenance and applicable license/rights
separately. Calling a file “source-available” does not itself grant permission
to redistribute it or create derivative works. Files with unresolved rights
remain outside the public export until an appropriate permission is established.

For a mixed-license repository, maintain a path-to-license map, unmodified full
texts under an explicit license directory, and [THIRD_PARTY.md](../THIRD_PARTY.md).
Avoid a root statement that implies all content is Apache-2.0. Preserve each
component's existing notices and do not replace a third-party copyright holder.

## Public export allowlist

Publish a reviewed source snapshot containing only independently authored web
code, required tests/build configuration and lockfiles, these maintained docs,
explicit license/notices and a source manifest. Add a mobile subtree only after
its own source, rights and scope review. A fresh export must not recursively
copy a development workspace or historical Git history without inspection.

Exclude dependency/toolchain caches, builds, SDK binaries/archives, device data,
publisher keys, environment files, raw runtime logs, wallet databases and private
historical handoffs. Exclude the recovered commercial product-photo catalogue:
its provenance does not establish a transferable publication license. The
existing full product and historical evidence stay preserved outside this export.

Each public release must identify the source commit, file manifest, dependency
locks, build commands, artifact hashes and exact scope of tests. Reproducibility
or source-to-binary equivalence is a separate claim requiring its own evidence.
Open source is not proof of audit completion, no vulnerabilities or store approval.

## Reproduce the clean web snapshot

The reviewed machine-readable policy is `publication/web-source-files.json`.
Every selected source and target path has a license classification. `README.md`
is deliberately replaced by the web-only `publication/WEB-README.md`. Export
reads pinned regular Git blobs from a resolved commit, ignores replacement
objects and dirty/untracked workspace state, bounds UTF-8 input sizes, rejects
known credential patterns, and emits a deterministic ZIP. This is a heuristic
scan, not proof that every possible secret is absent.

```sh
python3 -B -m unittest discover -s tool/tests -p test_public_source.py
python3 -B tool/export_public_source.py --revision FULL_COMMIT_SHA
python3 -B tool/export_public_source.py --revision FULL_COMMIT_SHA --output /ABS/new-web-source.zip
```

Use a new absolute ZIP path outside the checkout; existing files are never
overwritten. The snapshot contains no Git history, mobile source or native SDK.
`PUBLICATION-MANIFEST.json` binds commit/tree, Git blob IDs, SHA-256, mode, size
and license per payload file. Compare that manifest/hash to a trusted release
record; it is not a digital signature or security certification. Verify a clean
extraction **before** generating build outputs:

```sh
python3 -B tool/verify_public_source.py
python3 -B -m unittest discover -s tool/tests -p test_public_source.py
node --test test/*.test.mjs
node tool/build.mjs
```

Python 3.10+ and Node 24+ are sufficient; no Node dependency installation is
needed. The verifier rejects unexpected payload files, modifications and symlinks;
ordinary `.git` metadata from a later clone is ignored. Verify source before
building because `dist` is generated. The full audit repository remains private;
preparing this snapshot does not change GitHub visibility or establish rights to
publish the recovered mobile application.

## Benchmarking and contributions

Use wallet interaction patterns as design references while writing an original
implementation. Do not copy MetaMask branding, restricted fonts or source under
an assumed MIT license. The inspected MetaMask Mobile license permits study but
restricts reproduction/derivatives; the extension also has specific restricted
license conditions. Recheck the exact component/revision before any reuse.
[Mobile license](https://raw.githubusercontent.com/MetaMask/metamask-mobile/main/LICENSE),
[extension license](https://raw.githubusercontent.com/MetaMask/metamask-extension/main/LICENSE)

Contributors must identify the origin and license of submissions, preserve
notices, and never submit real secrets or wallet state. A future contribution
policy may specify an inbound licensing mechanism; no signed contributor
agreement or transfer is implied by this document. “MetaWallet” has not been
identified as a specific upstream project and is not an approved code source.


## TON candidate 0.3.5 — separately licensed browser observer

The selected web snapshot now also includes the TON testnet workspace, pure
service-order core and unavailable-provider catalogue. Own code is Apache-2.0;
`web/ton-codec-0.63.1.mjs` retains Apache-2.0 own wrapper plus seven MIT/BSD-3-Clause
components. Full notices, narrow original entry, exact graph/pins and rebuild
are included. The remote official TON Connect SDK is unmodified, versioned and
SRI-pinned, not vendored/relicensed. The derived 180px own-brand PNG retains the
same separate brand scope. No native source/SDK, private history, account data,
reference video, spending keys or credentials are added to the public snapshot.
See THIRD_PARTY.md and TELEGRAM-TON-TESTNET-2026-12-10.md for the precise limits.
