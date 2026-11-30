import assert from 'node:assert/strict';
import test from 'node:test';
import { buildHaloProductionTestConfig } from '../scripts/halo-production-test-config.mjs';

const validEnv = {
  HALO_PRODUCTION_PROJECT_ID: 'halo-skin-uk',
  HALO_TEST_BACKEND_PROJECT_ID: 'halo-skin-uk-stg',
  HALO_TEST_BACKEND_API_ORIGIN: 'https://halo-skin-uk-stg.web.app',
  HALO_TEST_BACKEND_API_KEY: 'public-stage-browser-key',
  HALO_TEST_BACKEND_AUTH_DOMAIN: 'halo-skin-uk-stg.firebaseapp.com',
  HALO_TEST_BACKEND_STORAGE_BUCKET: 'halo-skin-uk-stg.firebasestorage.app',
  HALO_TEST_BACKEND_MESSAGING_SENDER_ID: '309796789447',
  HALO_TEST_BACKEND_APP_ID: '1:309796789447:web:bee7286a7ebd87c50572e2',
  HALO_TEST_BACKEND_APPCHECK_SITE_KEY: 'public-app-check-site-key',
  HALO_STRIPE_MODE: 'test'
};

test('production config keeps Hosting in production and routes checkout to the isolated staging test backend', () => {
  const output = buildHaloProductionTestConfig(validEnv);
  assert.match(output, /projectId":"halo-skin-uk-stg"/);
  assert.match(output, /apiOrigin":"https:\/\/halo-skin-uk-stg\.web\.app"/);
  assert.match(output, /HALO_HOSTED_CHECKOUT_ENABLED = true/);
  assert.match(output, /HALO_TEST_MODE_ON_PRODUCTION = true/);
  assert.match(output, /rothEnabled":false/);
  assert.doesNotMatch(output, /sk_(?:test|live)_/);
});

test('production config rejects live Stripe mode and any non-staging checkout backend', () => {
  assert.throws(() => buildHaloProductionTestConfig({ ...validEnv, HALO_STRIPE_MODE: 'live' }), /test mode/);
  assert.throws(() => buildHaloProductionTestConfig({ ...validEnv, HALO_TEST_BACKEND_PROJECT_ID: 'halo-skin-uk' }), /isolated HALO staging/);
  assert.throws(() => buildHaloProductionTestConfig({ ...validEnv, HALO_TEST_BACKEND_API_ORIGIN: 'https://example.org' }), /fixed HALO staging API/);
  assert.throws(() => buildHaloProductionTestConfig({ ...validEnv, HALO_TEST_BACKEND_APPCHECK_SITE_KEY: '' }), /Complete the HALO production test-mode configuration/);
});
