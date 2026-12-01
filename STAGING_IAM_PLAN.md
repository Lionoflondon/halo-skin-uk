# HALO staging Functions and backup IAM plan

**Scope:** isolated Firebase project `halo-skin-uk-stg` only. Production project `halo-skin-uk` and other Rothcross businesses remain outside scope. The owner approved the exact Functions IAM plan on 29 November 2026; only the listed staging grants were applied.

## Identities

| Identity | Purpose | Planned access |
|---|---|---|
| `halo-github-deploy@halo-skin-uk-stg.iam.gserviceaccount.com` | Existing GitHub OIDC deploy identity | Has Firebase Hosting Admin and Cloud Functions Developer on staging. `roles/iam.serviceAccountUser` is bound only on the dedicated runtime service account. The staging custom role `projects/halo-skin-uk-stg/roles/haloFunctionsInvokerPolicySetter` contains only `cloudfunctions.functions.setIamPolicy` and is granted to this deploy identity in staging. |
| `halo-functions-runtime@halo-skin-uk-stg.iam.gserviceaccount.com` | Dedicated HALO Functions runtime identity | Created with Cloud Datastore User and Logs Writer on staging, and Secret Manager Secret Accessor on only `STRIPE_SECRET_KEY` and `STRIPE_WEBHOOK_SECRET`. No user-managed keys. Add access to `HALO_ROTH_MERCHANT_SECRET` only after HALO ROTH registration and approval. Do not grant Editor or a Firebase-wide administrator role. |
| Google-managed Cloud Functions / Cloud Build service agents | Platform deployment and build operations | Leave Google-managed service-agent bindings intact. Do not give service-agent roles to the GitHub deploy identity or HALO runtime account. If a deploy attempt identifies a missing build permission, scope it to the Google-managed or dedicated build principal and the staging artifact repository; do not broaden default Compute/App Engine Editor identities. |

## Deployment sequence after approval

1. Create the named runtime account in `halo-skin-uk-stg` and bind only the runtime permissions above.
2. (Completed) Add the Cloud Functions deployment role to the existing GitHub deploy account in staging, bind `iam.serviceAccounts.actAs` on the runtime account only, and grant the single `cloudfunctions.functions.setIamPolicy` permission through a staging-only custom role so the Firebase frontend can reach the intended public HTTP endpoints.
3. Set the GitHub `halo-staging` environment variable `HALO_FUNCTIONS_RUNTIME_SERVICE_ACCOUNT` to the runtime account. The workflow validates the account is in `halo-skin-uk-stg`; source config applies it to every Function.
4. Run the manual full-staging workflow only after App Check is registered and its cost bound is accepted. Confirm the workflow targets `halo-skin-uk-stg`, then verify each deployed Function's runtime identity and invocation policy before any hosted synthetic checkout.
5. If deployment needs any permission outside this plan, stop and inspect the specific denied permission before granting access. Never use the project default Compute or App Engine account while they hold legacy Editor.

## Separate backup-workflow access proposal

The manual `backup-staging.yml` workflow uses the same GitHub deploy service account, but backup maintenance is independent of Functions deployment. Three workflow dispatches were attempted on 29 November: `main` was rejected by the protected `halo-staging` environment; the next two dispatches on allowed `codex/halo-stage4` reached validation and failed because the account cannot inspect the Firestore database. All stopped before schedule mutation.

Google's current [Firestore IAM permissions reference](https://docs.cloud.google.com/firestore/native/docs/security/iam) defines the exact needed permissions:

| Permission | Workflow operation | Data access |
|---|---|---|
| `datastore.databases.getMetadata` | Confirm the existing database location | Database metadata only |
| `datastore.backupSchedules.list` | Inspect and verify the daily schedule | Schedule metadata only |
| `datastore.backupSchedules.create` | Create the fixed daily seven-day schedule if absent | Creates a schedule; does not read documents or update/delete existing schedules |

Proposed boundary: create a staging custom role containing only those three permissions and bind it to `halo-github-deploy@halo-skin-uk-stg.iam.gserviceaccount.com` in `halo-skin-uk-stg`. Do not use `roles/datastore.backupSchedulesAdmin`, which also grants schedule update/delete and database list; do not grant document access, backup deletion/restore, or any permission in production. The workflow itself is manual, protected by the `halo-staging` environment, and pins project, default database, and London region. This is a reviewable proposal only; no IAM change has been made or is authorized by this plan. The existing schedule is configured and remains active.

## Evidence and limits

- Codex Browser verification on 1 December 2026 in Google Cloud project `halo-skin-uk-stg`: the named runtime account exists with Cloud Datastore User and Logs Writer; the two HALO Stripe secrets have direct runtime Secret Accessor grants; the GitHub deploy identity has Cloud Functions Developer, Firebase Hosting Admin, and Service Account User only on this runtime identity. The custom invoker-policy role is enabled, granted to the deploy identity in staging, and contains exactly `cloudfunctions.functions.setIamPolicy`. The runtime account has no user-managed keys. This confirms IAM setup only; no Functions deployment was performed.
- GitHub repository environment `halo-staging` now has `HALO_FUNCTIONS_RUNTIME_SERVICE_ACCOUNT=halo-functions-runtime@halo-skin-uk-stg.iam.gserviceaccount.com`.
- Full-staging deployment was not dispatched. Its workflow additionally requires `HALO_FIREBASE_APPCHECK_SITE_KEY`, and App Check registration/cost bound remain unresolved. Existing £10 budget notifications are alerts, not a hard spending cap.

## Stripe-secret metadata preflight — approval pending

The protected `functions-smoke` workflow on `codex/halo-stage4` stopped before deployment on 1 December 2026. GitHub run [46644713427](https://github.com/Lionoflondon/halo-skin-uk/actions/runs/46644713427) authenticated as `halo-github-deploy@halo-skin-uk-stg.iam.gserviceaccount.com` but was denied `secretmanager.secrets.get` while checking `STRIPE_SECRET_KEY` replication metadata. No function was deployed. The runtime identity's secret-access grants do not give the deploy identity metadata visibility.

Proposed additional staging-only access, not applied:

- Create custom role `projects/halo-skin-uk-stg/roles/haloStripeSecretMetadataReader` with only `secretmanager.secrets.get` and `secretmanager.versions.list`.
- Bind that role to `halo-github-deploy@halo-skin-uk-stg.iam.gserviceaccount.com` on only the `STRIPE_SECRET_KEY` and `STRIPE_WEBHOOK_SECRET` Secret Manager resources.
- Do not grant `secretmanager.versions.access`, Secret Accessor, project-wide Secret Manager Viewer, or access to other brands' or HALO ROTH secrets.

This lets the workflow verify London replication and that at least one secret version is enabled without reading payloads. The owner must approve this additional IAM scope before it can be applied. The workflow now reports the exact missing metadata permission and remains fail-closed.

- Firebase documents that default Functions service accounts carry broad permissions and that a custom runtime service account can be configured with `serviceAccount`: [Manage functions](https://firebase.google.com/docs/functions/manage-functions#set-service-account).
- Google documents the Cloud Functions IAM roles and permissions: [Cloud Functions IAM roles](https://docs.cloud.google.com/functions/docs/reference/iam/roles).
- Google documents that configuring unauthenticated invocation requires `cloudfunctions.functions.setIamPolicy`, which is included in Cloud Functions Admin: [Authorize access with IAM](https://docs.cloud.google.com/functions/docs/securing/managing-access-iam#at_deployment).
- This is a proposed minimum plan, not a complete verified role simulation. Firebase CLI deployment and the current staging service-agent/build configuration must be checked for additional required permissions after approval. Do not infer approval from this document.
