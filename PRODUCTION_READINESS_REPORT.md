# HALO production readiness report

**Snapshot:** 29 November 2026 (after budget and staging IAM verification)
**Decision:** **NOT PRODUCTION READY.** Staging is not accepted for hosted payments or operations. The four skincare products remain on commercial launch hold pending verified compliance evidence. No production deployment, live payment, real customer balance, or customer order was performed as part of this readiness work.

## Release identity and hosted status

- Repository: `Lionoflondon/halo-skin-uk`, branch `codex/halo-stage4`.
- Latest staging-branch source commit: `e836c2a` — staging Hosting refresh evidence, pushed to `codex/halo-stage4`. The local report commit `9ab3307` is ahead of the remote branch and remains unpushed because GitHub CLI network access is unavailable; user directed Codex Browser only. GitHub PR #2 was merged to `main` as `ecbd12f` after the user confirmed no additional reviewer was needed. GitHub reported two successful checks at merge. This was a source merge only; no production deployment was triggered.
- Staging URL: [https://halo-skin-uk-stg.web.app](https://halo-skin-uk-stg.web.app). The hosted storefront was observed with product purchase controls disabled; `/admin` displayed the sign-in screen. These page checks do not establish that backend APIs work.
- Latest Codex Browser check: the Stripe dashboard is the Rothcross ltd sandbox in Test mode; “Verify your business owners and directors” is overdue and marked as impacting payments and payouts. No Stripe setting was changed.
- `npm test` passes **36 storefront and 72 Functions tests** (108 total); `node --check functions/index.js` and `git diff --check` pass. GitHub PR #2 shows two successful checks on the head. These are source/CI checks, not hosted acceptance.

## Readiness matrix

| Area | Current evidence | Status / launch requirement |
|---|---|---|
| Isolated Firebase staging | `halo-skin-uk-stg` is separate from production. Firebase Payment billing is linked. Firestore is in London (`europe-west2`) and the project is on Blaze. Codex Browser confirms a project-scoped £10 monthly budget with alerts at 50%, 80% and 100% (£5/£8/£10); current project spend displayed £0.00/£10.00. | **Partially configured.** These are alerts, not a hard spending cap; budget UI reports spend cap “Not applicable.” Billing account aggregate £5.64 this month is shared and not attributable to HALO. No resource quotas or spend cap were verified. Preserve `halo-skin-uk` production. |
| Hosted backend | Hosting is live at the staging URL. A recent `firebase functions:list` read failed; the last successful inventory was empty, and Hosting reported 16 API rewrites without deployed endpoints. | **Not accepted / current Functions state unverified.** Deploy only after staging gates and credentials are ready, then verify routes and hosted behavior. |
| Stripe | Rothcross shared Stripe sandbox was visibly in Test mode. Owner/director verification is overdue and affects payment/payout capability. HALO-specific test API and webhook secrets are absent from the staging release environment. | **Blocked.** Rothcross owner must complete the verification and securely provision HALO-only test secrets. No hosted test receipt exists; no payment was attempted. |
| Payment, refunds and accounting | Source contains test-only checkout, signed webhook handling, cancellation/refund paths, HALO-attributed ledger records and reconciliation checks. Stripe/account identity, amount, currency and HALO metadata are validated in tests. | **Source-tested only.** No hosted checkout, decline, abandonment, duplicate webhook, partial/full refund, settlement or financial reconciliation has been accepted. |
| App Check and API protection | The staging web API key is restricted to the two staging Hosting referrers and 24 Firebase-related APIs. Key-filtered request metrics show successful Firestore/Firebase Extensions requests but do not identify callers. | **Incomplete.** App Check has no registered staging app in the last verified console state. Provider setup and cost controls must be completed before hosted customer transactions. Online dependency audit is blocked by DNS; offline cache reported zero advisories but is not current clearance. |
| ROTH | Source adapters and tests preserve HALO merchant attribution and validate wallet identity, allocation, redemption, refunds and settlement receipts. | **Not connected in hosted staging.** Independent HALO ROTH merchant registration and credentials are absent; no hosted ROTH acceptance or balance movement occurred. |
| CIRCUM delivery | A fulfilment prototype and source tests exist. The reviewed CIRCUM interface exposes a customer-authenticated Sender booking quote, not HALO's merchant dispatch/status contract. | **Not integrated.** Same-day delivery is disabled at secure checkout. HALO-specific quote/eligibility, post-payment dispatch, tracking, failure/retry and financial separation require an agreed CIRCUM integration and hosted acceptance. |
| Customer account and orders | Source includes Firebase account flows, account-linked checkout paths and HALO-only order history. | **Hosted behavior unverified.** No end-to-end account, order-history, recovery or notification acceptance has been performed. |
| Admin, stock and MFA | Admin catalogue, stock count, order/refund controls and server-side MFA freshness checks exist in source. Commit `fbddd4d` adds labeled TOTP enrollment and challenge forms. Firestore and admin APIs enforce verified identity and MFA on protected writes/actions. | **Source-tested only.** No hosted TOTP enrollment/sign-in, inventory count, refund or admin action was accepted. The Firebase MFA provider and App Check gates must be verified in staging. |
| Monitoring and incident response | Functions emit safe structured error codes for server failures. | **Incomplete.** No hosted alert policy, notification route, incident runbook, or operational response exercise is verified. |
| Backup and recovery | Manual staging-only workflow and idempotent seven-day backup setup script exist and are tested locally. | **Not active / not recovered.** No schedule or restore drill is verified. The workflow needs to be available through the protected release path before running against staging. |
| Release and rollback | `main` is protected by PR and passing `test`; staging workflow is manual, scoped to `codex/halo-stage4`, and serialized. Reviewer gate was removed at the user's request. After the user approved the minimum `roles/firebasehosting.admin` grant on `halo-skin-uk-stg`, workflow run [46274025091](https://github.com/Lionoflondon/halo-skin-uk/actions/runs/46274025091) succeeded for `hosting-only` on `e836c2a`; the hosted storefront was refreshed and rechecked. The £10 monthly budget and alert thresholds were separately verified in Codex Browser. | **Partially complete.** Staging Hosting deployment is verified. Backend deployment, production release and tested rollback are absent. No expanded backend deployment roles have been granted. Do not deploy or modify production without explicit approval. |
| Skincare compliance | [COMPLIANCE_REGISTER.md](COMPLIANCE_REGISTER.md) lists the four current catalogue entries and required evidence. | **Launch hold.** Responsible Person details, safety assessments, PIFs, ingredient declarations, final labels, claims support, product notifications and manufacturing evidence have not been supplied or verified. The register is not legal certification. |

## Product compliance register status

The current catalogue contains `demo-1` Lip Peptide Treatment, `demo-2` Peptide Lip Tint — Pink veil, `demo-3` Peptide Lip Tint — Cocoa rose and `demo-4` The Halo Lip Trio. These are storefront identifiers, not confirmed manufacturer SKUs. All four remain **HOLD**. No product has been marked compliant. The trio additionally needs evidence mapped to each component formula and marketed kit.

## Required work before production consideration

1. Complete Rothcross Stripe owner/director verification, then provision HALO-only test and webhook secrets without exposing credentials in GitHub logs.
2. Confirm billing/budget safeguards and complete approved App Check configuration without exceeding the £10 monthly staging allocation.
3. Register HALO independently with ROTH and obtain the authorized merchant credentials and current integration contract.
4. Agree with CIRCUM on HALO merchant quote, eligibility, dispatch, tracking and failure-handling interfaces.
5. Complete hosted synthetic payment/refund/webhook idempotency and ledger reconciliation after the required staging secrets and merchant registrations are provisioned.
6. Verify customer account/order history and admin TOTP in hosted staging; complete notifications, monitoring, backup restore and rollback exercises.
7. Receive and verify product-specific compliance evidence for each formula, pack and claim. Keep all products unavailable for commercial purchase until this evidence and the business release decision are complete.
8. Perform final acceptance. Production changes and live payments remain separately gated by explicit approval.

## Related evidence

- [STAGE_4_READINESS.md](STAGE_4_READINESS.md) — dated technical evidence and prior verification history.
- [SECURITY_ALERT_2_REMEDIATION.md](SECURITY_ALERT_2_REMEDIATION.md) — GitHub alert #2 and Firebase web-key findings.
- [COMPLIANCE_REGISTER.md](COMPLIANCE_REGISTER.md) — product-specific evidence status and verification log.
