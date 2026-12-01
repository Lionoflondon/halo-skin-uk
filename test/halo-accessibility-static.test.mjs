import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const storefront = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const admin = readFileSync(new URL('../admin.html', import.meta.url), 'utf8');
const storefrontCss = readFileSync(new URL('../home-rebuild.css', import.meta.url), 'utf8');
const adminCss = readFileSync(new URL('../admin.css', import.meta.url), 'utf8');
const app = readFileSync(new URL('../app.js', import.meta.url), 'utf8');
const adminJs = readFileSync(new URL('../admin.js', import.meta.url), 'utf8');

function controlHasLabel(html, tag, attributes, offset) {
  if (/\btype=["']hidden["']/.test(attributes)) return true;
  if (/\baria-(?:label|labelledby)=["'][^"']+/.test(attributes)) return true;
  const id = attributes.match(/\bid=["']([^"']+)["']/)?.[1];
  if (id && new RegExp(`<label\\b[^>]*\\bfor=["']${id}["']`).test(html)) return true;
  const openLabel = html.lastIndexOf('<label', offset);
  const closeLabel = html.lastIndexOf('</label>', offset);
  return openLabel > closeLabel;
}

test('storefront and admin controls have programmatic names', () => {
  for (const [pageName, html] of [['storefront', storefront], ['admin', admin]]) {
    const controls = [...html.matchAll(/<(input|select|textarea)\b([^>]*)>/gi)];
    for (const control of controls) {
      const [, tag, attributes] = control;
      assert.equal(controlHasLabel(html, tag, attributes, control.index), true,
        `${pageName} ${tag} ${attributes.match(/\bid=["']([^"']+)/)?.[1] || ''} needs a label`);
    }
    const buttons = [...html.matchAll(/<button\b([^>]*)>([\s\S]*?)<\/button>/gi)];
    for (const [, attributes, contents] of buttons) {
      const text = contents.replace(/<[^>]*>/g, '').trim();
      assert.ok(text || /\baria-label=["'][^"']+/.test(attributes) || /\baria-labelledby=["'][^"']+/.test(attributes),
        `${pageName} button ${attributes.match(/\bid=["']([^"']+)/)?.[1] || ''} needs an accessible name`);
    }
  }
});

test('keyboard focus, modal navigation and reduced-motion support are present in source', () => {
  assert.match(storefrontCss, /:focus-visible/);
  assert.match(adminCss, /button:focus-visible[\s\S]*outline:\s*3px solid/);
  assert.match(storefrontCss, /prefers-reduced-motion:\s*reduce/);
  assert.match(app, /event\.key === 'Escape'/);
  assert.match(app, /event\.key !== 'Tab'/);
});

test('admin section navigation exposes tab state and arrow-key movement', () => {
  assert.match(admin, /role="tablist"/);
  assert.equal([...admin.matchAll(/role="tab"/g)].length, [...admin.matchAll(/role="tabpanel"/g)].length);
  assert.match(admin, /aria-selected="true"[\s\S]*aria-controls="admin-panel-products"/);
  assert.match(admin, /role="tabpanel" aria-labelledby="admin-tab-deliveries"[^>]*hidden/);
  assert.match(adminJs, /button\.setAttribute\('aria-selected', String\(selected\)\)/);
  assert.match(adminJs, /panel\.hidden = !selected/);
  assert.match(adminJs, /\['ArrowLeft', 'ArrowRight', 'Home', 'End'\]/);
  assert.match(admin, /admin\.js\?v=13/);
});

test('HALO admin login exposes password sign-in and setup with Google as an alternative', () => {
  assert.match(admin, /id="email-sign-in-form"/);
  assert.match(admin, /Account → Admin password to add password sign-in/);
  assert.match(admin, /Reset an existing password by email/);
  assert.match(admin, /Continue with Google instead/);
  assert.doesNotMatch(admin, /<details class="admin-password-sign-in">/);
  assert.match(adminCss, /\[hidden\]\s*\{\s*display:\s*none\s*!important;\s*\}/);
  assert.match(adminCss, /\.admin-password-sign-in:not\(\[open\]\)\s*>\s*:not\(summary\)\s*\{\s*display:\s*none\s*!important;\s*\}/);
});

test('HALO admin login errors do not direct Google-only administrators to password recovery', () => {
  assert.match(adminJs, /Ask the HALO owner to restore Google sign-in access/);
  assert.match(adminJs, /For a Google-only account, sign in with Google and add password sign-in from Account\./);
  assert.match(adminJs, /Too many attempts\. Wait a moment before trying again\./);
  assert.doesNotMatch(adminJs, /Too many attempts\. Wait a moment or reset your password\./);
});

test('administrator MFA enrollment and sign-in use accessible inline TOTP forms', () => {
  assert.match(admin, /id="mfa-challenge-form"[^>]*hidden/);
  assert.match(admin, /id="mfa-challenge-code"[^>]*autocomplete="one-time-code"/);
  assert.match(admin, /id="authenticator-form"/);
  assert.match(admin, /id="authenticator-code"[^>]*autocomplete="one-time-code"/);
  assert.match(admin, /id="authenticator-secret"[^>]*aria-live="polite"/);
  assert.match(adminJs, /resolver\.resolveSignIn\(/);
  assert.match(adminJs, /multiFactor\(user\)\.enroll\(/);
  assert.match(admin, /id="admin-mfa-gate"[^>]*role="status"[^>]*hidden/);
  assert.match(adminJs, /factor\.factorId === TotpMultiFactorGenerator\.FACTOR_ID/);
  assert.match(adminJs, /!hasAuthenticator && tab\.dataset\.adminTab !== 'account'/);
  assert.match(adminJs, /Complete authenticator setup to access the HALO catalogue/);
  const mfaGate = adminJs.indexOf('if (!hasAuthenticator)');
  assert.ok(mfaGate >= 0);
  for (const protectedLoad of ['watchProducts();', 'loadOrders();', 'loadFinancialReport();']) {
    assert.ok(mfaGate < adminJs.indexOf(protectedLoad), `${protectedLoad} must run only after the TOTP gate`);
  }
  const mfaHandlers = adminJs.slice(adminJs.indexOf('async function completeAdminSignIn'), adminJs.indexOf("$('#password-reset')"));
  assert.doesNotMatch(mfaHandlers, /window\.prompt/);
});
