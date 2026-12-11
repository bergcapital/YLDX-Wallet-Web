# Local Ethereum vault core — source review contract

`web/vault-crypto.mjs` is a new, inactive client-side foundation. It adds no
storage, route, Telegram authority, network, signing or paid-service capability.
It is not an independently audited wallet or a Trust Wallet/Rabby equivalent.
Existing native files, production entries, versions/manifests and publication
allowlists are unchanged by this isolated change.

## Exact API

- `canUseVaultCrypto()` returns a readiness boolean: secure context and native
  WebCrypto `getRandomValues/importKey/deriveKey/encrypt/decrypt` must exist.
- `createMnemonic()` returns24 English words from32 CSPRNG bytes. No RNG,
  entropy, length or fallback argument is accepted in production.
- `normalizeMnemonic(text)` validates English BIP39 checksum and12/15/18/21/24
  words, normalizing NFKD, whitespace and case. Maximum input512 code units.
- `deriveEthereumAddress(mnemonic)` returns EIP55 address at exactly
  `m/44'/60'/0'/0/0`, with the empty BIP39 passphrase only. It never exports the
  private key/seed. The same phrase gives the same address; import is recovery,
  not fresh key generation. A user's additional BIP39 passphrase is unsupported
  and must not be silently ignored by import UX.
- `sealVault({mnemonic,password,context})` returns a frozen JSON-safe encrypted
  capsule. `openVault(capsule,password,context)` returns `{mnemonic,address}`
  only after GCM authentication and an independent address rederivation.
- `validateCapsule(capsule,context)` returns true or throws; it validates shape,
  parameters/context/bounds only and does **not** return a trusted address.
- `encodeReceiveQrMatrix(address)` returns frozen41×41 boolean modules for
  `ethereum:<EIP55 address>@1`, with QR version4, medium error correction, byte
  mode and a four-module quiet zone. No HTML/SVG, amount or arbitrary payload is
  accepted. Only display an address from a fresh successful open/creation flow;
  QR encoding does not prove custody. Runtime uses official `qr`0.7.2 locally.

Context has exactly `{profileId,network:'ethereum',chainId:1}`. Profiles are only
`browser-v1` or `wa_` plus32 URL-safe characters. This binds local namespaces;
it is not server-verified blockchain ownership or a Telegram recovery key.
No chain/path/passphrase/KDF override, extra field or injected RNG is accepted.
ETH and standard ERC20 on Ethereum use this same EOA; BTC/TON custody and other
chains are not introduced.

The v1 capsule binds type/version/profile/network/chain/address/path and all
cipher/KDF metadata in canonical UTF8 AES-GCM additional authenticated data.
It uses fixed PBKDF2-SHA256/600000, a fresh16-byte CSPRNG salt, AES256-GCM, a
fresh12-byte IV and128-bit tag. Derived keys are nonextractable. This password
KDF is separate from BIP39's standard PBKDF2-SHA512/2048 mnemonic derivation.
Vault passwords have12–256 Unicode scalar values and at most1024 UTF8 bytes,
are not trimmed/normalized, and must losslessly encode. Weak user choices are
still possible; length alone does not establish entropy or theft resistance.

The capsule has a4096-byte bound with exact plain-data shape and stricter fixed
field/hex/ciphertext bounds checked before KDF. Accessors/unknown properties,
unsupported versions/algorithms/costs, invalid checksums, foreign profiles and
malformed/oversized payloads fail closed. Object references are snapshotted
before awaits. No password hint, debug secret or underlying exception is exposed.
Stable `VaultCryptoError.code`/message values are `VAULT_UNAVAILABLE`,
`INVALID_ARGUMENT`, `INVALID_MNEMONIC`, `INVALID_PASSWORD`, `INVALID_CONTEXT`,
`INVALID_CAPSULE`, `DERIVATION_FAILED`, `VAULT_ENCRYPT_FAILED` and
`VAULT_UNLOCK_FAILED` (QR additionally `INVALID_ADDRESS`/`QR_FAILED`). Wrong password/authenticated-content failures share the
last generic error. UI must translate codes without rendering input/exception
details.

## Integration obligations and limits

Only a dedicated page with no third-party/Telegram scripts, no opener, restrictive
CSP and no network should handle phrases/passwords. Keep strings in transient
closures, outside ordinary state, DOM after use, logs, clipboard, URLs and web
storage. Browser strings/GC/library internal copies cannot be reliably zeroized;
explicit buffer wiping is best effort, not a guarantee. A hostile hosted update,
XSS, compromised browser/OS or extension can still observe secrets.

AAD metadata is public and untrusted until successful unlock/rederivation.
Do not show its address as a trusted receive destination on reload. Encryption
is not replay/version/rollback protection. The owner of persistence must implement
atomic create/CAS replacement, retain/reconcile encrypted revisions, avoid
overwriting an existing wallet and resolve durable-write-then-cancel via inspect.
Backup verification, account-switch/visibility/pagehide fences, human consent,
password/phrase loss, WebView eviction and new-device recovery need explicit UX
and real-phone acceptance. Telegram login alone cannot recover lost keys.

All tests use published/synthetic never-fund fixtures. They exercise BIP39/BIP32
and Ethereum identities, generation's32-byte RNG boundary, real WebCrypto600000
KDF/encryption/unlock, fresh salts/IVs, corruption/wrong-password/foreign-owner,
AAD tampering, malformed parameter rejection before cryptographic work, and
rederivation even for an authenticated but mismatched address. An isolated realm
also runs the standalone bundle without Node/Buffer/network globals.

QR raster decode checks use the same project's separately bundled official
decoder as a TEST ONLY reference. This is not independent scanner acceptance.
`test/support/fake-indexeddb.mjs` is official6.2.7, Apache2, bundled separately
for offline transaction/CAS/abort tests. It is never a runtime storage fallback
and must not be copied into production web assets.

Run offline: `node --test test/vault-crypto.test.mjs` and
`python3 -B -m unittest discover -s tool/tests -p test_web_wallet_crypto_prepare.py`.
Reproducible dependency tooling and full notices are documented in
[`web/vendor-wallet/README.md`](../web/vendor-wallet/README.md).
Independent security/rights review and actual physical wallet creation, backup,
recovery, Receive/QR and lifecycle acceptance remain open. No real secret,
customer profile, funding, transaction, supplier purchase or live activation is
part of this source-only foundation.
