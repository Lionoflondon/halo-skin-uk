import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { isStorefrontCartEnabled, isTestCheckoutEnabled } from '../sales-mode.mjs';

const app = readFileSync(new URL('../app.js', import.meta.url), 'utf8');
const firebaseConfig = readFileSync(new URL('../firebase-config.js', import.meta.url), 'utf8');
const storefront = readFileSync(new URL('../index.html', import.meta.url), 'utf8');

const configuredStaging = {
  hostname: 'halo-skin-uk-stg.web.app',
  projectId: 'halo-skin-uk-stg',
  checkoutEnabled: true,
  appCheckSiteKey: 'recaptcha-site-key'
};

test('staging checkout requires the exact HALO staging host, project, App Check and checkout flag', () => {
  assert.equal(isTestCheckoutEnabled(configuredStaging), true);
  assert.equal(isTestCheckoutEnabled({ ...configuredStaging, hostname: 'HALO-SKIN-UK-STG.WEB.APP' }), true);
  assert.equal(isTestCheckoutEnabled({ ...configuredStaging, hostname: 'haloskinuk.com' }), false);
  assert.equal(isTestCheckoutEnabled({ ...configuredStaging, hostname: 'halo-skin-uk.web.app' }), false);
  assert.equal(isTestCheckoutEnabled({ ...configuredStaging, projectId: 'halo-skin-uk' }), false);
  assert.equal(isTestCheckoutEnabled({ ...configuredStaging, checkoutEnabled: false }), false);
  assert.equal(isTestCheckoutEnabled({ ...configuredStaging, appCheckSiteKey: '' }), false);
  assert.equal(isTestCheckoutEnabled({ ...configuredStaging, appCheckSiteKey: undefined }), false);
});

test('production-domain checkout can only use an explicitly enabled HALO staging test backend', () => {
  const productionTest = {
    hostname: 'haloskinuk.com',
    projectId: 'halo-skin-uk-stg',
    checkoutEnabled: true,
    appCheckSiteKey: 'recaptcha-site-key',
    productionTestModeEnabled: true
  };
  assert.equal(isTestCheckoutEnabled(productionTest), true);
  assert.equal(isTestCheckoutEnabled({ ...productionTest, hostname: 'www.haloskinuk.com' }), true);
  assert.equal(isTestCheckoutEnabled({ ...productionTest, projectId: 'halo-skin-uk' }), false);
  assert.equal(isTestCheckoutEnabled({ ...productionTest, productionTestModeEnabled: false }), false);
  assert.equal(isTestCheckoutEnabled({ ...productionTest, appCheckSiteKey: '' }), false);
  assert.equal(isTestCheckoutEnabled({ ...productionTest, hostname: 'haloskinuk.com.attacker.example' }), false);
});

test('the production Halo domain can add items to a bag and only enable test checkout through the staging backend', () => {
  assert.equal(isStorefrontCartEnabled({ hostname: 'haloskinuk.com' }), true);
  assert.equal(isStorefrontCartEnabled({ hostname: 'www.haloskinuk.com' }), true);
  assert.equal(isStorefrontCartEnabled({ hostname: 'haloskinuk.com.example.org' }), false);
  assert.match(storefront, /Add your Halo favourites to your bag\./);
  assert.match(storefront, /id="checkout-button">Checkout securely/);
  assert.match(firebaseConfig, /window\.HALO_HOSTED_CHECKOUT_ENABLED = false/);
  assert.match(firebaseConfig, /window\.HALO_TEST_MODE_ON_PRODUCTION = false/);
  assert.match(app, /const storefrontCartEnabled = isStorefrontCartEnabled/);
  assert.match(app, /if \(!storefrontCartEnabled \|\| !product/);
  assert.match(app, /function openCheckout\(\) \{\s*if \(!testCheckoutEnabled\)/);
  assert.match(app, /if \(!testCheckoutEnabled \|\| !endpoint\)/);
  assert.match(app, /checkoutButton\.disabled = !cart\.length/);
});
