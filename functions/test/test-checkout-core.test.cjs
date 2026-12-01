'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { isStagingTestCheckoutEnabled } = require('../test-checkout-core');

test('server checkout requires the explicit flag and isolated HALO staging project', () => {
  assert.equal(isStagingTestCheckoutEnabled({ projectId: 'halo-skin-uk-stg', enabled: 'true' }), true);
  assert.equal(isStagingTestCheckoutEnabled({ projectId: 'halo-skin-uk-stg', enabled: 'false' }), false);
  assert.equal(isStagingTestCheckoutEnabled({ projectId: 'halo-skin-uk-stg', enabled: undefined }), false);
  assert.equal(isStagingTestCheckoutEnabled({ projectId: 'halo-skin-uk', enabled: 'true' }), false);
  assert.equal(isStagingTestCheckoutEnabled({ projectId: 'another-project', enabled: 'true' }), false);
  assert.equal(isStagingTestCheckoutEnabled({ projectId: 'HALO-SKIN-UK-STG', enabled: 'true' }), false);
});
