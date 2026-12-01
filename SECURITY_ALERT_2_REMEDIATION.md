# GitHub secret-scanning alert #2 remediation

**Verified:** 25 November 2026 (UTC)  
**Repository:** `Lionoflondon/halo-skin-uk`  
**Alert:** [#2 — Google API Key](https://github.com/Lionoflondon/halo-skin-uk/security/secret-scanning/2)  
**Outcome:** Resolved as `false_positive` after applying and verifying staging-only controls.

## Finding and intended use

GitHub located the value in `firebase-config.js:5`, commit `16a1884eb0d13f0868781e575e47e8bcc6d40c2c`. It is the Firebase-generated browser API key for the HALO Staging Web app in project `halo-skin-uk-stg` (project number `309796789447`, app ID `1:309796789447:web:bee7286a7ebd87c50572e2`). The key identifies the Firebase project for the web SDK; it is not a server credential. The repository separately selects the production project's browser key on production hosts. The staging workflow injects the staging Firebase configuration at deploy time.

Firebase documents these web API keys as public configuration values when they are restricted to Firebase APIs; authorization for Firestore data comes from Security Rules and App Check, not the API key. See [Firebase API-key guidance](https://firebase.google.com/docs/projects/api-keys).

## Staging key restrictions

Before remediation, the staging key had no application/referrer restriction and an API allowlist of 27 targets, including unrelated `sqladmin.googleapis.com`.

The staging key now has these HTTP referrers:

- `https://halo-skin-uk-stg.web.app/*`
- `https://halo-skin-uk-stg.firebaseapp.com/*`

Its API allowlist contains 26 Firebase-related targets; `sqladmin.googleapis.com` was removed. No key string is recorded here. Firebase Authentication's authorized-domain list was independently read and contains exactly `halo-skin-uk-stg.web.app` and `halo-skin-uk-stg.firebaseapp.com`. The hosted staging storefront loaded after the restriction change.

## Use and billing review

Cloud Monitoring request-count metrics from key creation (`2026-11-20T12:36:53Z`) through `2026-11-25T14:30:00Z` showed one request: `identitytoolkit.googleapis.com`, method `ProjectConfigService.GetProjectConfig`, HTTP 400, at `2026-11-24T21:43:39Z`. No other calls were present, and no calls appeared after the restriction change by the review cutoff. The metric does not identify a caller or referrer, so the failed request cannot be attributed; it does not show a successful request or burst.

The authenticated Firebase Payment billing report, filtered to project `halo-skin-uk-stg`, showed **£0.00 for the last 30 days** at `2026-11-25T14:30Z`. The project's £10 monthly budget is scoped to project `309796789447` and has alert thresholds at 50%, 80%, and 100% (£5/£8/£10). These alerts are notifications, not a hard spending cap.

## Firebase data protections and production boundary

The staging Firestore release previously allowed the administrator client to edit product stock fields directly. On `2026-11-25T14:27:56Z`, only `firestore.rules` was deployed to `halo-skin-uk-stg`. The deployed ruleset `e10b5fe8-9db6-4119-b88c-c9b4abe68a82` now hash-matches this branch's `firestore.rules`, which blocks client-side stock counter edits and limits all other collections to no client access.

Production was not changed. Its deployed Firestore rules still match `origin/main` at the time of verification. The production Firebase project and API key were not touched.

HALO staging App Check is **not configured**: the Firebase console shows the web app as “Not registered”, and `firebaseappcheck.googleapis.com` is disabled in the project. No App Check API or other paid service was enabled; no reCAPTCHA site key/secret was available. This remains a separate staging readiness gap and must be completed before enforcing App Check or accepting hosted customer transactions.

## Rotation and alert resolution

The key was not rotated. The review found it to be the expected public Firebase browser key, not a private credential; its Firebase API allowlist and staging-only referrers have now been verified. No unexpected successful usage or staging cost was found. GitHub alert #2 was therefore resolved as `false_positive`, with an alert comment recording the restrictions, usage, spend, staging-rules update, production boundary, and outstanding App Check gap.

GitHub alert #1 remains open and is outside this staging remediation. It is associated with HALO's separate production Firebase browser key; production restrictions have not been changed.

## Live Codex Browser verification — 29 November 2026

- GitHub alert #2 still shows **Dismissed** as a false positive. GitHub identifies the finding as a `google_api_key` in the HALO staging Firebase browser configuration; the displayed credential validity remains **Unknown**. No alert state was changed.
- Google Cloud credentials for `halo-skin-uk-stg` identify the credential as Firebase's auto-created Browser key. The current key settings show **Websites** application restriction to exactly the two HALO staging Hosting origins (`halo-skin-uk-stg.web.app` and `halo-skin-uk-stg.firebaseapp.com`) and API restrictions to **24 Firebase/Firebase-associated APIs**. No key value was copied into the report. Current Cloud Monitoring query filtered to this key's credential ID covers 15–29 November and shows only 2xx Firestore and Firebase Extensions series, with a chart maximum of 0.005 requests/second. These metrics do not provide caller or referrer identity; they cannot prove that every request came from a legitimate browser.
- The live Firebase App Check page continues to show **HALO Staging Web: Not registered**. This is a separate control gap; no App Check provider was configured.
- The Firebase Payment billing view shows **£5.65 total account cost** for the current month. The project-specific `HALO staging £10 monthly` budget shows **£0.00/£10.00**, with 50%, 80% and 100% alert thresholds and spend cap **Not applicable**. Other visible project budgets include CIRCUM at £5.44/£15 and ROTH staging at £0.22/£20, which are separate project entries. No unexpected HALO project charge is evidenced; budget alerts do not stop spend.
- Conclusion remains `false_positive`; rotation is not indicated for this public, referrer/API-restricted Firebase web configuration. This does not imply App Check protection or caller attribution. No credential, rules, budget, App Check, production, Stripe, ROTH or CIRCUM setting was changed.

## Current-state follow-up — 26 November 2026

- GitHub API read confirms alert #2 is still `resolved` as `false_positive`, resolved by `Lionoflondon` on 25 November. The alert location is `firebase-config.js:5`; the alert's historical blob contains the staging Firebase browser key, and the current branch still contains the same public Firebase web configuration. No key value is copied into this report.
- The alert's resolution comment states that API/referrer restrictions and Firebase Auth domains were verified, one unsuccessful HTTP 400 request was observed, staging spend was £0.00 over 30 days, and App Check remained unregistered. These are the recorded prior review results, not new live-console evidence from this follow-up.
- Current local source confirms the key is used as Firebase browser SDK configuration, and `firestore.rules` requires the allowlisted verified MFA admin claim and denies all other collection access. Local rules are not proof of the currently deployed ruleset.
- Firebase CLI read-only checks on 26 November show the HALO staging Web App is ACTIVE and `functions:list` is empty. The hosted purchase flow therefore remains unavailable. This does not validate API-key restrictions, Cloud Monitoring metrics, billing, or deployed rules.
- Fresh Google Cloud verification could not be performed: the Codex browser surface reports no browser available, and `gcloud` cannot read/write its local credentials database under the current filesystem permissions. The prior report's restriction, metric, spend, and deployed-rules claims remain unrefreshed. App Check was explicitly recorded as unregistered in the prior review and remains an open staging security gate.
- No key rotation, alert mutation, Firebase rules change, App Check enablement, paid-service activation, or production change was made in this follow-up. Do not treat this follow-up as independent confirmation of the prior false-positive resolution.

## Authenticated Google Cloud Console refresh — 27 November 2026

- Codex Browser verified the staging web API key is still restricted to the two HALO staging Hosting referrers and Firebase Authentication authorizes only those two staging domains. Its current API allowlist shows 24 Firebase/related APIs. The prior 25 November review recorded 26 after removing the unrelated Cloud SQL Admin API; the difference requires reconciliation before asserting the exact current allowlist. The browser key value was not copied.
- The Cloud APIs chart showed low project-level request traffic and no visible errors in the last 24 hours. It does not attribute requests to this key or identify callers. The current project billing report showed £0.00 for 1–27 November. No API request charge appeared, but key-specific legitimate use cannot be proven from these aggregate views.
- The Firebase Console visually showed active staging Firestore rules equivalent to the repository rules, and the London-region staging database remains empty and delete-protected. App Check remains unregistered; no site key was available. No setting or resource was changed.
- Historical GitHub evidence records alert #2 as resolved `false_positive` on 25 November, but GitHub was signed out in Codex Browser during this refresh, so its current state/comments could not be inspected. No alert mutation was made. The technical evidence still supports that the finding is a public Firebase browser configuration key and that staging HTTP referrers are restricted; the usage review is project aggregate rather than key-specific.
- The key was not rotated: the finding is a Firebase browser configuration key, and the current host restriction matches the isolated staging app. Treat key-specific use attribution and current GitHub alert state as unverified until authenticated GitHub access is restored. Production key/configuration remains untouched.

## Live GitHub alert and Cloud Console confirmation — 27 November 2026

- The signed-in Codex Browser live alert page shows alert #2 as **Dismissed**. Its timeline records `Lionoflondon` closing it as `false positive` on 25 November 2026 at 14:31 GMT. The comment records the public HALO staging Firebase key rationale, staging-only referrers, matching Auth domains, rules update, production boundary, one failed HTTP 400 request, £0.00 spend over 30 days, and unregistered App Check. GitHub identifies the secret type as `google_api_key` and validity as `Unknown`.
- The alert location is `firebase-config.js:5` in commit `16a1884eb0d13f0868781e575e47e8bcc6d40c2c`. Current Cloud Console identifies the credential as Firebase's auto-created Browser key and shows the exact two HALO staging referrers. Its 24 allowed APIs are Firebase/Firebase-associated web APIs. This refresh confirms the allowlist count; the earlier report's count of 26 was stale. The key value is not repeated.
- The 24-hour APIs dashboard shows low aggregate project traffic (Firebase Extensions 8, Firestore 5, Resource Manager 4, Functions 3, Secret Manager 1), zero visible error rate and zero maximum error-chart values. Those are project-wide observations, not key-specific caller records. The authenticated staging billing report remains £0.00 for 1–27 November. No unexpected successful key usage or related billable activity is evidenced by these views; caller attribution is not available.
- The staging key remains HTTP-referrer restricted to the two staging Hosting domains, Firebase Auth remains restricted to those same domains, deployed staging Firestore rules were visually verified, and App Check remains unregistered. The key is a public Firebase web SDK configuration value, not a server secret. No rotation, alert mutation, paid-service enablement, production change, or deployment was performed. The existing false-positive disposition is confirmed; App Check and key-specific usage attribution remain separately open technical gaps.

## Key-filtered usage and billing follow-up — 27 November 2026

- In the authenticated Codex Browser, Cloud Monitoring Metrics Explorer exposed `serviceruntime.googleapis.com/api/request_count` with resource label `credential_id`. The only API key in the HALO staging credential inventory is the Firebase-created Browser key. Filtering the metric by `credential_id=apikey:0` for 13–27 November showed successful `2xx` requests to `firestore.googleapis.com` and `firebaseextensions.googleapis.com`; the returned breakdown contained no 4xx/5xx series. This is a key-filtered metric, not caller identity or referrer evidence, so it cannot prove which party made each request or that every request originated from an authorized HALO page.
- The Firebase Payment billing account report filtered to project `halo-skin-uk-stg` showed £0.00 from 1–27 November 2026. This is current project cost evidence; it does not show the entire billing account’s unrelated projects.
- The live GitHub alert remains dismissed as `false positive`; no alert state was changed. The key remains restricted to the two staging Hosting referrers and 24 Firebase-related APIs. Rotation remains unnecessary for this public browser configuration and would risk breaking the staging app without reducing exposure. No key, rules, App Check, billing, paid-service, production or payment setting was changed.
- App Check remains unregistered, independently of the alert disposition. Keep it as a staging security/readiness gap; do not describe it as remediated or accept hosted customer transactions until configured and verified.

## Fresh key restriction check — 29 November 2026

- In the authenticated Codex Browser, Google Cloud identifies the sole staging key as Firebase's auto-created Browser key. It is restricted to `https://halo-skin-uk-stg.firebaseapp.com/*` and `https://halo-skin-uk-stg.web.app/*`, with 24 Firebase/Firebase-associated APIs allowed. These are the two isolated staging hosts; no production host is present. The key remains a public browser configuration value and was not rotated.
- Key-filtered request metrics for 14–28 November showed only 2xx Firestore and Firebase Extensions series, peaking at 0.005 requests/second. This does not identify callers or prove referrer origin. The billing account page confirms the project is linked to Firebase Payment; the account budget page failed to finish loading, so no current spend or budget-threshold claim is made here.
- App Check remains a separate gap from the GitHub secret-scanning alert. The latest verified state in this session's prior console review was no staging app registered. No key, GitHub alert, App Check, billing, production or payment setting was changed. The existing alert #2 false-positive disposition was not altered.

## Follow-up verification — 29 November 2026 (Codex Browser)

- GitHub still shows alert #2 dismissed as a false positive. The finding is the Firebase-generated browser key in `firebase-config.js` for `halo-skin-uk-stg`; GitHub reports validity as `Unknown`. The user-visible alert comment records a public Firebase web key and earlier staging controls. No alert action was submitted in this follow-up.
- Google Cloud Credentials lists one Firebase-created Browser key, created 20 November, with HTTP referrer restrictions and 24 API restrictions. The Cloud Console details link did not navigate from the list during this check, so the exact current referrer and API allowlists were not re-read. The immediately preceding authenticated review in this file records the two exact staging origins. No production hostname was visible in the current list view. The browser key value was not copied or included in this note.
- Monitoring query `credential_id=apikey:0` over 15–29 November showed Firestore and Firebase Extensions 2xx series and a maximum of 0.005 requests/second, with no table rows available. This is key-filtered request-volume evidence, but it does not identify caller, source/referrer, or intent. The earlier finding of one failed 400 request is from the GitHub resolution note; this follow-up cannot independently validate the full historical request log or billing view.
- GitHub's existing false-positive classification remains technically consistent with a public Firebase web SDK key, but full current allowlist verification and caller attribution are outstanding. No key rotation, alert state change, App Check change, billing change, paid-service enablement, rules change, or production change was made. App Check remains unregistered per the current staging record.

## Current key and alert verification — 29 November 2026

- Reopened the live key-details page in Codex Browser for the staging project. It confirms Firebase's auto-created **Browser key**, application restriction **Websites**, and exactly these allowed referrers: `https://halo-skin-uk-stg.firebaseapp.com/*` and `https://halo-skin-uk-stg.web.app/*`. The API allowlist is **24 Firebase/Firebase-associated APIs**. No production hostname is present in the allowed referrers. No credential value was copied or changed.
- The matched source configuration uses this key only as the public Firebase web SDK configuration for `halo-skin-uk-stg`; the app initializes Firebase Auth and Firestore from that project config. The API key is not used for Stripe or server-side authentication. GitHub still reports secret validity as **Unknown**, which does not establish that it is a usable private credential.
- The latest recorded key-filtered Monitoring review shows low 2xx Firestore/Firebase Extensions traffic (maximum 0.005 requests/second) and no caller/referrer attribution. The authenticated project billing review recorded £0.00 project spend for November through 29 November; the monthly £10 budget has 50/80/100% alerts but no hard spend cap. This is no evidence of unexpected billable use, but request attribution remains unavailable.
- GitHub alert #2 remains **Dismissed as false positive**. That disposition is supported by the current restricted Firebase browser-key configuration and its documented intended public use. No rotation or alert-state change is warranted by the verified evidence. The alert's existing dismissal note records the same staging-only domains and no production change.
- App Check remains unregistered, a separate staging protection gap. Firestore rules, App Check, and hosted transaction security must still be validated before enabling customer transactions. No key, alert, paid service, production resource, or other brand's configuration was changed in this verification.
