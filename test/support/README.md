# Offline test dependencies — never ship as wallet runtime

- `fake-indexeddb.mjs`: original official fake-indexeddb6.2.7, Apache-2.0,
  zero dependencies, standalone browser-format ESM. Exports `indexedDB`,
  `IDBFactory`, `IDBKeyRange`; no globals are auto-installed. Prefer a new factory
  per test. It exercises async requests/transactions but cannot establish real
  browser/WebView persistence, quotas, eviction or durability.
- `qr-decoder-test.mjs`: official qr0.7.2 decoder, separate from the production
  encoding-only module. Full MIT/Apache2/ZXing notices are adjacent. Decode
  tests establish an upstream raster round trip, not physical scanning.

`tool/prepare_web_wallet_crypto.py` reproduces both from exact SHA512 registry
archives and the pinned esbuild host executable without npm/lifecycle scripts.
Build graphs and source locks record inputs; the exact shared package pins and
archive/file provenance are under `web/vendor-wallet`.
These modules are only test support, never a storage fallback, bootstrap script,
production web asset, seeded wallet or financial capability.
