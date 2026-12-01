import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

export function buildHaloProductionTestConfig(env) {
  const required = [
    'HALO_PRODUCTION_PROJECT_ID',
    'HALO_TEST_BACKEND_PROJECT_ID',
    'HALO_TEST_BACKEND_API_ORIGIN',
    'HALO_TEST_BACKEND_API_KEY',
    'HALO_TEST_BACKEND_AUTH_DOMAIN',
    'HALO_TEST_BACKEND_STORAGE_BUCKET',
    'HALO_TEST_BACKEND_MESSAGING_SENDER_ID',
    'HALO_TEST_BACKEND_APP_ID',
    'HALO_TEST_BACKEND_APPCHECK_SITE_KEY',
    'HALO_STRIPE_MODE'
  ];
  if (required.some(name => !env[name])) throw new Error('Complete the HALO production test-mode configuration.');
  if (env.HALO_PRODUCTION_PROJECT_ID !== 'halo-skin-uk' || env.HALO_TEST_BACKEND_PROJECT_ID !== 'halo-skin-uk-stg') {
    throw new Error('Production hosting must use HALO production and the isolated HALO staging test backend.');
  }
  if (env.HALO_TEST_BACKEND_API_ORIGIN !== 'https://halo-skin-uk-stg.web.app') {
    throw new Error('Production test checkout must use the fixed HALO staging API origin.');
  }
  if (env.HALO_STRIPE_MODE !== 'test') throw new Error('HALO production storefront checkout is restricted to Stripe test mode.');
  if (env.HALO_TEST_BACKEND_AUTH_DOMAIN !== 'halo-skin-uk-stg.firebaseapp.com' ||
      env.HALO_TEST_BACKEND_STORAGE_BUCKET !== 'halo-skin-uk-stg.firebasestorage.app' ||
      !env.HALO_TEST_BACKEND_APP_ID.startsWith(`1:${env.HALO_TEST_BACKEND_MESSAGING_SENDER_ID}:web:`)) {
    throw new Error('HALO production storefront must use the verified HALO staging Firebase web app.');
  }
  const apiOrigin = new URL(env.HALO_TEST_BACKEND_API_ORIGIN);
  if (apiOrigin.origin !== env.HALO_TEST_BACKEND_API_ORIGIN || apiOrigin.pathname !== '/' || apiOrigin.search || apiOrigin.hash || apiOrigin.username || apiOrigin.password) {
    throw new Error('Set the HALO staging API origin without a path, query or credentials.');
  }
  const config = {
    apiKey: env.HALO_TEST_BACKEND_API_KEY,
    authDomain: env.HALO_TEST_BACKEND_AUTH_DOMAIN,
    projectId: env.HALO_TEST_BACKEND_PROJECT_ID,
    storageBucket: env.HALO_TEST_BACKEND_STORAGE_BUCKET,
    messagingSenderId: env.HALO_TEST_BACKEND_MESSAGING_SENDER_ID,
    appId: env.HALO_TEST_BACKEND_APP_ID,
    apiOrigin: apiOrigin.origin,
    appCheckSiteKey: env.HALO_TEST_BACKEND_APPCHECK_SITE_KEY,
    rothEnabled: false
  };
  return `window.HALO_FIREBASE_CONFIG = ${JSON.stringify(config)};\n` +
    'window.HALO_HOSTED_CHECKOUT_ENABLED = true;\n' +
    'window.HALO_TEST_MODE_ON_PRODUCTION = true;\n' +
    "window.HALO_ADMIN_EMAILS = ['ayojason600@gmail.com'];\n";
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const config = buildHaloProductionTestConfig(process.env);
  writeFileSync('firebase-config.js', config);
}
