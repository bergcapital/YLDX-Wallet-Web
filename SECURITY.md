# Security review, not a security certification

This repository is an audit workspace. Do not use funded wallets, real recovery phrases or mainnet assets for review.

The web companion has no recovery-phrase/private-key inputs, custody backend, signing library, seed generation, tracking scripts or startup RPC calls. Signing is delegated to a user-selected external EIP-1193 wallet. That wallet, RPC provider, browser extensions, host and device are separate trust boundaries. Web transfers only support Sepolia; the web explorer reads Ethereum, Base and Sepolia. Labels do not verify LP identity.

Mobile 0.3.0+10 has separate immutable Sepolia and Ethereum build profiles. Native custody performs a strict protocol/profile handshake before wallet inspection, rejects a wrong-chain draft, and isolates profile identities and storage. Neither source support nor offline fixtures establish safe real-money custody. No runtime network switch or automatic seed migration is implemented. See [profile contract](docs/MAINNET-PROFILE-CONTRACT.md).

Source review does not prove a published binary or website matches source. Compare `release.json` with a locally built manifest; record source commit and hosting configuration. Reproducible native builds, compiled-component SBOM, physical-device backup/recovery/upgrade tests, iOS validation and independent audit remain release gates. There is no unconditional security or licensing guarantee.

For a suspected vulnerability, contact an existing verified project maintainer privately. Never post seeds, private keys, access tokens or funded-wallet backups in issues, PRs, Telegram or support forms. No dedicated disclosure mailbox or bug bounty is claimed until it is configured.

See [threat model](docs/THREAT-MODEL.md) and [audit checklist](docs/AUDIT-CHECKLIST.md).
