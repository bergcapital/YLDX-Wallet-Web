# Verification records

Current ERC20/LP source, build and runtime results are recorded in
[BUILD-REPORT.md](BUILD-REPORT.md). The initial figures below are historical;
they do not describe the subsequent token implementation or its Android artifacts.

## Initial source audit handoff

Private audit mirror at merge `c5edbf41fa62e49ef8f7cd87b0826eae81f8d86c`,
18 October 2026. Product: YLDX Wallet. All statements in this section refer only
to that initial snapshot.

- The original reviewed source package contained 222 source files, including 195 mobile files. The mirror retains all 222; README distribution instructions and self-repository URLs were adapted for this direct checkout. Mobile source bytes are unchanged.
- Web: 72 mocked-provider cases passed locally; deterministic static output contains 9 authored assets/modules plus release.json. No real web wallet, signature, transaction or live deployment was tested.
- Mobile: analyzer clean; 181 host tests passed, one existing iOS-candidate default skip; 15 candidate-channel mocks passed. These are supporting tests, not native execution. No new standalone APK/AAB/IPA was built.
- Existing Android vault/sign/recovery runtime evidence belongs to the separate historical 0.2.3+5 build, not a binary of this checkout. iOS remains uncompiled and unexecuted.
- Source-package restoration independently checked all 222 SHA-256/size entries and all 195 mobile entries. Five malformed/corrupt/unsafe-path cases refused before writing source. This was a local delivery check, not a GitHub attestation.
- Published source and invitation state must be recorded separately from local tests. No independent security audit, legal clearance, publisher signing, store upload or store approval is claimed.

Run node --test test/*.test.mjs and node tool/build.mjs. For the mobile host checks, see mobile/README.md.

The open-source rights review and compiled-component SBOM remain open; the repository stays private. Apache-2.0 for the new companion does not relicense the recovered mobile application, SDKs, fonts or trademarks.
