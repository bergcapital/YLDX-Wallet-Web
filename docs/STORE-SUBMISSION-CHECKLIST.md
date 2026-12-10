# Store submission inventory

This checklist prepares an accountable submission; it does not authorize an
upload. Keep TestFlight, Play internal testing and public production separate.
The current 0.3.0 candidate has separate immutable Sepolia and Ethereum profiles. Source implementation does not establish mainnet custody acceptance. Keep the exact declared network consistent through build, device checks, reviewer instructions and store metadata. Approvals, arbitrary calldata, NFTs, investments, cards and managed services remain excluded.

## Offline check

From the repository root, use Python 3.10 or later:

```sh
python3 -B mobile/tool/store_submission_preflight.py --network-profile ethereum --json
python3 -B mobile/tool/store_submission_preflight.py \
  --profile /ABS/ordinary-external/operator-release-profile.json --json
python3 -B -m unittest discover -s mobile/tool/tests \
  -p test_store_submission_preflight.py -v
```

Without a profile or track the tool inventories all four tracks. `--track` can
select `apple-testflight`, `apple-production`, `google-internal` or
`google-production`; it must agree with a supplied profile. `--network-profile` names the expected immutable source configuration (default `sepolia`); it does not build or prove an artifact. An old Sepolia receipt cannot establish an Ethereum build.

- Exit **2**: valid inventory, **NOT_AUTHORIZED_TO_SUBMIT**. This is expected.
- Exit **1**: invalid, unsafe, missing referenced or changed input. Fix it before
  relying on the inventory. Error output contains fixed codes, not profile data.
- There is no automatic ready/approval exit, `--force`, signing, network,
  account access, URL fetch, upload or filesystem-writing mode.

`SUPPLIED_UNVERIFIED` and `DECLARED_*` record omissions and supplied material;
they never mean verified Organization status, accepted terms, legal clearance,
independent security acceptance or a working URL. A public certificate digest
does not prove X509 validity, private-key control or publisher authority. ZIP/CRC
checks do not verify a release signature. Source manifest checks cover **listed**
files; completeness, executable modes, immutable Git/commit identity and
source-to-binary provenance require the separate release review.

## External non-secret profile

Keep the profile and every referenced file outside the checkout, on ordinary
absolute paths without symlink parents or `..`. Do not pass Apple account
exports, cookies, authentication headers, API tokens, passwords, seeds, vaults,
private certificates/keys, `.env` files or device data. The tool rejects known
secret patterns/fields; this is not a comprehensive secret detector.

An intentionally incomplete starting profile is:

```json
{
  "schema": "yldx.store-submission-profile.v1",
  "track": "apple-testflight",
  "operator": {
    "legalEntityName": "",
    "jurisdiction": "",
    "supportEmail": "",
    "privacyUrl": "",
    "supportUrl": "",
    "territories": []
  },
  "accounts": {},
  "release": {},
  "evidence": {}
}
```

Unknown fields, duplicate JSON keys, boolean account/approval claims, secret
material and mismatched references fail closed. Empty/`none`/`pending` text does
not satisfy an owner fact. Territories use unique two-letter uppercase codes;
syntax does not establish legal eligibility in those territories.

Only these fields are supported:

| Object | Fields |
|---|---|
| Top level | `schema`, `track`, `operator`, `accounts`, `release`, `evidence` |
| `operator` | The six fields in the example above. URLs must have public HTTPS syntax, no credentials/query/fragment. The tool does not check DNS, TLS, page content, operator ownership or availability. |
| `accounts` | `appleOrganization`, `appleOwnerTerms`, `googleOrganizationActivation`, `googleOwnerTerms`: file reference or `null` |
| `release` | `version` (full pubspec version plus build), `applicationId`, `sourceCommit` (40 lowercase hex), `sourceManifest`, `artifact`, `artifactReceipt`, `publicCertificate`, `certificateSha256` (public DER fingerprint, 64 lowercase hex) |
| `evidence` | `deviceAcceptance`, `externalSecurityReview`, `territoryLegalReview`, `storeMetadataReview`, `privacyPageReview`, `supportPageReview`, `testingTrackReview`: file reference or `null` |

A file reference is exactly `{"path":"/ABS/ordinary-file","sha256":"<64 lowercase hex>"}`.
Account/review evidence must be bounded, non-secret `.json`, `.md` or `.txt`
observations prepared for release review, not private console exports. The tool
does not echo their content or paths. Artifacts are bounded APK/AAB/IPA ZIPs;
certificate input is **public PEM only**. Hashes bind the bytes supplied now;
they are not an independent endorsement of the author or a PASS in the file.

The source manifest format is the existing `yldx.wallet.direct-source.v1` with
`sourceFiles` and `files[{path,bytes,sha256}]`. Use a newly frozen manifest from
the actual release commit, not a historic report with matching version text.

## Ordered release gates

1. **Operator and accounts.** Confirm the actual legal entity, jurisdiction,
   public support contact, app rights and approved territories. In the real
   consoles verify Apple Organization enrollment and Google Organization
   activation/identity completion, plus current owner-accepted agreements.
   Payment, registration, an interrupted identity check, a checkbox or an
   invitation does not establish activation or accepted terms. The tool performs
   none of these account actions. Apple's wallet rule requires Organization
   enrollment; Google names cryptocurrency software wallets among services
   requiring an Organization account. [Apple 3.1.5](https://developer.apple.com/app-store/review/guidelines/#cryptocurrencies),
   [Google account type](https://support.google.com/googleplay/android-developer/answer/13634885?hl=en).
2. **Public mobile policy/support.** Verify reachable HTTPS pages with approved
   operator/contact/territories and the actual mobile native/RPC/SDK data flows,
   retention and support process. Website deployment or a web-only policy does
   not satisfy this by itself. Verify that the full mobile policy/support path
   is accessible in the app and the listing; do not claim a DRAFT is published.
   Apple's completeness, contact and privacy rules apply to the final content.
   [Apple guidelines 1.5, 2.1, 5.1.1](https://developer.apple.com/app-store/review/guidelines/).
3. **Frozen source and exact build.** Review the current application IDs,
   version/build, dependency pins, notices, privacy manifests, permissions and
   immutable commit/source inventory. Record source checks, hosted CI status,
   artifact verification, runtime results and independent findings separately.
   A blocked CI billing job is not a green test result; local test receipts are
   still distinct evidence. Preserve historical failures without relabeling.
4. **Publisher artifacts.** Supply the approved external signing setup to a
   separately reviewed build process. Verify the actual upload certificate and
   app record, not just the name of a `.pem` file or an asserted role. The current
   Android `release_android.sh` can validate owner-supplied external signing and
   AAB payload signatures; it does not enroll the publisher or upload. The
   included `audit_android_artifacts.py` deliberately accepts only debug/
   verification roles, so its PASS cannot prove publisher signing. Its receipt
   must match the exact artifact, version, application ID and public DER
   fingerprint even for internal inventory. The current iOS review runner is
   **unsigned only**: an approved archive/export pipeline and distribution
   identity remain separate work. An unsigned device build, Simulator app or
   compiled XCTest bundle is never an App Store/TestFlight upload artifact.
5. **Exact-build acceptance and external review.** Complete the current iOS SDK
   tests with four named passes and zero skips; a build-for-testing receipt
   proves compilation only. Exercise protected custody/UI, real OS authentication,
   full human backup/import/recovery, cancellation, lock/background/restart,
   upgrade, ambiguous sends and manual reconciliation on the advertised device
   range. Retain Android target/API/ARM64 and ELF/ZIP/16 KB runtime evidence.
   Obtain a source/artifact-bound independent security review and close or accept
   findings explicitly. A repository invitation, agent review or offline public
   signing vector is not completion of that external review.
6. **Choose the distribution track.** Use the table below, prepare accurate
   metadata/reviewer instructions and inspect the real console requirements.
   Account-specific testing and territory/legal obligations are owner checks;
   do not apply personal-account rules universally to an Organization account.
7. **Upload, review, release.** Only after owner authorization and the above
   checks, record the actual store upload/build ID, processing, review and
   distribution receipts. No local tool result, source merge, deployment or
   chain receipt establishes store submission or approval.

| Track | Boundary |
|---|---|
| Apple TestFlight | Authorized signed export, Organization/account/terms, truthful beta/reviewer material and required Apple processing/review. It is testing, not public App Store acceptance. Apple directs beta/demo distribution to TestFlight. [Apple 2.2](https://developer.apple.com/app-store/review/guidelines/#beta-testing) |
| Apple production | Finished-product suitability, device acceptance, privacy/support/metadata, distribution identity and actual App Review. Source support for Ethereum is not finished-product acceptance. Declare the exact network truthfully; do not hide remotely activated features. |
| Google internal | Authorized publisher AAB and active Organization/app record. Google exempts apps **exclusively** on internal testing from the Data safety form; confirm actual exclusivity. This is not a privacy-policy, security or other applicable declaration waiver. [Google Data safety](https://support.google.com/googleplay/android-developer/answer/10787469?hl=en) |
| Google production | Correct final AAB/upload identity, finished-product and exact-build acceptance, required testing/access and actual financial/privacy/listing declarations. Confirm the actual account's production access and retain console receipts. |

The tool intentionally cannot close the manual signing/account/legal/security/
store-state gates with booleans or self-authored documents. Recheck current
official requirements at the actual submission date; this checklist is not
legal advice, an independent audit or a promise of store acceptance.

Current private review materials: `SECURITY-LICENSE-REVIEW-2026-10-18.md` and
`PHYSICAL-DEVICE-ACCEPTANCE.md`. The final Android protobuf remediation has new
exact-build evidence; historical Android artifacts remain separate. These private
run materials are not part of the limited public web-source export.

## Exact-artifact review supplement

See [final artifact notices and prepared physical packet](FINAL-ARTIFACT-LICENSE-REVIEW-2026-10-18.md). The packet generator reads committed review data and starts every physical case as NOT_RUN; it cannot replace signed-device acceptance or authorize submission.
