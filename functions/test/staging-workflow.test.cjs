'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const workflow = fs.readFileSync(path.join(__dirname, '../../.github/workflows/deploy-staging.yml'), 'utf8');
const backupWorkflow = fs.readFileSync(path.join(__dirname, '../../.github/workflows/backup-staging.yml'), 'utf8');
const readme = fs.readFileSync(path.join(__dirname, '../../README.md'), 'utf8');
const firebaseConfig = JSON.parse(fs.readFileSync(path.join(__dirname, '../../firebase.json'), 'utf8'));
const firestoreIndexes = JSON.parse(fs.readFileSync(path.join(__dirname, '../../firestore.indexes.json'), 'utf8'));

test('readiness documentation distinguishes manual staging workflows from production release gates', () => {
  assert.match(readme, /manually dispatched staging workflows[\s\S]*There is no production release workflow/);
  assert.match(workflow, /^on:\n  workflow_dispatch:/m);
  assert.match(backupWorkflow, /^on:\n  workflow_dispatch:/m);
});

test('HALO deployment stays manual, serialized and behind the staging environment gate', () => {
  assert.match(workflow, /^on:\n  workflow_dispatch:\n    inputs:\n      scope:/m);
  assert.match(workflow, /options:\n          - hosting-only\n          - functions-smoke\n          - full-staging\n        default: hosting-only/);
  assert.match(workflow, /group: halo-staging-deploy\n  cancel-in-progress: false/);
  assert.match(workflow, /environment: halo-staging/);
  assert.match(workflow, /HALO_FUNCTIONS_RUNTIME_SERVICE_ACCOUNT/);
  assert.match(workflow, /dedicated HALO Functions runtime service account[\s\S]*project default Editor identity/);
  assert.match(fs.readFileSync(path.join(__dirname, '../index.js'), 'utf8'), /serviceAccount: functionsRuntimeServiceAccount/);
  assert.match(workflow, /test "\$PROJECT_ID" != "halo-skin-uk"[\s\S]*test "\$PROJECT_ID" = "halo-skin-uk-stg"/);
  assert.doesNotMatch(workflow, /ROTHCROSS_STRIPE_ACCOUNT_ID|STRIPE_ACCOUNT_ID/);
  assert.match(workflow, /DEPLOY_SCOPE" == "hosting-only"[\s\S]*firebase-tools@[^\s]+ deploy --only hosting --project "\$PROJECT_ID"/);
  assert.match(workflow, /DEPLOY_SCOPE" == "functions-smoke"[\s\S]*firebase-tools@[^\s]+ deploy --only functions --project "\$PROJECT_ID"/);
  assert.match(workflow, /DEPLOY_SCOPE" == "full-staging"[\s\S]*firebase-tools@[^\s]+ deploy --only hosting,functions,firestore:rules,firestore:indexes,auth --project "\$PROJECT_ID"/);
  assert.match(workflow, /HALO_TEST_CHECKOUT_ENABLED=\$\{fullStaging \? 'true' : 'false'\}/);
  assert.match(workflow, /if \(fullStaging\) required\.push\('APPCHECK_SITE_KEY'\)/);
  assert.match(workflow, /if: \$\{\{ inputs\.scope == 'functions-smoke' \|\| inputs\.scope == 'full-staging' \}\}/);
  assert.match(workflow, /functions-smoke[\s\S]*HALO_TEST_CHECKOUT_ENABLED/);
  assert.match(workflow, /firebase-tools@15\.6\.0 deploy --only hosting,functions,firestore:rules,firestore:indexes,auth/);
  assert.doesNotMatch(workflow, /firebase-tools@13\./);
});

test('all Firebase deployment workflows pin a CLI with auth provider deployment support', () => {
  const productionTestWorkflow = fs.readFileSync(path.join(__dirname, '../../.github/workflows/deploy-production-test-mode.yml'), 'utf8');
  assert.match(workflow, /firebase-tools@15\.6\.0/);
  assert.match(productionTestWorkflow, /firebase-tools@15\.6\.0/);
});

test('pending financial reconciliation is routed to its protected staging Function', () => {
  const rewrite = firebaseConfig.hosting.rewrites.find(item => item.source === '/api/adminReconcilePendingFinancialEntries');
  assert.deepEqual(rewrite?.function, { functionId: 'adminReconcilePendingFinancialEntries', region: 'europe-west2' });
  const functions = fs.readFileSync(path.join(__dirname, '../index.js'), 'utf8');
  const admin = fs.readFileSync(path.join(__dirname, '../../admin.js'), 'utf8');
  assert.match(functions, /exports\.adminReconcilePendingFinancialEntries = onRequest\([\s\S]*requireHaloAdmin\(request\)[\s\S]*stripeClient\(\)/);
  assert.match(functions, /\.where\('brand', '==', 'HALO'\)[\s\S]*\.orderBy\(FieldPath\.documentId\(\)\)[\s\S]*startAfter\(cursor\)/);
  assert.match(functions, /nextCursor: snapshot\.size === batchSize/);
  assert.match(admin, /fetch\('\/api\/adminReconcilePendingFinancialEntries'[\s\S]*method: 'POST'[\s\S]*limit: 10[\s\S]*financialReconciliationCursor/);
  const ledgerIndex = firestoreIndexes.indexes.find(index => index.collectionGroup === 'haloFinancialEntries');
  assert.deepEqual(ledgerIndex?.fields.map(field => field.fieldPath), ['brand', 'store', 'reconciliationStatus', 'stripeAccountId', '__name__']);
});

test('HALO Admin cancellation expires and verifies unpaid staging Checkout Sessions before releasing stock', () => {
  const functions = fs.readFileSync(path.join(__dirname, '../index.js'), 'utf8');
  assert.match(functions, /exports\.updateHaloOrder = onRequest\([\s\S]*secrets: \[stripeSecret,/);
  assert.match(functions, /stripe\.checkout\.sessions\.retrieve\(initialOrder\.stripeSessionId\)[\s\S]*stripe\.checkout\.sessions\.expire\(initialOrder\.stripeSessionId\)[\s\S]*validatePendingCheckoutCancellation/);
  assert.match(functions, /verifiedPaymentReleased[\s\S]*releaseReservedInventory\(transaction, orderRef[\s\S]*'admin_cancelled'/);
  assert.match(functions, /paymentProvider === 'roth'[\s\S]*roth\.reserve[\s\S]*roth\.cancel[\s\S]*reservation_cancelled/);
  const core = fs.readFileSync(path.join(__dirname, '../halo-order-core.js'), 'utf8');
  assert.match(core, /session\.livemode !== false[\s\S]*session\.status !== 'expired'[\s\S]*session\.payment_status === 'paid'[\s\S]*isHaloStripeMetadata\(session\.metadata\)/);
});

test('checkout status reconciliation persists a paid test session and commits inventory idempotently', () => {
  const functions = fs.readFileSync(path.join(__dirname, '../index.js'), 'utf8');
  const endpoint = functions.slice(functions.indexOf('exports.getCheckoutStatus ='), functions.indexOf('exports.stripeWebhook ='));
  assert.match(endpoint, /session\.payment_status === 'paid'[\s\S]*checkout_paid_status_\$\{session\.id\}[\s\S]*db\.runTransaction/);
  assert.match(endpoint, /stripeEventOrderUpdate\(current, statusCheckEvent\)[\s\S]*update\.status === 'paid'[\s\S]*commitReservedInventory/);
  assert.match(endpoint, /transaction\.create\(eventRef,[\s\S]*source: 'checkout_status_check'/);
  assert.match(endpoint, /session\.status === 'expired' && \['pending', 'failed'\]/);
  assert.match(endpoint, /paymentStatus: paymentState/);
});

test('hosting-only releases keep payments closed until the full staging configuration passes', () => {
  const app = fs.readFileSync(path.join(__dirname, '../../app.js'), 'utf8');
  const firebaseConfig = fs.readFileSync(path.join(__dirname, '../../firebase-config.js'), 'utf8');
  const functions = fs.readFileSync(path.join(__dirname, '../index.js'), 'utf8');
  assert.match(workflow, /required\.push\('APPCHECK_SITE_KEY'\)/);
  assert.match(workflow, /HALO_HOSTED_CHECKOUT_ENABLED = \$\{JSON\.stringify\(fullStaging\)\}/);
  assert.match(workflow, /HALO_TEST_CHECKOUT_ENABLED=\$\{fullStaging \? 'true' : 'false'\}/);
  assert.match(workflow, /if \(fullStaging\) required\.push\('APPCHECK_SITE_KEY'\)/);
  assert.match(functions, /if \(!isStagingTestCheckoutEnabled\([\s\S]*'checkout_disabled'/);
  const cardCheckout = functions.slice(functions.indexOf('exports.createCheckoutSession ='), functions.indexOf('exports.customerOrders ='));
  const rothCheckout = functions.slice(functions.indexOf('exports.createRothOrder ='), functions.indexOf('exports.rothIssueReward ='));
  assert.ok(cardCheckout.indexOf("'checkout_disabled'") < cardCheckout.indexOf('db.runTransaction'));
  assert.ok(rothCheckout.indexOf("'checkout_disabled'") < rothCheckout.indexOf('db.runTransaction'));
  assert.match(app, /if \(!testCheckoutEnabled \|\| !endpoint\)/);
  assert.match(firebaseConfig, /window\.HALO_HOSTED_CHECKOUT_ENABLED = false/);
});

test('staging API CORS permits only the HALO storefront domains for test checkout', () => {
  assert.match(workflow, /HALO_CHECKOUT_ALLOWED_ORIGINS=\$\{stagingUrl\},https:\/\/haloskinuk\.com,https:\/\/www\.haloskinuk\.com/);
  assert.match(workflow, /window\.HALO_TEST_MODE_ON_PRODUCTION = false/);
});

test('production test-mode release targets Hosting only and pins all payment work to HALO staging', () => {
  const release = fs.readFileSync(path.join(__dirname, '../../.github/workflows/deploy-production-test-mode.yml'), 'utf8');
  const configBuilder = fs.readFileSync(path.join(__dirname, '../../scripts/halo-production-test-config.mjs'), 'utf8');
  assert.match(release, /github\.ref == 'refs\/heads\/main'/);
  assert.match(release, /deploy --only hosting --project halo-skin-uk/);
  assert.doesNotMatch(release, /--only[^\n]*functions/);
  assert.match(release, /HALO_STRIPE_MODE: test/);
  assert.match(configBuilder, /HALO_TEST_BACKEND_PROJECT_ID !== 'halo-skin-uk-stg'/);
  assert.match(configBuilder, /env\.HALO_STRIPE_MODE !== 'test'/);
  assert.match(configBuilder, /window\.HALO_TEST_MODE_ON_PRODUCTION = true/);
  assert.match(configBuilder, /apiOrigin: apiOrigin\.origin/);
  assert.doesNotMatch(configBuilder, /STRIPE_(?:SECRET_KEY|WEBHOOK_SECRET)/);
});

test('ROTH checkout validates its pinned staging client before the inventory transaction', () => {
  const functions = fs.readFileSync(path.join(__dirname, '../index.js'), 'utf8');
  const endpoint = functions.slice(functions.indexOf('exports.createRothOrder ='), functions.indexOf('exports.rothIssueReward ='));
  assert.ok(endpoint.indexOf('const roth = rothIntegration();') < endpoint.indexOf('await db.runTransaction'));
  assert.match(endpoint, /expectedBusinessId: rothBusinessId\.value\(\), roth,/);
  const merchant = fs.readFileSync(path.join(__dirname, '../roth-merchant-core.js'), 'utf8');
  assert.match(merchant, /https:\/\/roth-stage-api-ger4wyyrja-nw\.a\.run\.app/);
  assert.match(workflow, /rothOrigin\.origin !== 'https:\/\/roth-stage-api-ger4wyyrja-nw\.a\.run\.app'/);
});

test('HALO Stripe secrets stay out of GitHub Actions and require enabled London Secret Manager versions', () => {
  assert.match(workflow, /verify_london_secret STRIPE_SECRET_KEY/);
  assert.match(workflow, /verify_london_secret STRIPE_WEBHOOK_SECRET/);
  assert.match(workflow, /replication\.userManaged\.replicas\.location/);
  assert.match(workflow, /locations" != "europe-west2,"/);
  assert.match(workflow, /secrets versions list[\s\S]*filter='state=ENABLED'/);
  assert.doesNotMatch(workflow, /secrets\.HALO_STRIPE_TEST_SECRET_KEY|secrets\.HALO_STRIPE_WEBHOOK_SECRET|secrets versions access/);
});

test('HALO ROTH staging is optional for core deployment but all merchant settings are required together', () => {
  assert.match(workflow, /HALO_ROTH_API_ORIGIN/);
  assert.match(workflow, /HALO_ROTH_MERCHANT_KEY_ID/);
  assert.match(workflow, /HALO_ROTH_MERCHANT_SECRET/);
  assert.match(workflow, /HALO_ROTH_BUSINESS_ID/);
  assert.match(workflow, /verify_london_secret HALO_ROTH_MERCHANT_SECRET/);
  assert.match(workflow, /ROTH_API_ORIGIN[\s\S]*ROTH_MERCHANT_KEY_ID[\s\S]*ROTH_BUSINESS_ID/);
  assert.match(workflow, /Configure all HALO ROTH merchant settings together, or leave them all unset/);
  assert.match(workflow, /rothEnabled: fullStaging && rothConfigured/);
});

test('ROTH endpoints are exported only when the three merchant identity settings exist', () => {
  const functions = fs.readFileSync(path.join(__dirname, '../index.js'), 'utf8');
  assert.match(functions, /if \(rothApiOrigin\.value\(\) && rothMerchantKeyId\.value\(\) && rothBusinessId\.value\(\)\)\s*\{\s*exports\.rothLinkStart/);
  for (const endpoint of ['createRothOrder', 'requestHaloRothRefund']) assert.match(functions, new RegExp(`exports\\.${endpoint} = onRequest`));
  for (const endpoint of ['/api/createRothOrder', '/api/requestHaloRothRefund']) {
    assert.ok(firebaseConfig.hosting.rewrites.some(item => item.source === endpoint), `${endpoint} Hosting rewrite is required`);
  }
});

test('HALO administrator refunds route through the order original tender and expose its provider', () => {
  const functions = fs.readFileSync(path.join(__dirname, '../index.js'), 'utf8');
  const admin = fs.readFileSync(path.join(__dirname, '../../admin.js'), 'utf8');
  assert.match(functions, /exports\.adminOrders[\s\S]*paymentProvider: order\.paymentProvider \|\| 'stripe'/);
  assert.match(functions, /exports\.updateHaloOrder = onRequest\([\s\S]*rothApiOrigin\.value\(\)[\s\S]*\[rothMerchantSecret\]/);
  assert.match(admin, /data-payment-provider="\$\{escapeHtml\(order\.paymentProvider \|\| 'stripe'\)\}"/);
  assert.match(admin, /refundButton\.dataset\.paymentProvider === 'roth' \? '\/api\/requestHaloRothRefund' : '\/api\/requestHaloRefund'/);
});

test('HALO financial reconciliation persists safe exception codes and displays retry counts to admins', () => {
  const functions = fs.readFileSync(path.join(__dirname, '../index.js'), 'utf8');
  const report = functions.slice(functions.indexOf('exports.adminFinancialReport ='), functions.indexOf('exports.adminReconcilePendingFinancialEntries ='));
  const reconcile = functions.slice(functions.indexOf('exports.adminReconcilePendingFinancialEntries ='), functions.indexOf('exports.updateHaloOrder ='));
  const admin = fs.readFileSync(path.join(__dirname, '../../admin.js'), 'utf8');
  const financeView = admin.slice(admin.indexOf('async function loadFinancialReport()'), admin.indexOf('async function loadRothSettlements()'));
  assert.match(report, /haloFinancialExceptionSummary\(entry\)/);
  assert.match(reconcile, /recordHaloFinancialException\(document\.ref, haloFinancialExceptionCode/);
  assert.match(reconcile, /lastReconciliationAttemptAt[\s\S]*reconciliationResolvedAt/);
  assert.match(financeView, /entry\.reconciliationExceptionCode[\s\S]*reconciliationAttemptCount/);
  assert.doesNotMatch(reconcile, /reconciliationExceptionCode:\s*error\.message|lastReconciliationErrorMessage/);
});

test('core HALO Functions load without ROTH settings and ROTH endpoints appear as a complete set', () => {
  const functionsDir = path.join(__dirname, '..');
  const probe = "const f=require('./index'); console.log(JSON.stringify({checkout:!!f.createCheckoutSession,customer:!!f.customerOrders,financialReconcile:!!f.adminReconcilePendingFinancialEntries,rothWallet:!!f.rothWallet,rothRewards:!!f.rothIssueReward,rothSettlements:!!f.rothSettlements,rothCheckout:!!f.createRothOrder,rothRefund:!!f.requestHaloRothRefund,orderSecrets:(f.updateHaloOrder.__endpoint.secretEnvironmentVariables||[]).map(item=>item.key)}))";
  const baseEnv = { ...process.env, GCLOUD_PROJECT: 'halo-skin-uk-stg' };
  delete baseEnv.HALO_ROTH_API_ORIGIN;
  delete baseEnv.HALO_ROTH_MERCHANT_KEY_ID;
  delete baseEnv.HALO_ROTH_BUSINESS_ID;
  const core = JSON.parse(execFileSync(process.execPath, ['-e', probe], { cwd: functionsDir, env: baseEnv, encoding: 'utf8' }));
  assert.deepEqual(core, { checkout: true, customer: true, financialReconcile: true, rothWallet: false, rothRewards: false, rothSettlements: false, rothCheckout: false, rothRefund: false, orderSecrets: ['STRIPE_SECRET_KEY'] });
  const rothEnv = { ...baseEnv, HALO_ROTH_API_ORIGIN: 'https://roth.example', HALO_ROTH_MERCHANT_KEY_ID: 'halo-stage-key', HALO_ROTH_BUSINESS_ID: 'halo-merchant' };
  const enabled = JSON.parse(execFileSync(process.execPath, ['-e', probe], { cwd: functionsDir, env: rothEnv, encoding: 'utf8' }));
  assert.deepEqual(enabled, { checkout: true, customer: true, financialReconcile: true, rothWallet: true, rothRewards: true, rothSettlements: true, rothCheckout: true, rothRefund: true, orderSecrets: ['STRIPE_SECRET_KEY', 'HALO_ROTH_MERCHANT_SECRET'] });
});

test('all core and optional HALO endpoints stay in London, scale from zero, and have bounded resources', () => {
  const functionsDir = path.join(__dirname, '..');
  const probe = "const f=require('./index'); console.log(JSON.stringify(Object.entries(f).filter(([,fn])=>fn&&fn.__endpoint).map(([name,fn])=>({name,...fn.__endpoint}))))";
  for (const extra of [{}, {
    HALO_ROTH_API_ORIGIN: 'https://roth.example',
    HALO_ROTH_MERCHANT_KEY_ID: 'halo-stage-key',
    HALO_ROTH_BUSINESS_ID: 'halo-merchant'
  }]) {
    const env = { ...process.env, GCLOUD_PROJECT: 'halo-skin-uk-stg', ...extra };
    const endpoints = JSON.parse(execFileSync(process.execPath, ['-e', probe], { cwd: functionsDir, env, encoding: 'utf8' }));
    assert.ok(endpoints.length >= 10);
    for (const endpoint of endpoints) {
      assert.deepEqual(endpoint.region, ['europe-west2'], endpoint.name);
      assert.equal(endpoint.minInstances, 0, endpoint.name);
      assert.equal(endpoint.maxInstances, 1, endpoint.name);
      assert.equal(endpoint.concurrency, 20, endpoint.name);
      assert.equal(endpoint.availableMemoryMb, 256, endpoint.name);
    }
  }
});

test('HALO staging deploy verifies pre-provisioned secrets without reading or copying secret values', () => {
  assert.match(workflow, /gcloud secrets describe "\$name"/);
  assert.match(workflow, /gcloud secrets versions list "\$name"/);
  assert.doesNotMatch(workflow, /gcloud secrets versions access|STRIPE_SECRET_KEY: \$\{\{ secrets\./);
});

test('HALO staging secret preflight gives metadata-only IAM guidance and never requests secret access', () => {
  const workflow = fs.readFileSync(path.join(__dirname, '../../.github/workflows/deploy-staging.yml'), 'utf8');
  assert.match(workflow, /Cannot inspect \$name metadata; the deploy identity needs secretmanager\.secrets\.get on this staging secret/);
  assert.match(workflow, /Cannot inspect \$name version metadata; the deploy identity needs secretmanager\.versions\.list on this staging secret/);
  assert.doesNotMatch(workflow, /secretmanager\.versions\.access/);
});

test('backend smoke and full staging check hosted API gates without submitting order or payment data', () => {
  assert.match(workflow, /inputs\.scope == 'functions-smoke' \|\| inputs\.scope == 'full-staging'[\s\S]*node scripts\/verify-halo-staging\.mjs/);
  const smoke = fs.readFileSync(path.join(__dirname, '../../scripts/verify-halo-staging.mjs'), 'utf8');
  assert.match(smoke, /https:\/\/halo-skin-uk-stg\.web\.app/);
  assert.match(smoke, /createCheckoutSession[\s\S]*method: 'OPTIONS'/);
  assert.match(smoke, /customerOrders[\s\S]*method: 'GET'[\s\S]*status: 401/);
  assert.match(smoke, /adminOrders[\s\S]*method: 'GET'[\s\S]*status: 403/);
  assert.match(smoke, /stripeWebhook[\s\S]*method: 'GET'[\s\S]*status: 405/);
  assert.doesNotMatch(smoke, /body:/);
});
