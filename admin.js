import { initializeApp } from 'https://www.gstatic.com/firebasejs/10.12.5/firebase-app.js';
import { getRefundRequestKey } from './admin-refund-idempotency.mjs';
import {
  browserLocalPersistence,
  EmailAuthProvider,
  getAuth,
  getMultiFactorResolver,
  multiFactor,
  TotpMultiFactorGenerator,
  GoogleAuthProvider,
  linkWithCredential,
  onAuthStateChanged,
  sendPasswordResetEmail,
  setPersistence,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updatePassword
} from 'https://www.gstatic.com/firebasejs/10.12.5/firebase-auth.js';
import {
  collection,
  deleteDoc,
  doc,
  getFirestore,
  onSnapshot,
  serverTimestamp,
  setDoc,
  writeBatch
} from 'https://www.gstatic.com/firebasejs/10.12.5/firebase-firestore.js';

const firebaseConfig = window.HALO_FIREBASE_CONFIG;
const allowedAdminEmails = window.HALO_ADMIN_EMAILS || [];
const deliveryConfig = window.HALO_DELIVERY_CONFIG || {};
const firebaseApp = initializeApp(firebaseConfig);
const auth = getAuth(firebaseApp);
const appCheckApi = await import('https://www.gstatic.com/firebasejs/10.12.5/firebase-app-check.js');
const appCheckSiteKey = firebaseConfig?.appCheckSiteKey;
const appCheck = appCheckSiteKey ? appCheckApi.initializeAppCheck(firebaseApp, {
  provider: new appCheckApi.ReCaptchaEnterpriseProvider(appCheckSiteKey), isTokenAutoRefreshEnabled: true
}) : null;
await setPersistence(auth, browserLocalPersistence);
const database = getFirestore(firebaseApp);
const provider = new GoogleAuthProvider();
provider.setCustomParameters({ prompt: 'select_account' });

const $ = selector => document.querySelector(selector);
const $$ = selector => [...document.querySelectorAll(selector)];
const escapeHtml = value => String(value ?? '').replace(/[&<>'"]/g, character => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;'
}[character]));
const money = value => new Intl.NumberFormat('en-GB', { style: 'currency', currency: 'GBP' }).format(Number(value) || 0);
const slugify = value => String(value || '').toLowerCase().trim()
  .replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

if (firebaseConfig?.rothEnabled !== true) {
  document.querySelector('[data-admin-tab="rewards"]')?.setAttribute('hidden', '');
  document.querySelector('[data-admin-panel="rewards"]')?.setAttribute('hidden', '');
}
const permanentlyHiddenAdminTabs = new Set($$('.admin-tab').filter(tab => tab.hidden));

async function getProtectedRequestHeaders(user = auth.currentUser, extra = {}) {
  if (!appCheck) throw new Error('Secure request protection is not configured yet.');
  const token = await user?.getIdToken(true);
  if (!token) throw new Error('Sign in again to continue.');
  const appCheckToken = (await appCheckApi.getToken(appCheck)).token;
  return { Authorization: `Bearer ${token}`, 'X-Firebase-AppCheck': appCheckToken, ...extra };
}

const starterProducts = [
  { id: 'lip-peptide-treatment', variantId: 'lip-peptide-treatment-default', slug: 'lip-peptide-treatment', title: 'Lip Peptide Treatment', subtitle: 'Softening clear treatment', type: 'Treatment', price: 18, badge: 'Bestseller', number: '01', image: 'assets/halo-pink-botanical.jpg', alt: 'Halo clear peptide lip treatment among flowers and river stones', available: true, published: true, sortOrder: 1 },
  { id: 'peptide-lip-tint-pink-veil', variantId: 'peptide-lip-tint-pink-veil-default', slug: 'peptide-lip-tint-pink-veil', title: 'Peptide Lip Tint', subtitle: 'Pink veil', type: 'Tint', price: 18, badge: 'New', number: '02', image: 'assets/halo-lifestyle.jpg', alt: 'Halo pink peptide lip tint', available: true, published: true, sortOrder: 2 },
  { id: 'peptide-lip-tint-cocoa-rose', variantId: 'peptide-lip-tint-cocoa-rose-default', slug: 'peptide-lip-tint-cocoa-rose', title: 'Peptide Lip Tint', subtitle: 'Cocoa rose', type: 'Tint', price: 18, badge: '', number: '03', image: 'assets/halo-trio-blue.jpg', alt: 'Halo cocoa rose peptide lip tint', available: true, published: true, sortOrder: 3 },
  { id: 'halo-lip-trio', variantId: 'halo-lip-trio-default', slug: 'halo-lip-trio', title: 'The Halo Lip Trio', subtitle: 'Three everyday shades', type: 'Set', price: 48, badge: 'Save £6', number: '04', image: 'assets/halo-trio-warm.jpg', alt: 'The Halo lip trio in three everyday shades', available: true, published: true, sortOrder: 4 }
];

let catalogue = [];
let unsubscribeProducts = null;
let editingImage = '';
let financialReconciliationCursor = null;
let pendingMfaSignIn = null;
let authenticatorEnrollmentSecret = null;

function message(element, text, state = '') {
  element.textContent = text;
  element.className = `form-message ${state}`.trim();
}

function isAllowedAdmin(user) {
  return Boolean(user?.emailVerified && allowedAdminEmails.includes(user.email));
}

function switchTab(name) {
  $$('.admin-tab').forEach(button => {
    const selected = button.dataset.adminTab === name;
    button.classList.toggle('active', selected);
    button.setAttribute('aria-selected', String(selected));
    button.tabIndex = selected ? 0 : -1;
  });
  $$('[data-admin-panel]').forEach(panel => {
    const selected = panel.dataset.adminPanel === name;
    panel.classList.toggle('active', selected);
    panel.hidden = !selected;
  });
}

function previewImage(source) {
  const preview = $('#image-preview');
  preview.innerHTML = source
    ? `<img src="${escapeHtml(source)}" alt="Product image preview">`
    : '<span>No image</span>';
}

function resetProductForm() {
  $('#product-form').reset();
  $('#product-id').value = '';
  $('#product-sort').value = String(catalogue.length + 1);
  $('#product-available').checked = true;
  $('#product-published').checked = true;
  $('#product-form-title').textContent = 'Add product';
  $('#save-product').textContent = 'Save product';
  editingImage = '';
  previewImage('');
  message($('#product-message'), '');
}

function fillProductForm(product) {
  $('#product-id').value = product.id;
  $('#product-title').value = product.title || '';
  $('#product-subtitle').value = product.subtitle || '';
  $('#product-type').value = product.type || 'Treatment';
  $('#product-price').value = product.price ?? '';
  $('#product-sort').value = product.sortOrder ?? 0;
  $('#product-badge').value = product.badge || '';
  $('#product-number').value = product.number || '';
  $('#product-slug').value = product.slug || '';
  $('#product-image-url').value = product.image?.startsWith('data:') ? '' : (product.image || '');
  $('#product-alt').value = product.alt || '';
  $('#product-available').checked = product.available !== false;
  $('#product-published').checked = product.published === true;
  $('#product-form-title').textContent = 'Edit product';
  $('#save-product').textContent = 'Update product';
  editingImage = product.image || '';
  previewImage(editingImage);
  $('#product-form').scrollIntoView({ behavior: 'smooth', block: 'start' });
}

function renderCatalogue() {
  const list = $('#admin-products');
  const publishedCount = catalogue.filter(product => product.published).length;
  $('#catalogue-summary').textContent = `${catalogue.length} product${catalogue.length === 1 ? '' : 's'} · ${publishedCount} published`;
  if (!catalogue.length) {
    list.innerHTML = '<div class="empty-card">No managed products yet. Import the current storefront products or add your first product.</div>';
    return;
  }

  list.innerHTML = catalogue.map(product => `
    <article class="admin-product">
      ${product.image
        ? `<img src="${escapeHtml(product.image)}" alt="">`
        : '<div class="product-image-placeholder" aria-hidden="true">H</div>'}
      <div>
        <h3>${escapeHtml(product.title)}</h3>
        <p>${escapeHtml(product.type)} · ${money(product.price)} · ${escapeHtml(product.subtitle)}</p>
        <div class="status-row">
          <span class="pill ${product.published ? 'live' : ''}">${product.published ? 'Published' : 'Draft'}</span>
          <span class="pill ${product.available === false ? 'sold' : ''}">${product.available === false ? 'Sold out' : 'Available'}</span>
          <span class="pill">${Number.isSafeInteger(product.stockQuantity) ? `${product.stockQuantity} available · ${Number(product.reservedQuantity) || 0} reserved` : 'Physical stock count required'}</span>
        </div>
      </div>
      <div class="product-actions">
        <button type="button" data-edit-product="${escapeHtml(product.id)}">Edit</button>
        <button type="button" data-count-stock="${escapeHtml(product.id)}">Count stock</button>
        <button class="delete-product" type="button" data-delete-product="${escapeHtml(product.id)}">Delete</button>
      </div>
    </article>`).join('');
}

async function compressImage(file) {
  if (!file) return '';
  if (file.size > 10 * 1024 * 1024) throw new Error('Choose an image smaller than 10MB.');
  const bitmap = await createImageBitmap(file);
  const maximum = 1400;
  const scale = Math.min(1, maximum / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  const context = canvas.getContext('2d', { alpha: false });
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();

  const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/webp', .84));
  if (!blob) throw new Error('This image could not be processed.');
  if (blob.size > 720 * 1024) throw new Error('The processed image is still too large. Use a smaller source image.');
  return await new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(new Error('This image could not be read.'));
    reader.readAsDataURL(blob);
  });
}

async function saveProduct(event) {
  event.preventDefault();
  const saveButton = $('#save-product');
  const productMessage = $('#product-message');
  saveButton.disabled = true;
  message(productMessage, 'Saving product…');

  try {
    const title = $('#product-title').value.trim();
    const slug = slugify($('#product-slug').value || title);
    const existingId = $('#product-id').value;
    const id = existingId || `${slug}-${Date.now().toString(36)}`;
    const selectedFile = $('#product-image-file').files[0];
    const enteredImage = $('#product-image-url').value.trim();
    const image = selectedFile ? await compressImage(selectedFile) : (enteredImage || editingImage);
    if (!image) throw new Error('Add a product image or image URL.');

    const product = {
      variantId: catalogue.find(item => item.id === id)?.variantId || `${id}-default`,
      slug,
      title,
      subtitle: $('#product-subtitle').value.trim(),
      type: $('#product-type').value,
      price: Number($('#product-price').value),
      sortOrder: Number($('#product-sort').value) || 0,
      badge: $('#product-badge').value.trim(),
      number: $('#product-number').value.trim(),
      image,
      alt: $('#product-alt').value.trim(),
      available: $('#product-available').checked,
      published: $('#product-published').checked,
      updatedAt: serverTimestamp()
    };
    if (!existingId) {
      product.stockQuantity = null;
      product.reservedQuantity = 0;
      product.createdAt = serverTimestamp();
    }
    await setDoc(doc(database, 'products', id), product, { merge: true });
    message(productMessage, existingId ? 'Product updated.' : 'Product added to Halo.', 'success');
    setTimeout(resetProductForm, 650);
  } catch (error) {
    message(productMessage, error.message || 'Product could not be saved.', 'error');
  } finally {
    saveButton.disabled = false;
  }
}

async function importStarterProducts() {
  const button = $('#import-products');
  button.disabled = true;
  button.textContent = 'Importing…';
  try {
    const batch = writeBatch(database);
    starterProducts.forEach(product => {
      const { id, ...data } = product;
      const inventoryDefaults = catalogue.some(existing => existing.id === id)
        ? {} : { stockQuantity: null, reservedQuantity: 0 };
      batch.set(doc(database, 'products', id), {
        ...data,
        ...inventoryDefaults,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp()
      }, { merge: true });
    });
    await batch.commit();
  } catch (error) {
    message($('#product-message'), error.message || 'Products could not be imported.', 'error');
  } finally {
    button.disabled = false;
    button.textContent = 'Import current products';
  }
}

async function removeProduct(id) {
  const product = catalogue.find(item => item.id === id);
  if (!product || !window.confirm(`Delete ${product.title}? This cannot be undone.`)) return;
  try {
    await deleteDoc(doc(database, 'products', id));
    if ($('#product-id').value === id) resetProductForm();
  } catch (error) {
    message($('#product-message'), error.message || 'Product could not be deleted.', 'error');
  }
}

function watchProducts() {
  unsubscribeProducts?.();
  unsubscribeProducts = onSnapshot(collection(database, 'products'), snapshot => {
    catalogue = snapshot.docs.map(productDocument => ({ id: productDocument.id, ...productDocument.data() }))
      .sort((a, b) => (Number(a.sortOrder) || 0) - (Number(b.sortOrder) || 0) || String(a.title).localeCompare(String(b.title)));
    renderCatalogue();
  }, error => {
    $('#catalogue-summary').textContent = 'Catalogue could not be loaded.';
    message($('#product-message'), error.message || 'Catalogue access failed.', 'error');
  });
}

function orderActions(order) {
  const actions = [];
  const paid = order.paymentStatus === 'paid' || order.paymentStatus === 'partially_refunded';
  if (order.status === 'paid' && order.paymentStatus === 'paid') actions.push('processing');
  if (order.status === 'processing' && paid) actions.push('dispatched');
  if (order.status === 'dispatched') actions.push('delivered');
  if (['abandoned', 'refunded'].includes(order.paymentStatus) && ['pending_payment', 'paid', 'processing'].includes(order.status)) actions.push('cancelled');
  return `${actions.length ? `<button type="button" data-order-status="${escapeHtml(order.id)}">Update status</button>` : ''}${paid && !['cancelled', 'pending_payment'].includes(order.status) ? `<button type="button" data-order-refund="${escapeHtml(order.id)}" data-payment-provider="${escapeHtml(order.paymentProvider || 'stripe')}" data-refunded-pence="${Number(order.refundedPence) || 0}">Refund</button>` : ''}`;
}

function renderOrderHistory(history = []) {
  if (!history.length) return '';
  const rows = history.map(item => {
    const transition = item.from && item.to ? `${item.from} → ${item.to}` : item.type || 'Order event';
    const actor = item.actorEmail || 'Stripe/system';
    return `<p>${escapeHtml(transition)}<br>${escapeHtml(item.reason || '')}<br><small>${escapeHtml(actor)} · ${escapeHtml(item.at || 'time unavailable')}</small></p>`;
  }).join('');
  return `<details><summary>Order history</summary>${rows}</details>`;
}

function renderShippingDetails(details) {
  if (!details) return '';
  const lines = [details.name, details.line1, details.line2, details.city, details.region, details.postcode, details.country];
  return `<details><summary>Delivery address</summary>${lines.filter(Boolean).map(escapeHtml).join('<br>')}</details>`;
}

async function loadFinancialReport() {
  const notice = $('#finance-notice');
  notice.textContent = 'Loading HALO-only transactions from the shared Rothcross Stripe account…';
  try {
    const user = auth.currentUser;
    const headers = await getProtectedRequestHeaders(user);
    const response = await fetch('/api/adminFinancialReport', { headers, cache: 'no-store' });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(result.message || `Request failed (${response.status})`);
    if (auth.currentUser !== user) return;
    $('#finance-account').textContent = `Rothcross Stripe account ${result.stripeAccountId} · HALO only · GBP`;
    $('#finance-totals').innerHTML = [
      ['Gross', result.totals.grossPence], ['Processor fees', result.totals.feePence], ['Net', result.totals.netPence]
    ].map(([label, value]) => `<span class="pill">${label}: ${money(Number(value) / 100)}</span>`).join('');
    const entries = result.entries || [];
    $('#finance-entries').innerHTML = entries.length
      ? entries.map(entry => {
        const issue = entry.reconciliationExceptionCode
          ? `${escapeHtml(entry.reconciliationExceptionCode)} · ${Number(entry.reconciliationAttemptCount) || 0} attempts` : '—';
        return `<tr><td>${escapeHtml(entry.sourceType)} · ${escapeHtml(entry.sourceId)}</td><td>${escapeHtml(entry.orderId)}</td><td>${money(Number(entry.grossPence) / 100)}</td><td>${entry.feePence === null ? '—' : money(Number(entry.feePence) / 100)}</td><td>${entry.netPence === null ? '—' : money(Number(entry.netPence) / 100)}</td><td>${escapeHtml(entry.reconciliationStatus)}</td><td>${issue}</td></tr>`;
      }).join('')
      : '<tr><td colspan="7" class="empty">No HALO Stripe transactions found.</td></tr>';
    $('#reconcile-finance').hidden = Number(result.pendingCount) === 0 && result.complete === true;
    notice.textContent = `${result.reconciledCount} reconciled entries · ${result.pendingCount} pending balance transactions. ${result.complete ? 'Totals include all scanned HALO entries.' : `Only the first ${Number(result.scannedCount) || 0} ledger records were scanned; totals are incomplete.`} Reconciled totals exclude pending entries.`;
  } catch (error) {
    notice.textContent = error.message || 'HALO financial reconciliation could not be loaded.';
  }
}

async function loadRothSettlements() {
  const notice = $('#roth-settlement-notice');
  notice.textContent = 'Loading HALO merchant settlements from ROTH…';
  try {
    const user = auth.currentUser;
    const headers = await getProtectedRequestHeaders(user);
    const response = await fetch('/api/rothSettlements', { headers, cache: 'no-store' });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(result.message || `Request failed (${response.status})`);
    if (auth.currentUser !== user) return;
    const entries = result.items || [];
    $('#roth-settlement-rows').innerHTML = entries.length ? entries.map(item => `<tr>
      <td>${escapeHtml(item.id)}</td><td>${escapeHtml(item.issuingEntityId || item.businessId)}</td>
      <td>${escapeHtml(item.funding)}</td><td>${item.amountPence === null ? '—' : money(Number(item.amountPence) / 100)}</td>
      <td>${escapeHtml(item.status)}</td><td>${escapeHtml(item.reservationId)}</td></tr>`).join('')
      : '<tr><td colspan="6" class="empty">No HALO ROTH settlement entries were returned.</td></tr>';
    const counterparties = Object.entries(result.netByCounterparty || {}).map(([name, amount]) => `${name}: ${money(Number(amount) / 100)}`);
    notice.textContent = counterparties.length ? `ROTH net by counterparty: ${counterparties.join(' · ')}` : 'No unsettled HALO counterparties were reported by ROTH.';
  } catch (error) {
    notice.textContent = error.message || 'ROTH settlement activity could not be loaded.';
  }
}

async function loadOrders() {
  const tbody = $('#orders');
  const notice = $('#admin-notice');
  if (!deliveryConfig.adminOrdersEndpoint) return;
  notice.textContent = 'Loading Halo delivery data…';
  try {
    const user = auth.currentUser;
    const headers = await getProtectedRequestHeaders(user);
    const response = await fetch(deliveryConfig.adminOrdersEndpoint, { headers, cache: 'no-store' });
    if (!response.ok) throw new Error(`Request failed (${response.status})`);
    const { orders = [] } = await response.json();
    if (auth.currentUser !== user) return;
    tbody.innerHTML = orders.length ? orders.map(order => `<tr>
      <td>${escapeHtml(order.id)}</td>
      <td>${(order.items || []).map(item => `${escapeHtml(item.title)} × ${Number(item.quantity) || 0}`).join('<br>')}</td>
      <td>${money(Number(order.totalPence) / 100)}${order.refundedPence ? `<br><small>${money(Number(order.refundedPence) / 100)} refunded</small>` : ''}</td>
      <td><span class="status">${escapeHtml(order.status || 'pending')}</span></td>
      <td>${escapeHtml(order.paymentStatus || 'pending')}</td>
      <td>${order.trackingUrl ? `<a href="${escapeHtml(order.trackingUrl)}" target="_blank" rel="noopener">Track ↗</a><br>` : ''}
        ${renderShippingDetails(order.shippingDetails)}
        ${renderOrderHistory(order.statusHistory)}
        ${orderActions(order)}</td>
    </tr>`).join('') : '<tr><td colspan="6" class="empty">No orders found.</td></tr>';
    notice.textContent = `${orders.length} Halo order${orders.length === 1 ? '' : 's'} loaded.`;
  } catch (_) {
    notice.textContent = 'Halo delivery data could not be loaded.';
  }
}

onAuthStateChanged(auth, async user => {
  const allowed = isAllowedAdmin(user);
  $('#login-panel').hidden = allowed;
  $('#admin-app').hidden = !allowed;
  $('#sign-out').hidden = !allowed;
  $('#admin-user').textContent = allowed ? user.email : 'Admin';
  if (allowed) {
    $('#account-email').textContent = user.email;
    message($('#login-message'), '');
    const hasAuthenticator = multiFactor(user).enrolledFactors.some(
      factor => factor.factorId === TotpMultiFactorGenerator.FACTOR_ID
    );
    $('#admin-mfa-gate').hidden = hasAuthenticator;
    $$('.admin-tab').forEach(tab => {
      tab.hidden = permanentlyHiddenAdminTabs.has(tab) || (!hasAuthenticator && tab.dataset.adminTab !== 'account');
    });
    if (!hasAuthenticator) {
      unsubscribeProducts?.();
      $('#admin-products').replaceChildren();
      $('#catalogue-summary').textContent = 'Complete authenticator setup to access the HALO catalogue.';
      $('#orders').replaceChildren();
      switchTab('account');
      return;
    }
    switchTab('products');
    watchProducts();
    loadOrders();
    loadFinancialReport();
    return;
  }
  $('#admin-mfa-gate').hidden = true;
  $$('.admin-tab').forEach(tab => { tab.hidden = permanentlyHiddenAdminTabs.has(tab); });
  unsubscribeProducts?.();
  $('#orders').replaceChildren();
  if (user) {
    message($('#login-message'), 'This Google account is not authorised for Halo Admin.', 'error');
    await signOut(auth);
  }
});

$('#password-form').addEventListener('submit', async event => {
  event.preventDefault();
  const user = auth.currentUser;
  const password = $('#new-password').value;
  const confirmation = $('#confirm-password').value;
  const button = $('#save-password');
  const passwordMessage = $('#password-message');

  if (!isAllowedAdmin(user)) {
    message(passwordMessage, 'Sign in with the authorised Halo administrator account first.', 'error');
    return;
  }
  if (password !== confirmation) {
    message(passwordMessage, 'The two passwords do not match.', 'error');
    return;
  }
  if (!/(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z0-9]).{12,}/.test(password)) {
    message(passwordMessage, 'Use at least 12 characters with uppercase, lowercase, a number and a symbol.', 'error');
    return;
  }

  button.disabled = true;
  message(passwordMessage, 'Securing your new password…');
  try {
    const hasPasswordProvider = user.providerData.some(providerData => providerData.providerId === 'password');
    if (hasPasswordProvider) {
      await updatePassword(user, password);
    } else {
      await linkWithCredential(user, EmailAuthProvider.credential(user.email, password));
    }
    event.currentTarget.reset();
    message(passwordMessage, 'Password saved. You can now sign in with email and password.', 'success');
  } catch (error) {
    const needsRecentLogin = error.code === 'auth/requires-recent-login';
    message(
      passwordMessage,
      needsRecentLogin
        ? 'For security, sign out and sign in with Google again, then set the password immediately.'
        : (error.message || 'The password could not be changed.'),
      'error'
    );
  } finally {
    button.disabled = false;
  }
});

$('#google-sign-in').addEventListener('click', async () => {
  const button = $('#google-sign-in');
  button.disabled = true;
  message($('#login-message'), 'Opening secure Google sign-in…');
  try {
    await completeAdminSignIn(() => signInWithPopup(auth, provider));
  } catch (error) {
    const needsSetup = ['auth/operation-not-allowed', 'auth/configuration-not-found'].includes(error.code);
    message(
      $('#login-message'),
      needsSetup
        ? 'Google sign-in is not available for this Halo admin account. Ask the HALO owner to restore Google sign-in access.'
        : (error.message === 'Authenticator sign-in was cancelled.'
          ? error.message
          : (error.message || 'Sign-in was not completed.')),
      'error'
    );
  } finally {
    button.disabled = false;
  }
});

$('#email-sign-in-form').addEventListener('submit', async event => {
  event.preventDefault();
  const button = $('#email-sign-in');
  const email = $('#admin-email').value.trim().toLowerCase();
  const password = $('#admin-password').value;
  button.disabled = true;
  message($('#login-message'), 'Signing in securely…');
  try {
    await completeAdminSignIn(() => signInWithEmailAndPassword(auth, email, password));
    $('#admin-password').value = '';
  } catch (error) {
    const friendlyMessage = error.message === 'Authenticator sign-in was cancelled.'
      ? error.message
      : (error.message === 'No supported authenticator is enrolled.'
        ? 'This administrator account needs a supported authenticator factor. Contact the HALO owner.'
      : (error.code === 'auth/too-many-requests'
          ? 'Too many attempts. Wait a moment before trying again.'
          : 'The email or password was not recognised.'));
    message($('#login-message'), friendlyMessage, 'error');
  } finally {
    button.disabled = false;
  }
});

async function completeAdminSignIn(signIn) {
  try {
    return await signIn();
  } catch (error) {
    if (error.code !== 'auth/multi-factor-auth-required') throw error;
    const resolver = getMultiFactorResolver(auth, error);
    const hint = resolver.hints.find(factor => factor.factorId === TotpMultiFactorGenerator.FACTOR_ID);
    if (!hint) throw new Error('No supported authenticator is enrolled.');
    return await new Promise((resolve, reject) => {
      pendingMfaSignIn = { resolver, hint, resolve, reject };
      $('#email-sign-in').disabled = true;
      $('#google-sign-in').disabled = true;
      $('#mfa-challenge-form').hidden = false;
      $('#mfa-challenge-code').value = '';
      message($('#mfa-challenge-message'), 'Authenticator verification is required.');
      $('#mfa-challenge-code').focus();
    });
  }
}

$('#enrol-authenticator').addEventListener('click', async event => {
  const button = event.currentTarget;
  const feedback = $('#authenticator-message');
  const user = auth.currentUser;
  if (!isAllowedAdmin(user)) return;
  button.disabled = true;
  try {
    const session = await multiFactor(user).getSession();
    authenticatorEnrollmentSecret = await TotpMultiFactorGenerator.generateSecret(session);
    $('#authenticator-secret').textContent = authenticatorEnrollmentSecret.secretKey;
    $('#authenticator-setup').hidden = false;
    $('#authenticator-code').value = '';
    message(feedback, 'Setup key created. Confirm a current code to finish enrollment.');
    $('#authenticator-code').focus();
  } catch (_) {
    message(feedback, 'Authenticator setup did not finish. Sign in again and check that staging supports MFA.', 'error');
  } finally {
    button.disabled = Boolean(authenticatorEnrollmentSecret);
  }
});

$('#authenticator-form').addEventListener('submit', async event => {
  event.preventDefault();
  const user = auth.currentUser;
  const code = $('#authenticator-code').value.trim();
  const button = $('#authenticator-confirm');
  const feedback = $('#authenticator-message');
  if (!isAllowedAdmin(user) || !authenticatorEnrollmentSecret) {
    message(feedback, 'Start authenticator setup again with the authorised administrator account.', 'error');
    return;
  }
  if (!/^\d{6}$/.test(code)) {
    message(feedback, 'Enter the current six-digit authenticator code.', 'error');
    return;
  }
  button.disabled = true;
  let enrollmentComplete = false;
  try {
    await multiFactor(user).enroll(
      TotpMultiFactorGenerator.assertionForEnrollment(authenticatorEnrollmentSecret, code),
      'HALO admin'
    );
    enrollmentComplete = true;
    authenticatorEnrollmentSecret = null;
    $('#enrol-authenticator').disabled = false;
    $('#authenticator-secret').textContent = '';
    $('#authenticator-code').value = '';
    $('#authenticator-setup').hidden = true;
    await signOut(auth);
    message($('#login-message'), 'Authenticator enrolled. Sign in again and verify with your code.', 'success');
  } catch (error) {
    const text = enrollmentComplete
      ? 'Authenticator enrollment is complete. Sign out, then sign in with the new code.'
      : (error.code === 'auth/requires-recent-login'
        ? 'For security, sign out and sign in again before starting authenticator setup.'
        : 'Authenticator enrollment was not confirmed. Check the code and try again.');
    message(feedback, text, enrollmentComplete ? '' : 'error');
  } finally {
    button.disabled = false;
  }
});

$('#authenticator-cancel').addEventListener('click', () => {
  authenticatorEnrollmentSecret = null;
  $('#enrol-authenticator').disabled = false;
  $('#authenticator-secret').textContent = '';
  $('#authenticator-code').value = '';
  $('#authenticator-setup').hidden = true;
  message($('#authenticator-message'), 'Authenticator setup cancelled.');
});

$('#mfa-challenge-form').addEventListener('submit', async event => {
  event.preventDefault();
  const pending = pendingMfaSignIn;
  const code = $('#mfa-challenge-code').value.trim();
  const button = $('#mfa-challenge-submit');
  if (!pending) {
    $('#mfa-challenge-form').hidden = true;
    message($('#login-message'), 'Start sign-in again to request a new authenticator challenge.', 'error');
    return;
  }
  if (!/^\d{6}$/.test(code)) {
    message($('#mfa-challenge-message'), 'Enter the current six-digit authenticator code.', 'error');
    return;
  }
  button.disabled = true;
  try {
    const user = await pending.resolver.resolveSignIn(
      TotpMultiFactorGenerator.assertionForSignIn(pending.hint.uid, code)
    );
    if (pendingMfaSignIn === pending) pendingMfaSignIn = null;
    $('#mfa-challenge-form').hidden = true;
    $('#mfa-challenge-code').value = '';
    $('#email-sign-in').disabled = false;
    $('#google-sign-in').disabled = false;
    pending.resolve(user);
  } catch (_) {
    message($('#mfa-challenge-message'), 'That code was not accepted. Check the time on your authenticator and try again.', 'error');
    $('#mfa-challenge-code').select();
  } finally {
    button.disabled = false;
  }
});

$('#mfa-challenge-cancel').addEventListener('click', () => {
  const pending = pendingMfaSignIn;
  pendingMfaSignIn = null;
  $('#mfa-challenge-form').hidden = true;
  $('#mfa-challenge-code').value = '';
  $('#email-sign-in').disabled = false;
  $('#google-sign-in').disabled = false;
  message($('#mfa-challenge-message'), '');
  pending?.reject(new Error('Authenticator sign-in was cancelled.'));
});

$('#password-reset').addEventListener('click', async () => {
  const button = $('#password-reset');
  const email = $('#admin-email').value.trim().toLowerCase();
  if (!allowedAdminEmails.includes(email)) {
    message($('#login-message'), 'Enter the authorised Halo administrator email first.', 'error');
    return;
  }
  button.disabled = true;
  message($('#login-message'), 'Sending a secure password setup email…');
  try {
    await sendPasswordResetEmail(auth, email);
    message($('#login-message'), 'Password reset email sent. For a Google-only account, sign in with Google and add password sign-in from Account.', 'success');
  } catch (error) {
    message($('#login-message'), 'The password email could not be sent. Use Google sign-in or try again shortly.', 'error');
  } finally {
    button.disabled = false;
  }
});

$('#sign-out').addEventListener('click', () => signOut(auth));
$('#product-form').addEventListener('submit', saveProduct);
$('#reset-product').addEventListener('click', resetProductForm);
$('#import-products').addEventListener('click', importStarterProducts);
$('#refresh').addEventListener('click', loadOrders);
$('#refresh-finance').addEventListener('click', () => {
  financialReconciliationCursor = null;
  loadFinancialReport();
});
$('#reconcile-finance').addEventListener('click', async () => {
  const button = $('#reconcile-finance');
  const notice = $('#finance-notice');
  const user = auth.currentUser;
  if (!user) {
    notice.textContent = 'Sign in again to reconcile HALO financial entries.';
    return;
  }
  button.disabled = true;
  notice.textContent = 'Checking pending HALO Stripe balance transactions…';
  try {
    const headers = await getProtectedRequestHeaders(user, { 'Content-Type': 'application/json' });
    const response = await fetch('/api/adminReconcilePendingFinancialEntries', {
      method: 'POST', headers,
      body: JSON.stringify({ limit: 10, ...(financialReconciliationCursor ? { cursor: financialReconciliationCursor } : {}) }),
      cache: 'no-store'
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(result.message || `Request failed (${response.status})`);
    if (auth.currentUser !== user) return;
    financialReconciliationCursor = result.nextCursor || null;
    const outcome = `${result.reconciledCount} updated; ${result.unresolvedCount} still waiting for Stripe; ${result.deferredCount} could not be reconciled.`;
    await loadFinancialReport();
    if (result.hasMore) notice.textContent += ` More pending entries remain; run Resolve pending again. ${outcome}`;
    else notice.textContent += ` ${outcome}`;
  } catch (error) {
    notice.textContent = error.message || 'Pending HALO financial entries could not be reconciled.';
  } finally {
    button.disabled = false;
  }
});
$('#refresh-roth-settlements').addEventListener('click', loadRothSettlements);
$('#roth-reward-form').addEventListener('submit', async event => {
  event.preventDefault();
  const button = $('#roth-reward-submit');
  const feedback = $('#roth-reward-message');
  const user = auth.currentUser;
  if (!user) return message(feedback, 'Sign in again before issuing a reward.', 'error');
  const reference = $('#roth-reward-reference').value.trim();
  const payload = {
    handle: $('#roth-reward-handle').value.trim(),
    amountPence: Number($('#roth-reward-amount').value),
    campaignId: $('#roth-reward-campaign').value.trim(),
    reason: $('#roth-reward-reason').value.trim()
  };
  button.disabled = true;
  message(feedback, 'Submitting the HALO reward to the central ROTH ledger…');
  try {
    const headers = await getProtectedRequestHeaders(user, { 'Content-Type': 'application/json', 'Idempotency-Key': reference });
    const response = await fetch('/api/rothIssueReward', { method: 'POST', headers, body: JSON.stringify(payload), cache: 'no-store' });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(result.message || `ROTH did not accept the reward (${response.status}).`);
    message(feedback, `Reward issued through ROTH.${result.journalId ? ` Journal ${result.journalId}.` : ''} Keep this reference for audit: ${reference}.`, 'success');
  } catch (error) {
    message(feedback, error.message || 'The reward was not confirmed by ROTH. Retry with the same reference.', 'error');
  } finally {
    button.disabled = false;
  }
});
$('#orders').addEventListener('click', async event => {
  const statusButton = event.target.closest('[data-order-status]');
  const refundButton = event.target.closest('[data-order-refund]');
  const orderId = statusButton?.dataset.orderStatus || refundButton?.dataset.orderRefund;
  if (!orderId) return;
  if (!auth.currentUser) return message($('#admin-notice'), 'Sign in again to continue.', 'error');
  try {
    if (statusButton) {
      const status = window.prompt('Next status: processing, dispatched, delivered or cancelled');
      if (!status) return;
      const reason = window.prompt('Reason for this status change');
      if (!reason) return;
      const trackingUrl = status === 'dispatched' ? window.prompt('Secure tracking URL') : undefined;
      const headers = await getProtectedRequestHeaders(auth.currentUser, { 'Content-Type': 'application/json' });
      const response = await fetch('/api/updateHaloOrder', { method: 'POST', headers, body: JSON.stringify({ orderId, status, reason, trackingUrl }) });
      if (!response.ok) throw new Error((await response.json()).message || 'Order status could not be changed.');
    } else {
      const amount = window.prompt('Refund amount in pounds (for example 12.50)');
      if (amount === null) return;
      const amountPence = Math.round(Number(amount) * 100);
      const reason = window.prompt('Reason for this refund');
      if (!Number.isSafeInteger(amountPence) || amountPence < 1 || !reason) throw new Error('Enter a positive refund amount and reason.');
      const refundedPence = Number(refundButton.dataset.refundedPence) || 0;
      const requestKey = getRefundRequestKey(orderId, refundedPence);
      const headers = await getProtectedRequestHeaders(auth.currentUser, { 'Content-Type': 'application/json', 'Idempotency-Key': requestKey });
      const refundEndpoint = refundButton.dataset.paymentProvider === 'roth' ? '/api/requestHaloRothRefund' : '/api/requestHaloRefund';
      const response = await fetch(refundEndpoint, { method: 'POST', headers, body: JSON.stringify({ orderId, amountPence, reason }) });
      if (!response.ok) throw new Error((await response.json()).message || 'Refund could not be requested.');
    }
    await loadOrders();
  } catch (error) {
    message($('#admin-notice'), error.message || 'Order action could not be completed.', 'error');
  }
});
$('#product-image-url').addEventListener('input', event => previewImage(event.target.value.trim() || editingImage));
$('#product-image-file').addEventListener('change', event => {
  const file = event.target.files[0];
  if (!file) return previewImage($('#product-image-url').value.trim() || editingImage);
  const temporaryUrl = URL.createObjectURL(file);
  previewImage(temporaryUrl);
});
$('#admin-products').addEventListener('click', event => {
  const editButton = event.target.closest('[data-edit-product]');
  const deleteButton = event.target.closest('[data-delete-product]');
  if (editButton) fillProductForm(catalogue.find(product => product.id === editButton.dataset.editProduct));
  if (deleteButton) removeProduct(deleteButton.dataset.deleteProduct);
});

$('#admin-products').addEventListener('click', async event => {
  const button = event.target.closest('[data-count-stock]');
  if (!button) return;
  const product = catalogue.find(item => item.id === button.dataset.countStock);
  if (!product) return;
  const count = window.prompt(`Enter the physically counted units of ${product.title} on hand. This includes any units reserved by open checkouts.`);
  if (count === null) return;
  const physicalCount = Number(count);
  const reason = window.prompt('Record the stocktake source or reason (for example, warehouse count and date).');
  if (!Number.isSafeInteger(physicalCount) || physicalCount < 0 || !reason?.trim()) {
    return message($('#product-message'), 'Enter a whole non-negative stock count and a stocktake reason.', 'error');
  }
  try {
    const headers = await getProtectedRequestHeaders(auth.currentUser, { 'Content-Type': 'application/json', 'Idempotency-Key': crypto.randomUUID() });
    const response = await fetch(deliveryConfig.stockCountEndpoint || '/api/setHaloStockCount', {
      method: 'POST', headers,
      body: JSON.stringify({ productId: product.id, physicalCount, reason: reason.trim() })
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(result.message || 'Stock count could not be saved.');
    message($('#product-message'), `Stock count saved: ${physicalCount} on hand, ${result.availableQuantity} available and ${result.reservedQuantity} reserved.`, 'success');
  } catch (error) {
    message($('#product-message'), error.message || 'Stock count could not be saved.', 'error');
  }
});
$$('.admin-tab').forEach(button => {
  button.addEventListener('click', () => switchTab(button.dataset.adminTab));
  button.addEventListener('keydown', event => {
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
    const tabs = $$('.admin-tab').filter(tab => !tab.hidden);
    const currentIndex = tabs.indexOf(button);
    const nextIndex = event.key === 'Home' ? 0
      : event.key === 'End' ? tabs.length - 1
        : (currentIndex + (event.key === 'ArrowRight' ? 1 : -1) + tabs.length) % tabs.length;
    const next = tabs[nextIndex];
    if (!next) return;
    event.preventDefault();
    switchTab(next.dataset.adminTab);
    next.focus();
  });
});

resetProductForm();
