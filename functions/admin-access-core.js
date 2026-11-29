'use strict';

function isFreshMfaAdminToken(token, { expectedEmail, nowSeconds = Date.now() / 1000, maxAgeSeconds = 300 } = {}) {
  if (!token || typeof token !== 'object' || !Number.isFinite(nowSeconds) ||
      !Number.isSafeInteger(maxAgeSeconds) || maxAgeSeconds < 0) return false;
  const authTime = token.auth_time;
  return token.email === expectedEmail && token.email_verified === true &&
    typeof token.firebase?.sign_in_second_factor === 'string' && token.firebase.sign_in_second_factor.length > 0 &&
    Number.isFinite(authTime) && authTime <= nowSeconds && nowSeconds - authTime <= maxAgeSeconds;
}

module.exports = { isFreshMfaAdminToken };
