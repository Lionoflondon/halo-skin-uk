'use strict';

const safeIssueCodes = new Set([
  'balance_transaction_pending',
  'invalid_source_reference',
  'stripe_authentication_failed',
  'stripe_permission_denied',
  'stripe_rate_limited',
  'stripe_unavailable',
  'source_validation_failed',
  'reconciliation_failed'
]);

function haloFinancialExceptionCode({ stage, error } = {}) {
  if (stage === 'balance_transaction_pending') return 'balance_transaction_pending';
  if (stage === 'invalid_source_reference') return 'invalid_source_reference';
  switch (error?.type) {
    case 'StripeAuthenticationError': return 'stripe_authentication_failed';
    case 'StripePermissionError': return 'stripe_permission_denied';
    case 'StripeRateLimitError': return 'stripe_rate_limited';
    case 'StripeConnectionError':
    case 'StripeAPIError': return 'stripe_unavailable';
    default: return stage === 'source_validation' ? 'source_validation_failed' : 'reconciliation_failed';
  }
}

function haloFinancialExceptionSummary(entry) {
  const code = safeIssueCodes.has(entry?.reconciliationExceptionCode)
    ? entry.reconciliationExceptionCode : null;
  const attempts = Number.isSafeInteger(entry?.reconciliationAttemptCount) && entry.reconciliationAttemptCount >= 0
    ? entry.reconciliationAttemptCount : 0;
  return { reconciliationExceptionCode: code, reconciliationAttemptCount: attempts };
}

module.exports = { haloFinancialExceptionCode, haloFinancialExceptionSummary };
