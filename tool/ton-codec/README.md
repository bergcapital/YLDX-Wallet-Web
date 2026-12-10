# TON observation codec: reproducible build

This entry compiles selected public serialization/observation APIs from
`@ton/core@0.63.1` into a self-contained browser ESM. It does not import wallets,
accept recovery phrases, sign messages, make network requests, persist data or
establish chain finality. It is not independently audited.

## Reproduce outside the repository

Use Python 3, Node.js 24+ and a **new empty absolute directory**:

```sh
python3 tool/ton-codec/reproduce.py --node /absolute/path/to/node --work-dir /absolute/path/to/new-empty-build
```

The script fetches exact packages only from `https://registry.npmjs.org`, checks
published metadata against the committed SHA512 pins and then verifies each
archive. It safely extracts those archives directly. **No npm CLI, dependency
range resolution, lifecycle scripts, auth, audit or funding requests run.** An
isolated `.npmrc` also disables scripts/audit/funding; no existing npm config is
read. Registry signatures are recorded as present but **not verified**. Hash
verification is not publisher-signature verification or a security audit.

All extracted files are hashed before the official esbuild executable runs.
`esbuild@0.25.12` uses `platform=browser`, ESM, ES2022, minification, no source map,
no external imports, and a module-local `buffer@6.0.3` injection. The injected
Buffer is not assigned to a browser global. Prefer string-based helper APIs or
`Cell.fromBase64`; native Node Buffer objects are a different implementation and
are not accepted as a universal cross-realm Buffer ABI.

An explicit alias maps `@ton/crypto` to its **unmodified official published**
`dist/primitives/sha256.js`. Core's cell observer needs only `sha256_sync`; this
avoids bundling the unrelated signing, mnemonic, password and HD paths from the
CommonJS index. The official browser field for `@ton/crypto-primitives` is used.
The public exports do not include signing, key-generation or mnemonic methods.

Tested locally: macOS arm64, Node 24.24.0, esbuild 0.25.12. Linux x64 has an exact
native toolchain pin and the same script, but was **not executed in this local
review**. Do not claim cross-platform byte reproducibility until it runs there.
The tests run the resulting ESM in an isolated VM realm with no Buffer, process,
require, window, fetch or external imports, and also rebuild it byte-for-byte.
This supports browser compatibility; it is not acceptance on Telegram/iOS/Android.

## Actual bundled runtime graph

| Package | Version | Licence |
| --- | --- | --- |
| `@ton/core` | 0.63.1 | MIT |
| `@ton/crypto` (SHA256 module only) | **3.3.0** | MIT |
| `@ton/crypto-primitives` (browser entry) | 2.1.0 | MIT |
| `jssha` | 3.2.0 | BSD-3-Clause |
| `buffer` | 6.0.3 | MIT |
| `base64-js` | 1.5.1 | MIT |
| `ieee754` | 1.2.1 | BSD-3-Clause |

`tweetnacl@1.0.3` (Unlicense) is installed because the upstream crypto package
lists it, but the alias excludes it from the browser bundle. esbuild and its
host executable are MIT **build tools**, not browser runtime dependencies.
`runtime-packages.json` inventories the browser bundle and installed **runtime**
dependencies excluded from it. Host-specific esbuild packages are build tools;
the portable inventory points to their exact `package-pins.json` and the actual
host's `registry-provenance.json`. It does not pretend a Darwin executable was
installed on Linux, or the reverse. The offline tests vary only synthetic native
provenance, assert the runtime inventory stays byte-identical, and restore the
actual installation record before completing.

No LGPL component appears in this bundle's recorded input graph; this statement
applies only to this codec, not the mobile SDK or the complete wallet product.

Distribute the adjacent `ton-codec-0.63.1.LICENSES.txt` with the JS. It retains all
seven upstream full copyright/permission/disclaimer texts, including BSD
no-endorsement conditions. `registry-provenance.json`, `package-pins.json`,
`runtime-packages.json`, `runtime-source-lock.json` and `esbuild-metafile.json`
record the exact sources. The public metafile uses only source-relative paths; host-local injection paths are normalized at generation. Five output files, including that graph, are checked byte-for-byte. This is a technical licence inventory; it is not a
legal opinion about providers, financial services, trademarks or store policy.

## Narrow APIs

- `normalizeExternalBoc(base64)` -> `{messageHash, destination}`. A lower-case
  64-hex **TEP-467 normalized external-in message hash**, and raw TON destination
  `workchain:64hex`. It is not a transaction hash or proof of execution.
- `inspectTransaction(rawHex)` -> immutable JSON-safe `{hash, accountHash, lt,
  now, outMessagesCount, description, inMessage, outMessages}`. Quantities use
  decimal strings; no BigInt or raw BOC is returned.
- Unmodified selected core APIs: `Cell`, `beginCell`, `Dictionary`, `Address`,
  `loadMessage`, `loadTransaction`, `storeMessage`.

Normalization uses `src=addr_none`, `import_fee=0`, absent StateInit and body by
reference (`forceRef:true`) per TEP-467. The original source/import fee/init/body
layout therefore does not change the normalized identity; changing destination
or body does. These rules follow the official
[TEP-467](https://github.com/ton-blockchain/TEPs/blob/8b3beda2d8611c90ec02a18bec946f5e33a80091/text/0467-normalized-message-hash.md)
and [TON message lookup documentation](https://docs.ton.org/applications/ton-connect/how-to/message-lookup).

Transaction message hashes use **original message cells**, obtained from the
transaction root's first reference and its incoming maybe-ref/outgoing dictionary
of cell refs. Parsed messages are never reserialized to establish those hashes:
valid inline and referenced bodies can have the same meaning and different hashes.
The synthetic fixtures deliberately exercise both layouts and require matching
sender/recipient original message hashes.

Message summaries contain `hash`, `normalizedHash` for external-in, `type`, raw
internal `source`/`destination`, exact native `value`, `bounce`, `bounced`,
`bodyEmpty`, `hasInit`, and `extraCurrency`. Unsupported external address sides
are null. Description summaries retain type/aborted/destroyed, compute
(type/success/exitCode/reason), action
(success/valid/noFunds/resultCode/totalActions/skippedActions/messagesCreated),
and bounce-phase type. No action result alone is labelled settlement or delivery.

The parser intentionally rejects legacy BOC magic, multiple roots, absent or
unreachable cells, invalid indices/framing, cache/hash descriptors, exotic cells,
nonzero cell levels, trailing bytes, noncanonical base64, more than 64 KiB,
4096 cells, depth 128, or 256 outgoing messages. It exhausts the root and message
reference envelope and cross-checks the declared outgoing count. These are narrow
review limits; unsupported input stays unknown, not successful. Exotic/pruned
proof support needs a separately reviewed proof verifier.

The BOC does **not** prove the network. The caller must independently bind trusted
provider/block metadata to the intended network. Normalized external identity
alone does not bind wallet-code semantics or prove the intended transfer. A receipt
verifier must bind the sender account, original outgoing message hash, exact
recipient/value/body and recipient transaction, reject emulation/incomplete or
contradictory results, and preserve unknown outcomes without re-dispatching.

No example is a funded wallet or signed transfer. `generate-fixtures.mjs` creates
only synthetic unsigned message/transaction cells with public repeated-byte
addresses and dummy bodies. They are never submitted to a chain.
