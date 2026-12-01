import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const customer = readFileSync(new URL('../app.js', import.meta.url), 'utf8');
const admin = readFileSync(new URL('../admin.js', import.meta.url), 'utf8');

test('HALO customer and admin requests use the supported reCAPTCHA Enterprise App Check provider', () => {
  for (const source of [customer, admin]) {
    assert.match(source, /initializeAppCheck\([^]*?ReCaptchaEnterpriseProvider\(/);
    assert.match(source, /isTokenAutoRefreshEnabled:\s*true/);
    assert.doesNotMatch(source, /ReCaptchaV3Provider/);
  }
});
