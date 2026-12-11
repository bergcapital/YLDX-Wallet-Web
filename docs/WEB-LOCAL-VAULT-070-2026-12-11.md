# Web 0.7.0 — local wallet review candidate

This source adds a real local Ethereum vault. It is not a completed multichain
signer, an independent security audit, or acceptance for valuable customer funds.
Installed source, HTTPS readback and publication are recorded separately after
delivery; a successful source test does not establish a deployed service.

## User path

An explicit home action opens a dedicated same-window document. A fresh local
launch ticket binds the currently verified Telegram profile, or the standalone
browser namespace, and locale. It contains no Telegram launch credential. This
namespace is not blockchain ownership proof or a cloud recovery service.

The document loads only local reviewed modules and no Telegram SDK. HTTP policy
has `connect-src 'none'`, self-only scripts/styles, no form actions, no referrer,
no store and same-origin opener policy. Opener-bearing entry is rejected. The
trusted Telegram Web frame is allowed so the full-navigation flow works there;
arbitrary embedding is not allowed. Native Telegram/WebView and physical-phone
acceptance still require real devices.

Creation uses native CSPRNG entropy and 24 English BIP39 words. Import accepts
valid English BIP39 lengths12/15/18/21/24; there is no extra BIP39 passphrase.
The fixed Ethereum path is `m/44'/60'/0'/0/0`, chain1. ETH and standard Ethereum
ERC20, including USDT/USDC, use the resulting EOA. No BTC/TON custody is added.

The user must record the backup, answer three randomly selected word checks,
review the address and explicitly confirm replacement during recovery. Receive
QR/copy is offered only after an exact durable write and fresh current-head
readback. A reload shows a locked vault without trusting plaintext metadata's
address; successful password unlock rederives and verifies it.

## Persistence and lifecycle

Fixed PBKDF2-SHA256/600000 and AES256-GCM bind profile/network/address/path and
cipher metadata as authenticated data. Native WebCrypto is required; there is no
weak crypto or memory-only persistence fallback. Password length is12–256
Unicode scalar values, at most1024 UTF8 bytes. Length does not prove entropy.

IndexedDB provides atomic first-create and revision compare-and-swap. Prior
encrypted revisions are retained up to16; a full history is never silently
deleted. Missing head with retained ciphertext is an inconsistent/unknown state,
not an empty wallet. No historical-revision selector is implemented. Storage
failure, ambiguous late write, cancellation, concurrent head change and account
switch fail closed. Visibility/pagehide/window-blur locks and clears visible
inputs/word nodes; detached handlers and late async results are fenced.

JavaScript strings and library/GC copies cannot be reliably zeroized. Hosted
updates, XSS, hostile extensions/browser/OS, keyboard capture, password guessing,
storage eviction and lost backups remain threats. This does not promise that
the operator can never change future hosted code. Keep recovery words offline;
Telegram login and support cannot recover keys or reset the local password.

## Services and release limits

Existing public Ethereum/Base tokens and canonical Uniswap-v2 LP observation,
TON native/jetton/history reads, four locales, ecosystem pages and learning game
remain available. Read-only eSIM retail catalogue is separate from a personal
quote, payment, purchased eSIM, installation or delivered service.

Private source adds one shared existing profile/auth/SQLite runtime for account,
card readiness and eSIM capabilities. It preserves profile IDs and has no paid,
quote, owned-card or delivery dispatch routes. These endpoints explicitly report
commercial capability as unavailable. Cards and eSIM pages offer an explicit,
fresh signed Telegram availability check, with no background commercial action
or browser-mode identity fallback. Supplier metadata or preorder counts are
never treated as customer cards or a funded balance. No supplier purchase or
customer credit was performed by this release work.

Open gates: reviewed mainnet send/signing UX and transaction execution;
multichain key derivation/signing; independent vault/security review; real-phone
backup/recovery/QR/lifecycle acceptance; card ownership/programme and customer
binding; authorised commercial eSIM scope and paid settlement/fulfilment;
funding/refunds/reconciliation; publisher signing and store submission.

## Verification

Offline tests cover public unfunded vectors, real WebCrypto encryption/open,
QR raster roundtrip, actual core plus IndexedDB transaction fixtures, controller
races, DOM scrubbing, isolated launch and exact HTTP/CSP asset boundaries. Test
IndexedDB and QR decoding modules are excluded from the static runtime.
Local browser acceptance uses only the public `abandon … about` BIP39 fixture,
never to be funded. It is not customer-wallet or physical-device acceptance.

The five noble/scure runtime packages are MIT. QR0.7.2 retains its upstream
MIT-or-Apache2 terms and full attribution; fake-indexeddb6.2.7 is Apache2 and
test-only. Exact official archives, SHA512 pins, full notices, source locks,
build graphs and reproduction tooling accompany the public source. Registry
signature metadata is recorded but not cryptographically verified. An empty
dated advisory result is not proof of no vulnerabilities.
