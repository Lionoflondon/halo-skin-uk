# Halo Skin UK
Checkout requires a physically recorded stock count and reserves units transactionally. A paid webhook commits the reservation; a verified expired Checkout Session releases it. Every count, reservation, sale and release is separately attributed to HALO in `haloInventoryMovements`. A refund does not automatically add units back to stock: inspect returned goods and record a new physical count.


All Functions are pinned to `europe-west2`, use 256 MiB, start from zero, allow at most 20 concurrent requests per instance, and cap at one instance per endpoint. These limits also apply to future endpoints unless explicitly changed and reviewed. The current staging project has no deployed Functions, so the limits are source configuration until the protected Functions smoke or full-staging workflow runs.


Until the production Circum service-area endpoint is configured, the local preview resolves the entered postcode through `postcodes.io`, checks its returned region, and validates the entered city against the returned locality. No postcode list is hardcoded.


`server/halo-fulfilment.mjs` contains an adapter-based fulfilment prototype with unit tests. It is not imported by the deployed Firebase Functions and is not an active delivery integration. Secure checkout currently rejects every non-standard delivery method; no HALO order is quoted or dispatched through CIRCUM. Enable same-day delivery only after a HALO-specific CIRCUM merchant contract provides server-side eligibility, idempotent dispatch, status callbacks and failure recovery, then verify that flow in isolated staging.


Run validation with `npm test`.


## Add supplied images


The supplied campaign imagery is stored in `assets/`. Replace the image paths in `index.html` or the product records in `app.js` to update photography without changing the layout.


## Production blockers


See [PRODUCTION_READINESS_REPORT.md](PRODUCTION_READINESS_REPORT.md) for the current evidence-based launch status and remaining requirements.


The compliance register records which product evidence has been supplied; it does not set a commercial hold or decide product readiness. The business owner makes that decision. No product is represented as legally compliant by this repository.


- Stripe test checkout, ROTH full-allocation checkout and tender-specific refund paths exist in source, but remain unhosted and unaccepted: the restricted Stripe test key and webhook secret are provisioned in staging, while Functions are not deployed, App Check is unregistered, and independent HALO ROTH merchant credentials are absent. The shared Rothcross sandbox currently flags paused capabilities and overdue owner/director verification. No live mode is supported.
- Test-only refund initiation and webhook recording are implemented locally, but not hosted-tested. The admin reconciliation flow now records fixed safe issue codes and attempt counts for pending/deferred Stripe balance matches and displays them for HALO admins; provider resolution remains manual and hosted acceptance is incomplete. Automated settlement matching and alerting for unresolved financial exceptions are not implemented.
- `server/halo-fulfilment.mjs` is an unconnected adapter prototype; no standard dispatch adapter, CIRCUM server-side eligibility integration or payment-to-dispatch recovery worker is wired into the checkout functions. CIRCUM remains HALO's required same-day delivery partner.
- The production Circum service-area endpoint is blank; the postcode lookup fallback is preview-only. Circum credentials, delivery status webhook verification and operational retry/reconciliation are not configured here.
- Admin order and refund endpoints require recent Firebase MFA claims and the verified allowlisted email; HALO TOTP enrollment/claim behavior is unverified. Independent role management and credential rotation are not implemented.
- Firestore rules protect the product catalogue and prevent direct client stock changes. The audited stock-count and checkout reservation paths are source-tested, but not hosted-tested. No backup schedule, restore evidence, monitoring/alerting, incident runbook or recovery objective is defined in this repository.
- GitHub Actions has manually dispatched staging workflows for Hosting-only, Functions smoke (checkout explicitly disabled), and full-staging deployment, Firestore backup setup and a version-specific Hosting recovery preview. Functions smoke deploys only to `halo-skin-uk-stg`, then probes method/auth gates without creating orders or payments; it does not enable App Check, deploy Hosting/rules/Auth, or turn on checkout. The recovery workflow copies a selected HALO staging version to a temporary review channel; it does not roll back the live channel. The staging and backup workflows have not completed hosted acceptance. There is no production release workflow, completed live rollback drill or current custom-domain verification evidence in this repository.
- Legal pages, delivery/returns policy, functioning newsletter processing, and analytics/cookie consent are not complete.


The business owner decides which operational gaps block launch. Checkout configuration in this repository is test-mode only: it uses the isolated HALO staging backend, and live Stripe billing is not enabled or supported by the production storefront workflow.
