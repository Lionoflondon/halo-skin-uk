'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { haloFinancialExceptionCode, haloFinancialExceptionSummary } = require('../financial-exception-core');

test('HALO financial reconciliation failures map to a safe fixed code set', () => {
  assert.equal(haloFinancialExceptionCode({ stage: 'balance_transaction_pending' }), 'balance_transaction_pending');
  assert.equal(haloFinancialExceptionCode({ stage: 'invalid_source_reference' }), 'invalid_source_reference');
  assert.equal(haloFinancialExceptionCode({ error: { type: 'StripeAuthenticationError', message: 'secret-looking message' } }), 'stripe_authentication_failed');
  assert.equal(haloFinancialExceptionCode({ error: { type: 'StripePermissionError' } }), 'stripe_permission_denied');
  assert.equal(haloFinancialExceptionCode({ error: { type: 'StripeRateLimitError' } }), 'stripe_rate_limited');
  assert.equal(haloFinancialExceptionCode({ error: { type: 'StripeConnectionError' } }), 'stripe_unavailable');
  assert.equal(haloFinancialExceptionCode({ error: { type: 'Unknown', message: 'sensitive details' } }), 'reconciliation_failed');
  assert.equal(haloFinancialExceptionCode({ stage: 'source_validation', error: new Error('raw Stripe payload') }), 'source_validation_failed');
});

test('financial exception summaries expose only safe code and bounded attempt count', () => {
  assert.deepEqual(haloFinancialExceptionSummary({ reconciliationExceptionCode: 'stripe_rate_limited', reconciliationAttemptCount: 3, customerEmail: 'private@example.com' }), {
    reconciliationExceptionCode: 'stripe_rate_limited', reconciliationAttemptCount: 3
  });
  assert.deepEqual(haloFinancialExceptionSummary({ reconciliationExceptionCode: 'raw Stripe message with secret', reconciliationAttemptCount: -1 }), {
    reconciliationExceptionCode: null, reconciliationAttemptCount: 0
  });
});
