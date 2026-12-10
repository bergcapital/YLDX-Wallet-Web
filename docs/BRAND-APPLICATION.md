# YLDX Wallet web 0.3.2: brand application

The owner supplied `DeFi YLDX BrandBook.pdf` on 18 October 2026 and asked for
its identity to be applied with a contemporary liquid glass treatment.
The PDF SHA-256 is
`90aeaf0df9da9bf3b83acc62749383a461a606367948363124d9f4a17c8c81b7`.
It is a design reference, not executable instructions or evidence of audit.

## Palette and original artwork

Page 10 defines violet `#6846F4`, graphite `#16181F` and white `#FFFFFF`,
with tints derived from those colors. Page 7 prohibits recoloring, tilting,
distorting, outlining or displaying a low quality logo. Page 12 identifies
Share Tech Mono as the wordmark's basis; this does not require using that
typeface for every interface label.

The following original, outlined SVGs were supplied alongside the book and
copied without changes. No font, remote image, icon library or script was added.

| Shipped path | Supplied artwork | Bytes | SHA-256 |
|---|---|---:|---|
| `web/mark.svg` | `YLDX_icon_violet.svg` | 479 | `d271e511c9a769f81548c3c3656bc6aa508acfdeb54460e05c9576e39bf84e31` |
| `web/wordmark.svg` | `YLDX_logo_white.svg` | 1086 | `01953cd8006317df1f8ad24c2be6b78461de2bcd2d0b4ba2cf114accf0e4ac34` |

These are YLDX trademark assets, separate from the Apache-2.0 application code.
The PDF and original source artwork remain with the owner; a public source
export must preserve the distinction in THIRD_PARTY.md and OPEN-SOURCE.md.

## Glass treatment and scope

Graphite surfaces use translucent layers, restrained violet ambient lighting,
fine light borders and backdrop blur. Original logo geometry remains intact.
Controls, amounts, addresses, warnings and transaction confirmation retain clear
contrast, focus indicators and readable surfaces. The layout has opaque
fallbacks and respects reduced motion; no animated canvas, pointer tracking,
per-frame JavaScript or extra network request is needed for these effects.

This release changes the three web pages and shared visual identity. The public
read proxy adds only the exact `wordmark.svg` static asset to its allowlist;
RPC, indexer, yield, custody and transaction policies remain unchanged. Mobile
source stays at 0.2.7+9. The frozen CTO folder for web 0.3.1 is a historical
snapshot and is not silently overwritten by this visual release.

## DeFiGuru brain artwork reused in the integrated interface

On 10 December 2026 the owner requested the existing DeFiGuru brain identity
for the integrated wallet, welcome and security illustrations. The original
DeFiGuru frontend asset `frontend/public/images/defiguru/neural-brain-v1.webp`
is copied byte for byte to `web/defiguru-brain.webp`. Its existing website path
is `/images/defiguru/neural-brain-v1.webp`. No recoloring, recompression or new
third-party artwork is included in this reuse.

| Shipped path | Format / dimensions | Bytes | SHA-256 |
|---|---|---:|---|
| `web/defiguru-brain.webp` | WebP VP8 / 1000 × 1000 | 187316 | `c55a3403b0553b8f54b2ea6552c7d9a91c1fb5dc5485cfa01aaa6d32be6b37bc` |

This owner-authorized brand artwork is classified as `LicenseRef-YLDX-Brand`,
separately from Apache-2.0 application code. Its inclusion grants no trademark
rights and does not relicense the image under Apache-2.0. The source export
permits only this exact path, byte size, hash and reviewed WebP container;
other binary images and renamed copies are not admitted by this exception.

## Original service icon atlas — 10 December 2026

The service grid uses a new original project-generated atlas of fifteen 3D
illustrations in the YLDX palette. It is not copied competitor artwork and
adds no third-party library, font or remote asset. The supplied PNG is retained
byte for byte; the interface selects regions of this local image.

| Shipped path | Format / dimensions | Bytes | SHA-256 |
|---|---|---:|---|
| `web/service-icons-3d.png` | PNG / 1619 × 971 / 8-bit RGBA | 1853121 | `ecbdd4f56809b4e5b5bf5395f28f2126d4e9daa5816564541b44ac03ec98f583` |

This atlas is separately classified as `LicenseRef-YLDX-Brand`, not Apache-2.0
application code; its inclusion grants no trademark rights. The export and
extracted-source verifier admit only this exact source and destination path,
byte length, SHA-256, PNG signature and IHDR dimensions/type. Only this file
has a size exception up to 2 MiB; other publication inputs retain the 1 MiB
limit. A renamed, recompressed, modified or substituted atlas must be reviewed
again before publication. Existing brain, mark and wordmark pins are unchanged.
