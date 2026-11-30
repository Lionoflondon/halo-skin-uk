const stagingHosts = new Set([
  'halo-skin-uk-stg.web.app',
  'halo-skin-uk-stg.firebaseapp.com'
]);
const productionStoreHosts = new Set([
  'haloskinuk.com',
  'www.haloskinuk.com'
]);

export function isStorefrontCartEnabled({ hostname, projectId, checkoutEnabled, appCheckSiteKey }) {
  const host = String(hostname || '').toLowerCase();
  return productionStoreHosts.has(host) || stagingHosts.has(host);
}

export function isTestCheckoutEnabled({ hostname, projectId, checkoutEnabled, appCheckSiteKey, productionTestModeEnabled }) {
  const host = String(hostname || '').toLowerCase();
  const hasAppCheck = typeof appCheckSiteKey === 'string' && appCheckSiteKey.trim().length > 0;
  if (!checkoutEnabled || !hasAppCheck || projectId !== 'halo-skin-uk-stg') return false;
  if (stagingHosts.has(host)) return true;
  return productionStoreHosts.has(host) && productionTestModeEnabled === true;
}

export function isSyntheticStagingSalesEnabled({ hostname, projectId, checkoutEnabled, appCheckSiteKey }) {
  return stagingHosts.has(String(hostname || '').toLowerCase()) &&
    projectId === 'halo-skin-uk-stg' && checkoutEnabled === true &&
    typeof appCheckSiteKey === 'string' && appCheckSiteKey.trim().length > 0;
}
