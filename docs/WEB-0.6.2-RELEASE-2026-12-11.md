# Web 0.6.2 — accurate address action

The primary home action previously said Add funds / Top up while opening a
public-address form. It now says Add address in English, Italian, Spanish and
Russian on both web entries. The form remains a read-only public observer;
opening or submitting a blank form creates no address, key, storage record or
network request. Explicit developer-only testnet Receive remains separate.

This corrects the label, not the missing personal-wallet capability. Telegram
profile verification does not create keys, prove address ownership or restore
keys on another device. The existing native Ethereum creation/import flow is a
separate product; no merchant/company receive address is assigned to users.

Asset identity, exact amounts, USD freshness/hiding, separate LP, the connected
read-only eSIM catalogue, bot and account services are unchanged. No commercial
permission, paid order, card issuance, eSIM delivery or financial action is added.
[Existing asset scope](WEB-0.6.1-RELEASE-2026-12-11.md).

An executable regression covers both entries across all four locales, the empty
public observer, invalid blank submission, no generated address/request/write,
and preserved explicit testnet receive. Standard source checks and deterministic
build remain required. Actual installed/UI, public source and physical-device
acceptance must be recorded separately from these source claims.
