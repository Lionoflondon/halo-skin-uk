'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { isFreshMfaAdminToken } = require('../admin-access-core');

const nowSeconds = 1_795_800_000;
const valid = {
  email: 'admin@example.com',
  email_verified: true,
  firebase: { sign_in_second_factor: 'totp' },
  auth_time: nowSeconds - 60
};

test('accepts only the approved verified admin with a recent MFA sign-in', () => {
  assert.equal(isFreshMfaAdminToken(valid, { expectedEmail: 'admin@example.com', nowSeconds }), true);
  assert.equal(isFreshMfaAdminToken({ ...valid, auth_time: nowSeconds - 300 }, { expectedEmail: 'admin@example.com', nowSeconds }), true);
});

test('fails closed when admin identity, email verification or second factor is missing', () => {
  const options = { expectedEmail: 'admin@example.com', nowSeconds };
  assert.equal(isFreshMfaAdminToken({ ...valid, email: 'other@example.com' }, options), false);
  assert.equal(isFreshMfaAdminToken({ ...valid, email_verified: false }, options), false);
  assert.equal(isFreshMfaAdminToken({ ...valid, firebase: {} }, options), false);
  assert.equal(isFreshMfaAdminToken({ ...valid, firebase: { sign_in_second_factor: '' } }, options), false);
});

test('fails closed for missing, invalid, stale or future authentication timestamps', () => {
  const options = { expectedEmail: 'admin@example.com', nowSeconds };
  for (const auth_time of [undefined, NaN, Infinity, '1795799940', nowSeconds + 1, nowSeconds - 301]) {
    assert.equal(isFreshMfaAdminToken({ ...valid, auth_time }, options), false, String(auth_time));
  }
});

test('HALO admin endpoint checks App Check and revocation before enforcing the MFA policy', () => {
  const source = fs.readFileSync(path.join(__dirname, '../index.js'), 'utf8');
  const start = source.indexOf('async function requireHaloAdmin(');
  const end = source.indexOf('\nasync function requireVerifiedHaloCustomer', start);
  assert.ok(start >= 0 && end > start, 'HALO admin auth helper must remain identifiable');
  const helper = source.slice(start, end);
  assert.match(helper, /await requireAppCheck\(request\)/);
  assert.match(helper, /verifyIdToken\(match\[1\], true\)/);
  assert.match(helper, /isFreshMfaAdminToken\(token, \{ expectedEmail: HALO_ADMIN_EMAIL \}\)/);
});
