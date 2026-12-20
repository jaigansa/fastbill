
// Icons are defined here so browser-side rendering (stock action buttons,
// cart weight badge) can use them. Server-side SVG constants are injected
// as JSON string literals at build/serve time.
const ICON_SCALE = "<svg aria-hidden=\"true\" xmlns=\"http://www.w3.org/2000/svg\" width=\"20\" height=\"20\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><path d=\"M12 3v18\"></path><path d=\"m19 8 3 8a5 5 0 0 1-6 0zV7\"></path><path d=\"M3 7h1a17 17 0 0 0 8-2 17 17 0 0 0 8 2h1\"></path><path d=\"m5 8 3 8a5 5 0 0 1-6 0zV7\"></path><path d=\"M7 21h10\"></path></svg>";
const ICON_TAG = "<svg aria-hidden=\"true\" xmlns=\"http://www.w3.org/2000/svg\" width=\"20\" height=\"20\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><path d=\"M12.586 2.586A2 2 0 0 0 11.172 2H4a2 2 0 0 0-2 2v7.172a2 2 0 0 0 .586 1.414l8.704 8.704a2.426 2.426 0 0 0 3.42 0l6.58-6.58a2.426 2.426 0 0 0 0-3.42z\"></path><circle cx=\"7.5\" cy=\"7.5\" r=\".5\" fill=\"currentColor\"></circle></svg>";
const ICON_PACKAGE = "<svg aria-hidden=\"true\" xmlns=\"http://www.w3.org/2000/svg\" width=\"20\" height=\"20\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><path d=\"M11 21.73a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73z\"></path><path d=\"M12 22V12\"></path><polyline points=\"3.29 7 12 12 20.71 7\"></polyline><path d=\"m7.5 4.27 9 5.15\"></path></svg>";
const ICON_MORE = "<svg aria-hidden=\"true\" xmlns=\"http://www.w3.org/2000/svg\" width=\"20\" height=\"20\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><circle cx=\"12\" cy=\"12\" r=\"1\"></circle><circle cx=\"12\" cy=\"5\" r=\"1\"></circle><circle cx=\"12\" cy=\"19\" r=\"1\"></circle></svg>";
const ICON_CLOSE = "<svg aria-hidden=\"true\" xmlns=\"http://www.w3.org/2000/svg\" width=\"18\" height=\"18\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><path d=\"M18 6 6 18\"></path><path d=\"m6 6 12 12\"></path></svg>";
const ICON_EDIT = "<svg aria-hidden=\"true\" xmlns=\"http://www.w3.org/2000/svg\" width=\"18\" height=\"18\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><path d=\"M12 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7\"></path><path d=\"M18.375 2.625a1 1 0 0 1 3 3l-9.013 9.014a2 2 0 0 1-.853.505l-2.873.84a.5.5 0 0 1-.62-.62l.84-2.873a2 2 0 0 1 .506-.852z\"></path></svg>";
const ICON_TRASH = "<svg aria-hidden=\"true\" xmlns=\"http://www.w3.org/2000/svg\" width=\"18\" height=\"18\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><path d=\"M3 6h18\"></path><path d=\"M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6\"></path><path d=\"M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2\"></path></svg>";
const ICON_BARCODE = "<svg aria-hidden=\"true\" xmlns=\"http://www.w3.org/2000/svg\" width=\"20\" height=\"20\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><path d=\"M3 5v14\"></path><path d=\"M8 5v14\"></path><path d=\"M12 5v14\"></path><path d=\"M17 5v14\"></path><path d=\"M21 5v14\"></path></svg>";

const $ = id => document.getElementById(id);
const on = (id, event, handler) => { const el = $(id); if (el) el[event] = handler; };
const esc = s => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');

const searchEl = $('search');
const itemsEl = $('items');
const customerSearchEl = $('customerSearch');
const customerClearBtn = $('customerClearBtn');
const customerDropdownEl = $('customerDropdown');
const customerComboEl = $('customerCombo');
const weighBtn = $('weighBtn');
const receiptWrapEl = $('receipt-wrap');
const receiptEl = $('receipt');
const creditBtn = $('creditBtn');
const cartCountEl = $('cart-count');
const subtotalEl = $('subtotal');
const cgstRowEl = $('cgst-row');
const cgstLabelEl = $('cgst-label');
const cgstAmtEl = $('cgst-amt');
const sgstRowEl = $('sgst-row');
const sgstLabelEl = $('sgst-label');
const sgstAmtEl = $('sgst-amt');
const discountRowEl = $('discount-row');
const discountAmtEl = $('discount-amt');
const roundOffRowEl = $('roundoff-row');
const roundOffAmtEl = $('roundoff-amt');
const grandTotalEl = $('grand-total');
const amountInWordsEl = $('amount-in-words');
const paidAmtEl = $('paid-amt');
const dueAmtEl = $('due-amt');
const scaleReadoutSpan = document.querySelector('#scale-readout span');
const gstSelect = $('gstSelect');

let cart = [];
let scaleWeight = null;
let selectedCustomerId = null;
let payments = [];
let discountType = null;
let discountValue = 0;
let gstEnabled = false;
let taxRatePercent = 18;
let taxName = 'GST';
let shopSettings = { shop_name: 'FastBill', currency: 'INR', receipt_header: '', receipt_footer: 'Thank you for visiting!', upi_id: '', receipt_width: 48 };
let searchReqSeq = 0;
let productGridLimit = 12;

// ---------- Toast Notifications ----------
function showToast(message, type = 'info') {
  const container = $('toast-container');
  if (!container) return;
  const el = document.createElement('div');
  el.className = 'toast ' + type;
  el.textContent = message;
  container.appendChild(el);
  setTimeout(() => { el.remove(); }, 3200);
}

// ---------- Accessible Modal System ----------
const modalBackdrop = $('modal-backdrop');
const modalTitle = $('modal-title');
const modalError = $('modal-error');
const modalForm = $('modal-form');
const modalFooter = $('modal-footer');
let lastFocusedEl = null;

function showModalError(msg) {
  modalError.textContent = msg;
  modalError.style.display = 'block';
  modalError.focus();
}

function clearModalError() {
  modalError.textContent = '';
  modalError.style.display = 'none';
}

let onModalCancelCb = null;

function closeModal() {
  modalBackdrop.style.display = 'none';
  const dlg = $('modal-dialog');
  if (dlg) dlg.classList.remove('wide');
  modalForm.innerHTML = '';
  modalFooter.innerHTML = '';
  clearModalError();
  if (onModalCancelCb) {
    const cb = onModalCancelCb;
    onModalCancelCb = null;
    cb();
  }
  if (lastFocusedEl && typeof lastFocusedEl.focus === 'function') {
    lastFocusedEl.focus();
  }
  lastFocusedEl = null;
}

function trapModalFocus(e) {
  if (!modalBackdrop || modalBackdrop.style.display !== 'flex' || e.key !== 'Tab') return;
  const dlg = $('modal-dialog');
  if (!dlg) return;
  const focusables = Array.from(dlg.querySelectorAll('button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'))
    .filter(el => !el.disabled && el.getAttribute('aria-hidden') !== 'true' && (el.offsetParent !== null || getComputedStyle(el).position === 'fixed'));
  if (focusables.length === 0) {
    e.preventDefault();
    dlg.setAttribute('tabindex', '-1');
    dlg.focus();
    return;
  }
  const first = focusables[0];
  const last = focusables[focusables.length - 1];
  const active = document.activeElement;
  if (e.shiftKey && (active === first || !dlg.contains(active))) {
    e.preventDefault();
    last.focus();
  } else if (!e.shiftKey && (active === last || !dlg.contains(active))) {
    e.preventDefault();
    first.focus();
  }
}

function openModal({ title, bodyHtml, submitLabel = 'Save', submitClass = 'primary', extraFooterHtml = '', onRender, onSubmit, onCancel }) {
  onModalCancelCb = onCancel || null;
  lastFocusedEl = document.activeElement;
  modalTitle.textContent = title;
  clearModalError();
  modalForm.innerHTML = bodyHtml;
  modalFooter.innerHTML = extraFooterHtml +
    '<button type="button" class="btn secondary" id="modal-cancel-btn">Cancel</button>' +
    '<button type="submit" form="modal-form" class="btn ' + submitClass + '" id="modal-submit-btn">' + esc(submitLabel) + '</button>';
  $('modal-cancel-btn').onclick = closeModal;
  modalForm.onsubmit = async (e) => {
    e.preventDefault();
    clearModalError();
    if (onSubmit) await onSubmit();
  };
  modalBackdrop.style.display = 'flex';
  if (onRender) onRender();
  const firstInput = modalForm.querySelector('input, select, button');
  if (firstInput) firstInput.focus();
}

on('modal-close-btn', 'onclick', closeModal);
modalBackdrop.addEventListener('click', (e) => {
  if (e.target === modalBackdrop) closeModal();
});

// ---------- Device state management ----------
const deviceState = {
  scale: { status: 'offline', weight: 0, selectedDevice: null },
  printer: { status: 'offline', selectedDevice: null },
  scanner: { status: 'offline', selectedDevice: null },
};

const statusColorMap = { offline: '#94a3b8', connected: '#34D399', busy: '#F87171' };

function updateDeviceIndicator(deviceKey) {
  const state = deviceState[deviceKey];
  const el = $(deviceKey + '-indicator');
  if (!state || !el) return;
  const textEl = el.querySelector('.dev-text');
  el.className = 'device-indicator ' + state.status;
  el.style.setProperty('--status-color', statusColorMap[state.status] || '#94a3b8');
  if (deviceKey === 'scale' && textEl) {
    textEl.textContent = state.status === 'connected' ? state.weight.toFixed(3) + ' kg' : '--.- kg';
  }
}

function setDeviceStatus(deviceKey, status, weight) {
  if (!deviceState[deviceKey]) return;
  deviceState[deviceKey].status = status;
  if (weight !== undefined) deviceState[deviceKey].weight = weight;
  updateDeviceIndicator(deviceKey);
}

document.querySelectorAll('.device-select').forEach(select => {
  select.addEventListener('change', async function() {
    const key = this.id.replace('-select', '');
    const state = deviceState[key];
    if (state) {
      state.selectedDevice = this.value === 'none' ? null : (this.value || null);
      state.status = state.selectedDevice ? 'connected' : 'offline';
      updateDeviceIndicator(key);
      if (key === 'printer') {
        try {
          await api('/api/printer', { method: 'POST', body: { printer_path: state.selectedDevice } });
          showToast(state.selectedDevice ? 'Printer set to ' + state.selectedDevice : 'Printer cleared (browser print)', 'info');
        } catch (e) {
          showToast('Failed to save printer: ' + e.message, 'error');
        }
      }
    }
    this.style.display = 'none';
  });
});

document.querySelectorAll('.device-indicator').forEach(indicator => {
  indicator.addEventListener('click', function(e) {
    if (e.target.tagName === 'SELECT') return;
    const select = $(this.id.replace('-indicator', '-select'));
    if (select) {
      const isVisible = select.style.display === 'block';
      document.querySelectorAll('.device-select').forEach(s => s.style.display = 'none');
      if (!isVisible) select.style.display = 'block';
    }
  });
});

document.addEventListener('click', function(e) {
  if (!e.target.closest('.device-indicator')) {
    document.querySelectorAll('.device-select').forEach(s => s.style.display = 'none');
  }
});

async function api(path, { method = 'GET', body } = {}) {
  const opts = { method, headers: { 'Content-Type': 'application/json' } };
  if (body) opts.body = JSON.stringify(body);
  const r = await fetch(path, opts);
  const text = await r.text();
  if (!r.ok) throw new Error(text || ('HTTP ' + r.status));
  return text ? JSON.parse(text) : null;
}

window.__customers = [];

function getSelectedCustomer() {
  if (!selectedCustomerId) return null;
  return (window.__customers || []).find(c => Number(c.id) === Number(selectedCustomerId)) || null;
}

function selectCustomer(c, opts = {}) {
  selectedCustomerId = c ? Number(c.id) : null;
  if (customerSearchEl) {
    customerSearchEl.value = c ? (c.name + (c.phone ? ' (' + c.phone + ')' : '')) : '';
    customerSearchEl.setAttribute('aria-expanded', 'false');
  }
  if (customerClearBtn) customerClearBtn.style.display = c ? 'inline-flex' : 'none';
  if (customerDropdownEl) customerDropdownEl.style.display = 'none';
  if (opts.syncDisplay !== false) pushCustomerDisplayContext();
}

function renderCustomerDropdown(queryText) {
  if (!customerDropdownEl) return;
  const q = (queryText || '').trim().toLowerCase();
  const list = (window.__customers || []).filter(c =>
    !q || (c.name || '').toLowerCase().includes(q) || (c.phone || '').includes(q)
  );
  let html = '<button type="button" class="combo-opt' + (!selectedCustomerId ? ' selected' : '') + '" data-cid=""><span>Walk-in Customer</span><span class="combo-opt-sub">Cash / General</span></button>';
  list.slice(0, 30).forEach(c => {
    const isSel = Number(selectedCustomerId) === Number(c.id);
    const balColor = c.credit_balance > 0 ? '#D97706' : '#059669';
    html += '<button type="button" class="combo-opt' + (isSel ? ' selected' : '') + '" data-cid="' + c.id + '">' +
      '<div style="min-width:0;overflow:hidden"><div style="font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">' + esc(c.name) + '</div>' +
      '<div class="combo-opt-sub">' + esc(c.phone || 'No phone') + '</div></div>' +
      '<span class="tnum" style="font-size:0.78rem;font-weight:700;color:' + balColor + ';flex:none">₹' + Number(c.credit_balance || 0).toFixed(2) + '</span>' +
    '</button>';
  });
  if (list.length > 30) {
    html += '<div style="padding:6px 10px;font-size:0.75rem;color:var(--color-muted-fg)">Showing 30 of ' + list.length + ' — type to narrow down</div>';
  }
  html += '<button type="button" class="combo-opt" data-cid="__new__" style="border-top:1px solid var(--color-border);margin-top:2px;color:var(--color-accent);font-weight:700"><span>+ Add New Customer…</span></button>';
  customerDropdownEl.innerHTML = html;
  customerDropdownEl.style.display = 'block';
  if (customerSearchEl) customerSearchEl.setAttribute('aria-expanded', 'true');
  customerDropdownEl.querySelectorAll('.combo-opt').forEach(btn => {
    btn.onclick = () => {
      const cid = btn.dataset.cid;
      if (cid === '__new__') {
        selectCustomer(getSelectedCustomer());
        openAddCustomerModal();
        return;
      }
      if (!cid) { selectCustomer(null); return; }
      const found = (window.__customers || []).find(c => Number(c.id) === Number(cid));
      selectCustomer(found || null);
    };
  });
}

async function loadCustomers() {
  try {
    const customers = await api('/api/customers');
    window.__customers = Array.isArray(customers) ? customers : [];
    const current = getSelectedCustomer();
    if (selectedCustomerId && !current) selectedCustomerId = null;
    if (customerSearchEl && document.activeElement !== customerSearchEl) {
      customerSearchEl.value = current ? (current.name + (current.phone ? ' (' + current.phone + ')' : '')) : '';
    }
    if (customerClearBtn) customerClearBtn.style.display = current ? 'inline-flex' : 'none';
  } catch (e) { console.error('load customers failed', e); }
}

function updateGstButton() {
  if (!gstSelect) return;
  gstSelect.setAttribute('data-active', gstEnabled ? 'true' : 'false');
  if (!gstEnabled) {
    gstSelect.value = 'off';
    return;
  }
  const val = String(taxRatePercent);
  if (!Array.from(gstSelect.options).some(o => o.value === val)) {
    const opt = document.createElement('option');
    opt.value = val;
    opt.textContent = taxName + ': ' + val + '%';
    gstSelect.appendChild(opt);
  }
  gstSelect.value = val;
}

on('gstSelect', 'onchange', async (e) => {
  const raw = e.target.value;
  const body = raw === 'off'
    ? { gst_enabled: false }
    : { gst_enabled: true, tax_rate_percent: Number(raw) };
  try {
    const res = await api('/api/config/gst', { method: 'POST', body });
    gstEnabled = Boolean(res.gst_enabled);
    if (res.tax_rate_percent !== undefined) taxRatePercent = Number(res.tax_rate_percent);
    if (res.tax_name) taxName = res.tax_name;
    updateGstButton();
    render();
    showToast(gstEnabled ? (taxName + ' enabled (' + taxRatePercent + '%)') : (taxName + ' disabled'), 'info');
  } catch (err) {
    showToast('Failed to update GST: ' + err.message, 'error');
  }
});

let pinConfigured = false;

function openShopSettingsModal(verifiedPin) {
  openModal({
    title: 'Brand & Print Header Settings',
    submitLabel: 'Save Settings',
    bodyHtml:
      '<div class="fld"><label for="msShopName">Brand / Shop Name <span class="req">*</span></label><input id="msShopName" value="' + esc(shopSettings.shop_name) + '" placeholder="e.g. Sri Lakshmi Stores" required></div>' +
      '<div class="fld"><label for="msHeader">Print Header (use | for new line)</label><input id="msHeader" value="' + esc(shopSettings.receipt_header) + '" placeholder="e.g. MG Road | Ph: 9876543210 | GSTIN: ..."></div>' +
      '<div class="fld"><label for="msFooter">Print Footer</label><input id="msFooter" value="' + esc(shopSettings.receipt_footer) + '" placeholder="Thank you for visiting!"></div>' +
      '<div class="fld"><label for="msReceiptWidth">Paper Width (Thermal Printer)</label>' +
        '<select id="msReceiptWidth">' +
          '<option value="48"' + (Number(shopSettings.receipt_width) === 48 ? ' selected' : '') + '>80mm (48 columns — Standard)</option>' +
          '<option value="42"' + (Number(shopSettings.receipt_width) === 42 ? ' selected' : '') + '>80mm (42 columns — Compact)</option>' +
          '<option value="32"' + (Number(shopSettings.receipt_width) === 32 ? ' selected' : '') + '>58mm (32 columns)</option>' +
        '</select></div>' +
      '<div class="fld"><label for="msUpiId">Shop UPI ID / VPA (for QR code)</label><input id="msUpiId" value="' + esc(shopSettings.upi_id || '') + '" placeholder="e.g. myshop@okicici"></div>' +
      '<div class="fld"><label for="msNewPin">Change Owner PIN (optional, 4+ chars)</label><input id="msNewPin" type="password" inputmode="numeric" placeholder="Leave blank to keep current PIN"></div>',
    onSubmit: async () => {
      const name = $('msShopName').value.trim();
      if (!name) return showModalError('Brand / Shop Name is required.');
      const newPin = $('msNewPin').value.trim();
      if (newPin && (newPin.length < 4 || newPin.length > 12)) {
        return showModalError('New PIN must be 4 to 12 characters.');
      }
      try {
        const res = await api('/api/shop', {
          method: 'POST',
          body: {
            shop_name: name,
            receipt_header: $('msHeader').value.trim(),
            receipt_footer: $('msFooter').value.trim(),
            receipt_width: Number($('msReceiptWidth').value) || 48,
            upi_id: $('msUpiId').value.trim(),
            pin: verifiedPin
          }
        });
        if (newPin) {
          await api('/api/owner-pin/set', {
            method: 'POST',
            body: { current_pin: verifiedPin, new_pin: newPin }
          });
          pinConfigured = true;
        }
        shopSettings = {
          shop_name: res.shop_name || name,
          receipt_header: res.receipt_header || '',
          receipt_footer: res.receipt_footer || '',
          upi_id: res.upi_id || '',
          receipt_width: Number(res.receipt_width) || 48
        };
        const sn = $('shopName');
        if (sn) sn.textContent = shopSettings.shop_name;
        closeModal();
        showToast('Brand & print header updated', 'success');
      } catch (e) {
        showModalError('Failed to save settings: ' + e.message);
      }
    }
  });
}

function requestOwnerPin(onVerified) {
  if (!pinConfigured) {
    openModal({
      title: 'Set Owner PIN',
      submitLabel: 'Set PIN & Continue',
      bodyHtml:
        '<p style="margin:0;font-size:0.85rem;color:var(--color-muted-fg)">Create an Owner PIN to protect Brand, Print Header, and Receipt Deletion.</p>' +
        '<div class="fld"><label for="setupPin1">New Owner PIN (4–12 chars) <span class="req">*</span></label><input id="setupPin1" type="password" inputmode="numeric" required></div>' +
        '<div class="fld"><label for="setupPin2">Confirm PIN <span class="req">*</span></label><input id="setupPin2" type="password" inputmode="numeric" required></div>',
      onSubmit: async () => {
        const p1 = $('setupPin1').value.trim();
        const p2 = $('setupPin2').value.trim();
        if (p1.length < 4 || p1.length > 12) return showModalError('PIN must be 4 to 12 characters.');
        if (p1 !== p2) return showModalError('PINs do not match.');
        try {
          await api('/api/owner-pin/set', { method: 'POST', body: { new_pin: p1 } });
          pinConfigured = true;
          closeModal();
          showToast('Owner PIN set', 'success');
          onVerified(p1);
        } catch (e) {
          showModalError('Failed to set PIN: ' + e.message);
        }
      }
    });
    return;
  }

  openModal({
    title: 'Owner PIN Required',
    submitLabel: 'Unlock',
    bodyHtml:
      '<div class="fld"><label for="verifyPinInput">Enter Owner PIN</label><input id="verifyPinInput" type="password" inputmode="numeric" placeholder="••••" required></div>',
    onSubmit: async () => {
      const pin = $('verifyPinInput').value.trim();
      if (!pin) return showModalError('Enter your Owner PIN.');
      try {
        await api('/api/owner-pin/verify', { method: 'POST', body: { pin } });
        closeModal();
        onVerified(pin);
      } catch (e) {
        showModalError('Invalid Owner PIN');
        $('verifyPinInput').select();
      }
    }
  });
}

function requestOwnerBrandAccess() {
  requestOwnerPin((pin) => openShopSettingsModal(pin));
}

on('shopName', 'ondblclick', requestOwnerBrandAccess);
document.addEventListener('keydown', (e) => {
  if (e.ctrlKey && e.shiftKey && e.key.toLowerCase() === 'b') {
    e.preventDefault();
    requestOwnerBrandAccess();
  }
});

window.__itemIcons = [];
window.__iconMap = {};

async function ensureIconsLoaded() {
  if (window.__itemIcons.length > 0) return window.__itemIcons;
  try {
    const list = await api('/api/icons');
    window.__itemIcons = Array.isArray(list) ? list : [];
    const map = {};
    window.__itemIcons.forEach(ic => { map[ic.key] = ic; });
    window.__iconMap = map;
  } catch (e) { console.error('load icons failed', e); }
  return window.__itemIcons;
}

async function syncPrinters() {
  try {
    const data = await api('/api/printers');
    const sel = $('printer-select');
    if (sel && data && Array.isArray(data.devices)) {
      let opts = '<option value="">-- Select Printer --</option>';
      data.devices.forEach(d => {
        opts += '<option value="' + esc(d.value) + '">' + esc(d.label) + '</option>';
      });
      if (data.configured && !data.devices.some(d => d.value === data.configured)) {
        opts += '<option value="' + esc(data.configured) + '">' + esc(data.configured) + '</option>';
      }
      opts += '<option value="none">None (Browser Print)</option>';
      sel.innerHTML = opts;
      if (data.configured) sel.value = data.configured;
    }
    if (data && data.configured) {
      deviceState.printer.selectedDevice = data.configured;
      deviceState.printer.status = 'connected';
      updateDeviceIndicator('printer');
    }
  } catch (e) { console.error('load printers failed', e); }
}

async function printReceiptText(text, isModal) {
  const target = deviceState.printer.selectedDevice;
  if (target && text) {
    try {
      await api('/api/print', { method: 'POST', body: { text, device: target } });
      showToast('Sent receipt to ' + target, 'success');
      return;
    } catch (e) {
      showToast('Printer error (' + target + '): ' + e.message + '. Using browser print.', 'error');
      // fall through to browser print as fallback
    }
  }
  if (isModal) document.body.classList.add('printing-modal');
  window.print();
  if (isModal) setTimeout(() => document.body.classList.remove('printing-modal'), 500);
}

async function load() {
  const [shop, products] = await Promise.all([api('/api/shop'), api('/api/products'), ensureIconsLoaded(), syncPrinters()]);
  if (shop) {
    const sName = shop.shop_name || shop.name || 'FastBill';
    shopSettings = {
      shop_name: sName,
      currency: shop.currency || 'INR',
      receipt_header: shop.receipt_header || '',
      receipt_footer: shop.receipt_footer || 'Thank you for visiting!',
      upi_id: shop.upi_id || '',
      receipt_width: Number(shop.receipt_width) || 48
    };
    const sn = $('shopName');
    if (sn) sn.textContent = sName;
    if (shop.gst_enabled !== undefined) gstEnabled = Boolean(shop.gst_enabled);
    if (shop.tax_rate_percent !== undefined) taxRatePercent = Number(shop.tax_rate_percent);
    if (shop.tax_name) taxName = shop.tax_name;
    if (shop.pin_configured !== undefined) pinConfigured = Boolean(shop.pin_configured);
    updateGstButton();
  }
  await loadCustomers();
  render();
  renderProducts(products);
  window.__products = products;
  const invParam = new URLSearchParams(location.search).get('invoice');
  if (invParam) window.viewReceipt(invParam);
  const purParam = new URLSearchParams(location.search).get('purchase');
  if (purParam) window.viewPurchaseReceipt(purParam);
}

function cartSubtotal() {
  return cart.reduce((sum, it) => sum + it.line_total, 0);
}

function cartTaxAmount(subtotal) {
  return gstEnabled ? subtotal * (taxRatePercent / 100) : 0;
}

function cartDiscountAmount(base) {
  if (discountType === 'percentage' && discountValue) return base * (discountValue / 100);
  if (discountType === 'fixed' && discountValue) return discountValue;
  return 0;
}

function amountInWords(amount, currency) {
  const safe = Number.isFinite(Number(amount)) ? Number(amount) : 0;
  const totalMinor = Math.round(safe * 100);
  const neg = totalMinor < 0;
  const absMinor = Math.abs(totalMinor);
  const major = Math.floor(absMinor / 100);
  const minor = absMinor % 100;
  const ones = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine',
    'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'];
  const tens = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];
  const below100 = (n) => n < 20 ? ones[n] : tens[Math.floor(n / 10)] + (n % 10 ? ' ' + ones[n % 10] : '');
  const below1000 = (n) => {
    const h = Math.floor(n / 100), r = n % 100;
    const p = [];
    if (h) p.push(below100(h) + ' Hundred');
    if (r) p.push(below100(r));
    return p.join(' ');
  };
  const indian = (n) => {
    if (n === 0) return 'Zero';
    const p = [];
    const crore = Math.floor(n / 10000000);
    let r = n % 10000000;
    if (crore) p.push(indian(crore) + ' Crore');
    const lakh = Math.floor(r / 100000);
    r %= 100000;
    if (lakh) p.push(below100(lakh) + ' Lakh');
    const thousand = Math.floor(r / 1000);
    r %= 1000;
    if (thousand) p.push(below100(thousand) + ' Thousand');
    if (r) p.push(below1000(r));
    return p.join(' ');
  };
  const intl = (n) => {
    if (n === 0) return 'Zero';
    const scales = ['', 'Thousand', 'Million', 'Billion', 'Trillion'];
    let r = n, i = 0;
    const g = [];
    while (r > 0) {
      const c = r % 1000;
      if (c) g.push(below1000(c) + (scales[i] ? ' ' + scales[i] : ''));
      r = Math.floor(r / 1000);
      i++;
    }
    return g.reverse().join(' ');
  };
  const code = String(currency || 'INR').trim().toUpperCase();
  const isInr = code === '' || code === 'INR' || code === 'RS' || code === 'RS.' || code === '₹';
  let text;
  if (isInr) {
    const mu = major === 1 ? 'Rupee' : 'Rupees';
    const miu = minor === 1 ? 'Paisa' : 'Paise';
    if (major === 0 && minor === 0) text = 'Zero Rupees Only';
    else if (major === 0) text = below100(minor) + ' ' + miu + ' Only';
    else if (minor === 0) text = indian(major) + ' ' + mu + ' Only';
    else text = indian(major) + ' ' + mu + ' and ' + below100(minor) + ' ' + miu + ' Only';
  } else {
    const map = { USD: ['Dollar', 'Dollars', 'Cent', 'Cents'], EUR: ['Euro', 'Euros', 'Cent', 'Cents'], GBP: ['Pound', 'Pounds', 'Penny', 'Pence'] };
    const u = map[code] || [code, code, 'Cent', 'Cents'];
    const mu = major === 1 ? u[0] : u[1];
    const miu = minor === 1 ? u[2] : u[3];
    if (major === 0 && minor === 0) text = 'Zero ' + u[1] + ' Only';
    else if (major === 0) text = below100(minor) + ' ' + miu + ' Only';
    else if (minor === 0) text = intl(major) + ' ' + mu + ' Only';
    else text = intl(major) + ' ' + mu + ' and ' + below100(minor) + ' ' + miu + ' Only';
  }
  return neg ? 'Minus ' + text : text;
}

function cartGrandTotal() {
  const subtotal = cartSubtotal();
  const tax = cartTaxAmount(subtotal);
  const gross = subtotal + tax;
  const rawTotal = Math.max(0, gross - cartDiscountAmount(gross));
  return Math.round(rawTotal);
}

function cartTotals() {
  const subtotal = cartSubtotal();
  const tax = cartTaxAmount(subtotal);
  const gross = subtotal + tax;
  const discount = cartDiscountAmount(gross);
  const rawTotal = Math.max(0, gross - discount);
  const total = Math.round(rawTotal);
  return { subtotal, discount, gross, tax, total };
}

function render() {
  itemsEl.innerHTML = '';
  const subtotal = cartSubtotal();
  const tax = cartTaxAmount(subtotal);
  const gross = subtotal + tax;
  const discount = Math.min(gross, cartDiscountAmount(gross));
  const rawTotal = Math.max(0, gross - discount);
  const total = Math.round(rawTotal);
  const roundOff = Number((total - rawTotal).toFixed(2));

  if (cart.length === 0) {
    itemsEl.innerHTML = '<div class="cart-empty">No items in bill. Scan a barcode or select a product.</div>';
  } else {
    cart.forEach((it, i) => {
      const d = document.createElement('div');
      d.className = 'item-row';
      const w = it.weight ? '<span class="item-weight">' + ICON_SCALE + ' ' + it.weight.toFixed(3) + ' kg</span>' : '';
      d.innerHTML =
        '<div class="item-info">' +
          '<div class="item-name">' + esc(it.name) + '</div>' +
          '<div class="item-sub"><span class="tnum">₹' + Number(it.unit_price).toFixed(2) + ' / ' + esc(it.unit) + '</span>' + w + '</div>' +
        '</div>' +
        '<div class="qty-stepper">' +
          '<button type="button" aria-label="Decrease quantity" onclick="stepQty(' + i + ', -1)">−</button>' +
          '<input type="number" step="any" min="0" class="qty-input tnum" aria-label="Quantity for ' + esc(it.name) + '" value="' + (Number.isInteger(it.quantity) ? it.quantity : Number(it.quantity.toFixed(3))) + '" onfocus="this.select()" onchange="setQty(' + i + ', this.value)">' +
          '<button type="button" aria-label="Increase quantity" onclick="stepQty(' + i + ', 1)">+</button>' +
        '</div>' +
        '<div class="item-right">' +
          '<span class="item-price tnum">₹' + it.line_total.toFixed(2) + '</span>' +
          '<button type="button" class="del" aria-label="Remove ' + esc(it.name) + '" onclick="removeItem(' + i + ')">' + ICON_CLOSE + '</button>' +
        '</div>';
      itemsEl.appendChild(d);
    });
  }

  const totalQty = cart.reduce((s, it) => s + it.quantity, 0);
  cartCountEl.textContent = (Number.isInteger(totalQty) ? totalQty : totalQty.toFixed(2)) + (totalQty === 1 ? ' item' : ' items');
  subtotalEl.textContent = '₹' + subtotal.toFixed(2);
  if (gstEnabled && taxRatePercent > 0) {
    const halfRate = Number((taxRatePercent / 2).toFixed(2));
    const cgst = Number((tax / 2).toFixed(2));
    const sgst = Number((tax - cgst).toFixed(2));
    cgstRowEl.style.display = 'flex';
    cgstLabelEl.textContent = 'CGST (' + halfRate + '%)';
    cgstAmtEl.textContent = '₹' + cgst.toFixed(2);
    sgstRowEl.style.display = 'flex';
    sgstLabelEl.textContent = 'SGST (' + halfRate + '%)';
    sgstAmtEl.textContent = '₹' + sgst.toFixed(2);
  } else {
    cgstRowEl.style.display = 'none';
    sgstRowEl.style.display = 'none';
  }
  if (discount > 0) {
    discountRowEl.style.display = 'flex';
    discountAmtEl.textContent = '-₹' + discount.toFixed(2);
  } else {
    discountRowEl.style.display = 'none';
  }
  if (Math.abs(roundOff) > 0.004) {
    roundOffRowEl.style.display = 'flex';
    roundOffAmtEl.textContent = (roundOff > 0 ? '+₹' : '-₹') + Math.abs(roundOff).toFixed(2);
  } else {
    roundOffRowEl.style.display = 'none';
  }
  grandTotalEl.textContent = '₹' + total.toFixed(2);
  if (amountInWordsEl) {
    if (total > 0) {
      amountInWordsEl.textContent = amountInWords(total, shopSettings.currency);
      amountInWordsEl.style.display = 'block';
    } else {
      amountInWordsEl.textContent = '';
      amountInWordsEl.style.display = 'none';
    }
  }
  const paid = payments.reduce((s, p) => s + Number(p.amount || 0), 0);
  const due = Math.max(0, total - paid);
  paidAmtEl.textContent = '₹' + paid.toFixed(2);
  dueAmtEl.textContent = '₹' + due.toFixed(2);
  dueAmtEl.style.color = due > 0 ? '#D97706' : '#059669';
  const topGrand = $('top-grand-total');
  const topPaid = $('top-paid-amt');
  const topDue = $('top-due-amt');
  if (topGrand) topGrand.textContent = '₹' + total.toFixed(2);
  if (topPaid) topPaid.textContent = '₹' + paid.toFixed(2);
  if (topDue) {
    topDue.textContent = '₹' + due.toFixed(2);
    topDue.style.color = due > 0 ? '#D97706' : '#059669';
  }
  scheduleCustomerDisplaySync();
}

window.stepQty = function(i, delta) {
  const it = cart[i];
  if (!it) return;
  const next = Number((it.quantity + delta).toFixed(3));
  if (next <= 0) {
    cart.splice(i, 1);
  } else {
    const stockQty = Number(it.stock_qty);
    if (Number.isFinite(stockQty) && next > stockQty) {
      showToast('Only ' + stockQty + ' ' + it.unit + ' available for ' + it.name + '.', 'warn');
      return;
    }
    it.quantity = next;
    it.line_total = it.quantity * it.unit_price;
  }
  render();
};

window.setQty = function(i, rawVal) {
  const it = cart[i];
  if (!it) return;
  const val = parseFloat(rawVal);
  if (isNaN(val) || val <= 0) {
    cart.splice(i, 1);
  } else {
    const next = Number(val.toFixed(3));
    const stockQty = Number(it.stock_qty);
    if (Number.isFinite(stockQty) && next > stockQty) {
      showToast('Only ' + stockQty + ' ' + it.unit + ' available for ' + it.name + '.', 'warn');
      render();
      return;
    }
    it.quantity = next;
    it.line_total = it.quantity * it.unit_price;
  }
  render();
};

window.removeItem = function(i) { cart.splice(i, 1); render(); };

if (customerSearchEl) {
  customerSearchEl.onfocus = () => {
    customerSearchEl.select();
    renderCustomerDropdown('');
  };
  customerSearchEl.oninput = () => renderCustomerDropdown(customerSearchEl.value);
  customerSearchEl.onkeydown = (e) => {
    if (e.key === 'Escape') {
      selectCustomer(getSelectedCustomer());
      return;
    }
    if (e.key === 'Enter') {
      e.preventDefault();
      const q = customerSearchEl.value.trim().toLowerCase();
      if (!q) { selectCustomer(null); return; }
      const match = (window.__customers || []).find(c =>
        (c.name || '').toLowerCase().includes(q) || (c.phone || '').includes(q)
      );
      if (match) selectCustomer(match);
    }
  };
}
if (customerClearBtn) customerClearBtn.onclick = () => selectCustomer(null);
document.addEventListener('click', (e) => {
  if (customerDropdownEl && customerDropdownEl.style.display === 'block' && customerComboEl && !customerComboEl.contains(e.target)) {
    selectCustomer(getSelectedCustomer());
  }
});

// ---------- Add Customer Modal ----------
function openAddCustomerModal() {
  openModal({
    title: 'Add New Customer',
    submitLabel: 'Save Customer',
    bodyHtml:
      '<div class="fld"><label for="mcName">Name <span class="req">*</span></label><input id="mcName" placeholder="e.g. Ramesh Traders" required></div>' +
      '<div class="fld"><label for="mcPhone">Phone</label><input id="mcPhone" type="tel" placeholder="9876543210"></div>' +
      '<div class="fld"><label for="mcAddress">Address</label><input id="mcAddress" placeholder="Shop / Street address"></div>' +
      '<div class="form-grid">' +
        '<div class="fld"><label for="mcGst">GSTIN (optional)</label><input id="mcGst" placeholder="29ABCDE1234F1Z5"></div>' +
        '<div class="fld"><label for="mcLimit">Credit Limit (₹)</label><input id="mcLimit" type="number" step="0.01" value="0"></div>' +
      '</div>',
    onSubmit: async () => {
      const name = $('mcName').value.trim();
      if (!name) return showModalError('Customer name is required.');
      try {
        const c = await api('/api/customers', {
          method: 'POST',
          body: {
            name,
            phone: $('mcPhone').value.trim() || null,
            address: $('mcAddress').value.trim() || null,
            tax_id: $('mcGst').value.trim() || null,
            credit_limit: parseFloat($('mcLimit').value) || 0
          }
        });
        selectedCustomerId = c.id;
        await loadCustomers();
        closeModal();
        showToast('Customer added: ' + c.name, 'success');
      } catch (e) {
        showModalError('Failed to add customer: ' + e.message);
      }
    }
  });
}

on('addCustomerBtn', 'onclick', openAddCustomerModal);

async function addProduct(id, qty = 1, productObj = null) {
  const p = productObj || (window.__products || []).find(x => x.id === id);
  if (!p) return;
  const addQty = Number(qty) > 0 ? Number(qty) : 1;
  const existingIdx = cart.findIndex(x => x.product_id === id);
  const stockQty = Number(p.quantity);
  const stockKnown = Number.isFinite(stockQty);
  if (existingIdx >= 0) {
    const existing = cart[existingIdx];
    if (existing.weight) {
      showToast(existing.name + ' is weighed. Use Weigh to update its weight/quantity.', 'warn');
      return;
    }
    const nextQty = Number((existing.quantity + addQty).toFixed(3));
    if (stockKnown && nextQty > stockQty) {
      showToast('Only ' + stockQty + ' ' + p.unit + ' available for ' + p.name + '.', 'warn');
      return;
    }
    existing.quantity = nextQty;
    existing.line_total = existing.quantity * existing.unit_price;
  } else {
    if (stockKnown && addQty > stockQty) {
      showToast('Only ' + stockQty + ' ' + p.unit + ' available for ' + p.name + '.', 'warn');
      return;
    }
    cart.push({ product_id: p.id, sku: p.sku, name: p.name, unit: p.unit, quantity: addQty, unit_price: p.sale_price, line_total: addQty * p.sale_price, stock_qty: stockKnown ? stockQty : null });
  }
  render();
}

async function search(submitEnter = false) {
  const raw = searchEl.value.trim();
  if (!raw) { window.__searchQty = 1; productGridLimit = 12; renderProducts(window.__products); return; }
  const m = raw.match(/^([0-9]+(?:[.][0-9]+)?)[ ]*[xX*](.*)$/);
  const qty = m ? parseFloat(m[1]) : 1;
  window.__searchQty = qty > 0 ? qty : 1;
  const q = m ? m[2].trim() : raw;
  if (!q) { productGridLimit = 12; renderProducts(window.__products); return; }
  productGridLimit = 12;
  const seq = ++searchReqSeq;
  let results;
  try {
    results = await api('/api/products?search=' + encodeURIComponent(q));
  } catch (e) {
    if (seq !== searchReqSeq) return;
    showToast('Search failed: ' + e.message, 'error');
    return;
  }
  if (seq !== searchReqSeq) return; // stale response
  if (submitEnter && results.length > 0 && qty > 0) {
    const qLow = q.toLowerCase();
    const exact = results.find(p => (p.barcode || '').toLowerCase() === qLow || (p.sku || '').toLowerCase() === qLow);
    const chosen = exact || (m ? results[0] : null);
    if (chosen) {
      await addProduct(chosen.id, qty, chosen);
      searchEl.value = '';
      window.__searchQty = 1;
      productGridLimit = 12;
      renderProducts(window.__products);
      showToast('Added ' + qty + ' × ' + chosen.name, 'success');
      return;
    }
  }
  renderProducts(results);
}

function getProductIcon(p) {
  const map = window.__iconMap || {};
  if (p.icon && map[p.icon]) return map[p.icon].svg;
  const u = (p.unit || '').toLowerCase();
  if (u === 'kg' || u === 'gram') return (map.scale && map.scale.svg) || ICON_SCALE;
  if (u === 'meter') return (map.ruler && map.ruler.svg) || ICON_TAG;
  if (u === 'box' || u === 'packet') return (map.package && map.package.svg) || ICON_PACKAGE;
  return (map.tag && map.tag.svg) || ICON_TAG;
}

function getRecentIconKeys() {
  try { return JSON.parse(localStorage.getItem('fastbill_recent_icons') || '[]'); } catch { return []; }
}

function recordRecentIconKey(key) {
  if (!key) return;
  try {
    const next = [key, ...getRecentIconKeys().filter(k => k !== key)].slice(0, 12);
    localStorage.setItem('fastbill_recent_icons', JSON.stringify(next));
  } catch {}
}

function setProductIconPreview(hiddenInputId, previewId, key) {
  const input = $(hiddenInputId);
  const preview = $(previewId);
  if (input) input.value = key || '';
  if (!preview) return;
  const ic = key && window.__iconMap ? window.__iconMap[key] : null;
  if (ic) {
    preview.innerHTML = ic.svg + '<span>' + esc(ic.label || ic.key) + '</span>';
  } else {
    preview.textContent = 'Auto (by unit)';
  }
}

async function openIconPickerModal(hiddenInputId, previewId) {
  const icons = await ensureIconsLoaded();
  const currentKey = ($(hiddenInputId) && $(hiddenInputId).value) || '';
  const cats = ['All'];
  const recentKeys = getRecentIconKeys();
  if (recentKeys.length > 0) cats.push('Recent');
  const seen = new Set();
  icons.forEach(ic => {
    const c = ic.category || 'General';
    if (!seen.has(c)) { seen.add(c); cats.push(c); }
  });

  let activeCat = 'All';
  let query = '';
  let limit = 60;

  openModal({
    title: 'Choose Product Icon (' + icons.length + ')',
    submitLabel: 'Use Auto',
    submitClass: 'secondary',
    bodyHtml:
      '<div class="fld"><input id="iconSearchInput" placeholder="Search icons by name, tag, or category…" aria-label="Search icons"></div>' +
      '<div class="icon-modal-cats" id="iconModalCats">' +
        cats.map(c => '<button type="button" class="icon-modal-cat" data-cat="' + esc(c) + '" aria-pressed="' + (c === 'All' ? 'true' : 'false') + '">' + esc(c) + '</button>').join('') +
      '</div>' +
      '<div class="icon-modal-grid" id="iconModalGrid"></div>' +
      '<div class="icon-modal-more" id="iconModalMore"></div>',
    onRender: () => {
      const dlg = $('modal-dialog');
      if (dlg) dlg.classList.add('wide');
      const grid = $('iconModalGrid');
      const more = $('iconModalMore');
      const searchInput = $('iconSearchInput');

      function getFiltered() {
        let list = icons;
        if (activeCat === 'Recent') {
          const rMap = new Map(icons.map(i => [i.key, i]));
          list = recentKeys.map(k => rMap.get(k)).filter(Boolean);
        } else if (activeCat !== 'All') {
          list = icons.filter(ic => (ic.category || 'General') === activeCat);
        }
        if (query) {
          const q = query.toLowerCase();
          list = list.filter(ic =>
            ic.key.toLowerCase().includes(q) ||
            (ic.label || '').toLowerCase().includes(q) ||
            (ic.category || '').toLowerCase().includes(q) ||
            (Array.isArray(ic.tags) && ic.tags.some(t => t.toLowerCase().includes(q)))
          );
        }
        return list;
      }

      function renderGrid() {
        const filtered = getFiltered();
        const slice = filtered.slice(0, limit);
        if (slice.length === 0) {
          grid.innerHTML = '<div class="cart-empty" style="grid-column:1/-1">No matching icons.</div>';
          more.innerHTML = '';
          return;
        }
        grid.innerHTML = slice.map(ic =>
          '<button type="button" class="icon-modal-item' + (ic.key === currentKey ? ' selected' : '') + '" data-key="' + esc(ic.key) + '" title="' + esc(ic.label || ic.key) + '">' +
            ic.svg + '<span>' + esc(ic.label || ic.key) + '</span>' +
          '</button>'
        ).join('');
        grid.querySelectorAll('.icon-modal-item').forEach(btn => {
          btn.onclick = () => {
            const k = btn.dataset.key || '';
            setProductIconPreview(hiddenInputId, previewId, k);
            recordRecentIconKey(k);
            closeModal();
          };
        });
        const rem = filtered.length - slice.length;
        more.innerHTML = '<span>Showing ' + slice.length + ' of ' + filtered.length + '</span>' +
          (rem > 0 ? '<button type="button" class="btn secondary sm" id="iconLoadMoreBtn">Show more (+' + Math.min(60, rem) + ')</button>' : '');
        const loadMoreBtn = $('iconLoadMoreBtn');
        if (loadMoreBtn) {
          loadMoreBtn.onclick = () => { limit += 60; renderGrid(); };
        }
      }

      $('iconModalCats').querySelectorAll('.icon-modal-cat').forEach(btn => {
        btn.onclick = () => {
          activeCat = btn.dataset.cat || 'All';
          limit = 60;
          $('iconModalCats').querySelectorAll('.icon-modal-cat').forEach(b => b.setAttribute('aria-pressed', b === btn ? 'true' : 'false'));
          renderGrid();
        };
      });

      let timer = null;
      searchInput.oninput = () => {
        clearTimeout(timer);
        timer = setTimeout(() => { query = searchInput.value.trim(); limit = 60; renderGrid(); }, 80);
      };

      renderGrid();
      searchInput.focus();
    },
    onSubmit: async () => {
      setProductIconPreview(hiddenInputId, previewId, '');
      closeModal();
    }
  });
}

on('pPickIconBtn', 'onclick', () => openIconPickerModal('pIcon', 'pIconPreview'));
on('pClearIconBtn', 'onclick', () => setProductIconPreview('pIcon', 'pIconPreview', ''));
on('ePickIconBtn', 'onclick', () => openIconPickerModal('eIcon', 'eIconPreview'));
on('eClearIconBtn', 'onclick', () => setProductIconPreview('eIcon', 'eIconPreview', ''));

function renderProducts(products) {
  const box = $('quick-add');
  box.innerHTML = '';
  if (!products || products.length === 0) {
    box.innerHTML = '<div class="cart-empty" style="grid-column:1/-1">No matching products found.</div>';
    return;
  }
  const limit = Math.max(12, productGridLimit || 12);
  const visible = products.slice(0, limit);
  visible.forEach(p => {
    const qty = Number(p.quantity || 0);
    const threshold = Number(p.low_stock_threshold || 0);
    const isLow = qty <= threshold;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'prod-card';
    btn.innerHTML =
      '<span class="prod-icon" aria-hidden="true">' + getProductIcon(p) + '</span>' +
      '<div class="prod-card-top">' +
        '<span class="prod-name">' + esc(p.name) + '</span>' +
      '</div>' +
      '<div class="prod-meta">' + esc(p.sku || p.barcode || p.category || p.unit) + ' · ' + esc(p.unit) + '</div>' +
      '<div class="prod-card-bottom">' +
        '<span class="prod-price tnum">₹' + Number(p.sale_price).toFixed(2) + '</span>' +
        '<span class="stock-pill tnum' + (isLow ? ' low' : '') + '">' + qty + ' ' + esc(p.unit) + '</span>' +
      '</div>';
    btn.onclick = () => {
      const q = window.__searchQty > 0 ? window.__searchQty : 1;
      addProduct(p.id, q, p);
      if (q !== 1) {
        searchEl.value = '';
        window.__searchQty = 1;
        productGridLimit = 12;
        renderProducts(window.__products);
        showToast('Added ' + q + ' × ' + p.name, 'success');
      }
    };
    box.appendChild(btn);
  });
  if (products.length > visible.length) {
    const moreWrap = document.createElement('div');
    moreWrap.className = 'cart-empty';
    moreWrap.style.gridColumn = '1/-1';
    moreWrap.style.display = 'flex';
    moreWrap.style.justifyContent = 'space-between';
    moreWrap.style.alignItems = 'center';
    moreWrap.style.gap = '10px';
    moreWrap.innerHTML = '<span>Showing ' + visible.length + ' of ' + products.length + ' matches.</span>';
    const moreBtn = document.createElement('button');
    moreBtn.type = 'button';
    moreBtn.className = 'btn secondary sm';
    moreBtn.textContent = 'Show more';
    moreBtn.onclick = () => {
      productGridLimit = Math.min(products.length, (productGridLimit || 12) + 12);
      renderProducts(products);
    };
    moreWrap.appendChild(moreBtn);
    box.appendChild(moreWrap);
  }
}

searchEl.oninput = () => { clearTimeout(window.__searchTimer); window.__searchTimer = setTimeout(() => search(false), 250); };
searchEl.onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); search(true); } };

on('weighBtn', 'onclick', async () => {
  try {
    const r = await api('/api/scale/weigh');
    scaleWeight = r.weight_kg;
    setDeviceStatus('scale', 'connected', scaleWeight);
    if (scaleReadoutSpan) scaleReadoutSpan.textContent = scaleWeight.toFixed(3) + ' kg';
    if (cart.length) {
      const last = cart[cart.length - 1];
      last.weight = scaleWeight;
      last.quantity = scaleWeight;
      last.line_total = scaleWeight * last.unit_price;
      render();
      showToast('Weighed ' + scaleWeight.toFixed(3) + ' kg for ' + last.name + '. Quantity updated to weight.', 'success');
    } else {
      showToast('Scale reading: ' + scaleWeight.toFixed(3) + ' kg', 'info');
    }
  } catch (e) {
    setDeviceStatus('scale', 'offline', 0);
    if (scaleReadoutSpan) scaleReadoutSpan.textContent = '—';
    showToast('Scale read failed: ' + e.message, 'error');
  }
});

// ---------- Discount Modal ----------
function applyDiscount() {
  if (!cart.length) return showToast('Add items to the bill before applying a discount.', 'warn');
  let selectedType = discountType || 'percentage';
  openModal({
    title: 'Apply Bill Discount',
    submitLabel: 'Apply Discount',
    extraFooterHtml: discountValue > 0 ? '<button type="button" class="btn secondary" id="clear-disc-btn" style="margin-right:auto">Remove</button>' : '',
    bodyHtml:
      '<div class="fld"><span class="fld-label" id="discTypeLabel">Discount Type</span>' +
        '<div class="pill-group" id="disc-type-pills" role="group" aria-labelledby="discTypeLabel">' +
          '<button type="button" class="pill-btn' + (selectedType === 'percentage' ? ' active' : '') + '" data-type="percentage">Percentage (%)</button>' +
          '<button type="button" class="pill-btn' + (selectedType === 'fixed' ? ' active' : '') + '" data-type="fixed">Fixed (₹)</button>' +
        '</div>' +
      '</div>' +
      '<div class="fld"><label for="discVal">Value</label><input id="discVal" type="number" step="0.01" min="0" value="' + (discountValue || '') + '" placeholder="e.g. 10"></div>',
    onRender: () => {
      document.querySelectorAll('#disc-type-pills .pill-btn').forEach(b => {
        b.onclick = () => {
          selectedType = b.dataset.type;
          document.querySelectorAll('#disc-type-pills .pill-btn').forEach(x => x.classList.remove('active'));
          b.classList.add('active');
        };
      });
      const clearBtn = $('clear-disc-btn');
      if (clearBtn) {
        clearBtn.onclick = () => {
          discountType = null;
          discountValue = 0;
          render();
          closeModal();
          showToast('Discount removed', 'info');
        };
      }
    },
    onSubmit: async () => {
      const val = parseFloat($('discVal').value);
      if (isNaN(val) || val < 0) return showModalError('Enter a valid discount amount.');
      if (selectedType === 'percentage' && val > 100) return showModalError('Percentage discount cannot exceed 100%.');
      discountType = selectedType;
      discountValue = val;
      render();
      closeModal();
      showToast('Discount applied', 'success');
    }
  });
}

// ---------- Split Payments Modal ----------
function addPaymentSplit() {
  if (!cart.length) return showToast('Cart is empty.', 'warn');
  const total = cartGrandTotal();
  const paidSoFar = payments.reduce((s, p) => s + Number(p.amount || 0), 0);
  const remaining = Math.max(0, total - paidSoFar);
  let selectedPayType = 'cash';

  openModal({
    title: 'Split Payment',
    submitLabel: 'Add Payment',
    extraFooterHtml: '<button type="button" class="btn slate" id="split-checkout-btn" style="margin-right:auto">Complete Sale</button>',
    bodyHtml:
      '<div class="tot-row" style="padding:8px 10px;background:var(--color-bg);border-radius:6px;border:1px solid var(--color-border)">' +
        '<span>Remaining Due</span><strong class="tnum" id="split-rem">₹' + remaining.toFixed(2) + '</strong>' +
      '</div>' +
      '<div class="fld"><span class="fld-label" id="splitTypeLabel">Method</span>' +
        '<div class="pill-group" id="split-type-pills" role="group" aria-labelledby="splitTypeLabel">' +
          '<button type="button" class="pill-btn active" data-type="cash">Cash</button>' +
          '<button type="button" class="pill-btn" data-type="card">Card</button>' +
          '<button type="button" class="pill-btn" data-type="upi">UPI</button>' +
          '<button type="button" class="pill-btn" data-type="credit">Credit</button>' +
        '</div>' +
      '</div>' +
      '<div class="fld"><label for="splitAmt">Amount (₹)</label><input id="splitAmt" type="number" step="0.01" min="0.01" value="' + remaining.toFixed(2) + '"></div>' +
      '<div id="split-list" style="display:flex;flex-direction:column;gap:4px"></div>',
    onRender: () => {
      const renderSplits = () => {
        const listEl = $('split-list');
        if (!listEl) return;
        listEl.innerHTML = payments.map((p) =>
          '<div class="list-row" style="padding:6px 10px;border:1px solid var(--color-border);border-radius:6px">' +
            '<span style="font-size:0.85rem;font-weight:600;text-transform:uppercase">' + esc(p.type) + '</span>' +
            '<span class="tnum" style="font-weight:700">₹' + Number(p.amount).toFixed(2) + '</span>' +
          '</div>'
        ).join('');
      };
      renderSplits();
      document.querySelectorAll('#split-type-pills .pill-btn').forEach(b => {
        b.onclick = () => {
          selectedPayType = b.dataset.type;
          document.querySelectorAll('#split-type-pills .pill-btn').forEach(x => x.classList.remove('active'));
          b.classList.add('active');
        };
      });
      $('split-checkout-btn').onclick = async () => {
        const paidNow = payments.reduce((s, p) => s + Number(p.amount || 0), 0);
        if (paidNow + 0.005 < cartGrandTotal()) {
          return showModalError('Payments do not cover total. Remaining due: ₹' + (cartGrandTotal() - paidNow).toFixed(2));
        }
        closeModal();
        await checkout();
      };
    },
    onSubmit: async () => {
      const amt = parseFloat($('splitAmt').value);
      if (isNaN(amt) || amt <= 0) return showModalError('Enter a positive payment amount.');
      if (selectedPayType === 'credit' && !selectedCustomerId) {
        return showModalError('Select a customer first for credit payments.');
      }
      payments.push({ type: selectedPayType, amount: amt });
      render();
      closeModal();
      const newRemaining = Math.max(0, cartGrandTotal() - payments.reduce((s, p) => s + Number(p.amount || 0), 0));
      if (newRemaining <= 0.005) {
        await checkout();
      } else {
        addPaymentSplit();
      }
    }
  });
}

function clearPayments() {
  payments = [];
  discountType = null;
  discountValue = 0;
  render();
  showToast('Payments and discount cleared', 'info');
}

async function checkout(extraPayload) {
  if (!cart.length) return showToast('Cart is empty.', 'warn');
  customerDisplayMode = 'billing';
  const total = cartGrandTotal();
  const paid = payments.reduce((s, p) => s + Number(p.amount || 0), 0);
  if (paid + 0.005 < total) return showToast('Payments do not cover total. Due: ₹' + (total - paid).toFixed(2), 'warn');

  try {
    const displayTotals = cartTotals();
    const displayItems = cart.map(it => ({ name: it.name, quantity: it.quantity, unit: it.unit, unit_price: it.unit_price, line_total: it.line_total }));
    const payload = {
      payments: payments,
      items: cart,
      customer_id: selectedCustomerId || null,
      discount_type: discountType,
      discount_value: discountValue,
      ...(extraPayload || {})
    };
    delete payload.__displayMethod;
    const sale = await api('/api/sales', { method: 'POST', body: payload });
    receiptWrapEl.style.display = 'block';
    receiptEl.textContent = sale.receipt || JSON.stringify(sale, null, 2);
    const changeAmt = Number(sale.change_due || 0);
    cart = [];
    scaleWeight = null;
    selectCustomer(null);
    payments = [];
    discountType = null;
    discountValue = 0;
    setDeviceStatus('scale', 'offline', 0);
    if (scaleReadoutSpan) scaleReadoutSpan.textContent = '—';
    render();
    searchEl.value = '';
    window.__products = await api('/api/products');
    renderProducts(window.__products);
    await loadCustomers();
    const payType = (extraPayload && extraPayload.__displayMethod) || ((payload.payments && payload.payments[0] && payload.payments[0].type) ? String(payload.payments[0].type).toUpperCase() : 'PAID');
    const isUpi = String(payType).toLowerCase() === 'upi';
    customerDisplayHoldUntil = Date.now() + (isUpi ? 12000 : 7000);
    pushCustomerDisplay(isUpi ? 'paid' : 'thankyou', {
      amount: displayTotals.total,
      subtotal: displayTotals.subtotal,
      tax_amount: displayTotals.tax,
      discount_amount: displayTotals.discount,
      total: displayTotals.total,
      payment_type: payType,
      items: displayItems,
    }, true);
    setTimeout(() => {
      customerDisplayHoldUntil = 0;
      pushCustomerDisplay('idle', { amount: 0, subtotal: 0, tax_amount: 0, discount_amount: 0, total: 0, payment_type: '', items: [] }, true);
    }, isUpi ? 12000 : 7000);
    showToast(changeAmt > 0 ? ('Sale completed! Return change: ₹' + changeAmt.toFixed(2)) : 'Sale completed!', 'success');
  } catch (e) {
    showToast('Checkout failed: ' + e.message, 'error');
  }
}

function openCashModal() {
  if (!cart.length) return showToast('Cart is empty.', 'warn');
  const total = Number(cartGrandTotal().toFixed(2));
  openModal({
    title: 'Cash Payment',
    submitLabel: 'Complete Cash Sale',
    bodyHtml:
      '<div class="tot-row" style="padding:10px 12px;background:var(--color-bg);border-radius:6px;border:1px solid var(--color-border)">' +
        '<span>Bill Total</span><strong class="tnum" style="font-size:1.15rem">₹' + total.toFixed(2) + '</strong>' +
      '</div>' +
      '<div class="fld"><label for="cashReceivedInput">Cash Given by Customer (₹)</label><input id="cashReceivedInput" type="number" step="0.01" min="0" value="' + total.toFixed(2) + '" required></div>' +
      '<div class="pill-group" id="cashDenomPills">' +
        '<button type="button" class="pill-btn" data-amt="' + total.toFixed(2) + '">Exact</button>' +
        '<button type="button" class="pill-btn" data-amt="100">₹100</button>' +
        '<button type="button" class="pill-btn" data-amt="200">₹200</button>' +
        '<button type="button" class="pill-btn" data-amt="500">₹500</button>' +
        '<button type="button" class="pill-btn" data-amt="1000">₹1000</button>' +
        '<button type="button" class="pill-btn" data-amt="2000">₹2000</button>' +
      '</div>' +
      '<div id="cashChangeBox" class="tot-row" style="padding:10px 12px;border-radius:6px;border:1px solid var(--color-accent-border);background:var(--color-accent-soft);color:var(--color-success-fg)">' +
        '<span id="cashChangeLabel">Change to Return</span><strong class="tnum" id="cashChangeAmt" style="font-size:1.15rem">₹0.00</strong>' +
      '</div>',
    onRender: () => {
      const inp = $('cashReceivedInput');
      const box = $('cashChangeBox');
      const lbl = $('cashChangeLabel');
      const amtEl = $('cashChangeAmt');
      function updateDiff() {
        const given = parseFloat(inp.value);
        if (isNaN(given) || given < total) {
          const short = isNaN(given) ? total : (total - given);
          box.style.background = 'var(--color-warning-bg)';
          box.style.borderColor = '#FDE68A';
          box.style.color = 'var(--color-warning-fg)';
          lbl.textContent = 'Remaining Due';
          amtEl.textContent = '₹' + short.toFixed(2);
        } else {
          const chg = given - total;
          box.style.background = 'var(--color-accent-soft)';
          box.style.borderColor = 'var(--color-accent-border)';
          box.style.color = 'var(--color-success-fg)';
          lbl.textContent = 'Change to Return';
          amtEl.textContent = '₹' + chg.toFixed(2);
        }
      }
      inp.oninput = updateDiff;
      inp.select();
      document.querySelectorAll('#cashDenomPills .pill-btn').forEach(b => {
        b.onclick = () => {
          inp.value = Number(b.dataset.amt).toFixed(2);
          updateDiff();
          inp.focus();
        };
      });
      updateDiff();
    },
    onSubmit: async () => {
      const given = parseFloat($('cashReceivedInput').value);
      if (isNaN(given) || given + 0.005 < total) {
        return showModalError('Cash given is less than bill total (₹' + total.toFixed(2) + ').');
      }
      closeModal();
      payments = [{ type: 'cash', amount: total }];
      await checkout({ amount_tendered: given });
    }
  });
}

on('cashBtn', 'onclick', openCashModal);
on('cardBtn', 'onclick', () => { if (!cart.length) return showToast('Cart is empty.', 'warn'); payments = [{ type: 'card', amount: cartGrandTotal() }]; checkout(); });

let customerDisplayHoldUntil = 0;
let customerDisplayTimer = null;
let customerDisplayMode = 'billing'; // billing | receipt
function customerDisplayPayload(status, overrides = {}) {
  const totals = cartTotals();
  return {
    status,
    amount: overrides.total ?? totals.total,
    subtotal: totals.subtotal,
    tax_amount: totals.tax,
    discount_amount: totals.discount,
    total: totals.total,
    payment_type: overrides.payment_type || (payments[0] ? payments[0].type : ''),
    items: cart.map(it => ({ name: it.name, quantity: it.quantity, unit: it.unit, unit_price: it.unit_price, line_total: it.line_total })),
    ...overrides,
  };
}
function pushCustomerDisplay(status, overrides = {}, force = false) {
  const now = Date.now();
  if (!force && now < customerDisplayHoldUntil && status !== 'paying' && status !== 'receipt') return;
  const payload = (status === 'thankyou' || status === 'paid' || status === 'receipt')
    ? { status, ...overrides }
    : customerDisplayPayload(status, overrides);
  api('/api/upi-display', { method: 'POST', body: payload }).catch(() => {});
}
function pushCustomerDisplayContext(force = false) {
  if (!force && Date.now() < customerDisplayHoldUntil) return;
  if (customerDisplayMode === 'receipt' && !force) return;
  if (cart.length > 0) pushCustomerDisplay('billing', {}, force);
  else pushCustomerDisplay('idle', { amount: 0, subtotal: 0, tax_amount: 0, discount_amount: 0, total: 0, payment_type: '', items: [] }, force);
}
function scheduleCustomerDisplaySync() {
  clearTimeout(customerDisplayTimer);
  customerDisplayTimer = setTimeout(() => {
    // New billing activity should override thank-you/paid hold.
    if (cart.length > 0 && Date.now() < customerDisplayHoldUntil) {
      customerDisplayHoldUntil = 0;
      customerDisplayMode = 'billing';
    }
    if (Date.now() < customerDisplayHoldUntil) return;
    if (customerDisplayMode === 'receipt' && cart.length === 0) return;
    if (cart.length > 0) customerDisplayMode = 'billing';
    pushCustomerDisplayContext();
  }, 120);
}

async function openUpiQrModal() {
  if (!cart.length) return showToast('Cart is empty.', 'warn');
  const total = cartGrandTotal();
  const upiId = (shopSettings.upi_id || '').trim();
  pushCustomerDisplay('paying', { total, amount: total, payment_type: 'upi' }, true);
  let qrHtml = '<div style="padding:14px;background:var(--color-bg);border:1px solid var(--color-border);border-radius:var(--radius-sm);font-size:0.85rem;color:var(--color-muted-fg)">No Shop UPI ID configured yet. Double-click the Shop Name (or press <strong>Ctrl+Shift+B</strong>) to set your UPI ID for dynamic QR codes.</div>';
  if (upiId) {
    const upiUri = 'upi://pay?pa=' + encodeURIComponent(upiId) + '&pn=' + encodeURIComponent(shopSettings.shop_name) + '&am=' + total.toFixed(2) + '&cu=INR';
    try {
      const r = await api('/api/qr?text=' + encodeURIComponent(upiUri));
      qrHtml = '<div style="display:flex;justify-content:center;padding:8px;background:#fff;border:1px solid var(--color-border);border-radius:var(--radius-sm)">' + r.svg + '</div>' +
        '<div style="font-size:0.82rem;color:var(--color-muted-fg);word-break:break-all">UPI ID: <strong>' + esc(upiId) + '</strong></div>';
    } catch (e) {
      qrHtml = '<div class="modal-error" style="display:block;margin:0">QR error: ' + esc(e.message) + '</div>';
    }
  }
  openModal({
    title: 'UPI Payment',
    submitLabel: 'Payment Received',
    bodyHtml:
      '<div style="text-align:center;display:flex;flex-direction:column;gap:10px">' +
        '<div style="font-size:0.85rem;color:var(--color-muted-fg)">Amount to Pay</div>' +
        '<div class="tnum" style="font-size:1.75rem;font-weight:700;color:var(--color-fg)">₹' + total.toFixed(2) + '</div>' +
        qrHtml +
      '</div>',
    onCancel: () => { if (cart.length) pushCustomerDisplay('billing', {}, true); else pushCustomerDisplay('idle', { amount: 0, total: 0, subtotal: 0, tax_amount: 0, discount_amount: 0, items: [] }, true); },
    onSubmit: async () => {
      onModalCancelCb = null;
      closeModal();
      payments = [{ type: 'upi', amount: total }];
      await checkout({ __displayMethod: 'UPI' });
    }
  });
}

on('upiBtn', 'onclick', openUpiQrModal);
function openCreditModal() {
  if (!cart.length) return showToast('Cart is empty.', 'warn');
  if (!selectedCustomerId) return showToast('Please select a customer first for credit sales.', 'warn');
  const total = Number(cartGrandTotal().toFixed(2));
  const alreadyPaid = Number(payments.reduce((s, p) => s + Number(p.amount || 0), 0).toFixed(2));
  const remaining = Math.max(0, Number((total - alreadyPaid).toFixed(2)));
  let upfrontMethod = 'cash';

  openModal({
    title: 'Credit / Partial Payment',
    submitLabel: 'Complete Credit Sale',
    bodyHtml:
      '<div class="tot-row" style="padding:10px 12px;background:var(--color-bg);border-radius:6px;border:1px solid var(--color-border)">' +
        '<span>Remaining Bill</span><strong class="tnum" style="font-size:1.15rem">₹' + remaining.toFixed(2) + '</strong>' +
      '</div>' +
      '<div class="fld"><span class="fld-label" id="creditUpfrontLabel">Upfront Payment Method</span>' +
        '<div class="pill-group" id="credit-upfront-pills" role="group" aria-labelledby="creditUpfrontLabel">' +
          '<button type="button" class="pill-btn active" data-type="cash">Cash</button>' +
          '<button type="button" class="pill-btn" data-type="card">Card</button>' +
          '<button type="button" class="pill-btn" data-type="upi">UPI</button>' +
        '</div>' +
      '</div>' +
      '<div class="fld"><label for="creditUpfrontAmt">Paid Now (₹) — leave 0 for full credit</label><input id="creditUpfrontAmt" type="number" step="0.01" min="0" max="' + remaining.toFixed(2) + '" value="0"></div>' +
      '<div class="tot-row" style="padding:10px 12px;border-radius:6px;border:1px solid #FDE68A;background:var(--color-warning-bg);color:var(--color-warning-fg)">' +
        '<span>Added to Customer Credit</span><strong class="tnum" id="creditRemAmt" style="font-size:1.1rem">₹' + remaining.toFixed(2) + '</strong>' +
      '</div>',
    onRender: () => {
      const inp = $('creditUpfrontAmt');
      const remEl = $('creditRemAmt');
      function updateCreditRem() {
        const up = Math.max(0, parseFloat(inp.value) || 0);
        const cred = Math.max(0, remaining - up);
        remEl.textContent = '₹' + cred.toFixed(2);
      }
      inp.oninput = updateCreditRem;
      inp.select();
      document.querySelectorAll('#credit-upfront-pills .pill-btn').forEach(b => {
        b.onclick = () => {
          upfrontMethod = b.dataset.type;
          document.querySelectorAll('#credit-upfront-pills .pill-btn').forEach(x => x.classList.remove('active'));
          b.classList.add('active');
        };
      });
    },
    onSubmit: async () => {
      const up = parseFloat($('creditUpfrontAmt').value) || 0;
      if (up < 0 || up > remaining + 0.005) {
        return showModalError('Paid Now must be between ₹0.00 and ₹' + remaining.toFixed(2) + '.');
      }
      const cred = Number(Math.max(0, remaining - up).toFixed(2));
      if (up > 0) payments.push({ type: upfrontMethod, amount: Number(up.toFixed(2)) });
      if (cred > 0) payments.push({ type: 'credit', amount: cred });
      closeModal();
      await checkout();
    }
  });
}

on('creditBtn', 'onclick', openCreditModal);

on('discountBtn', 'onclick', applyDiscount);
on('splitBtn', 'onclick', addPaymentSplit);
on('clearBtn', 'onclick', clearPayments);
on('printReceiptBtn', 'onclick', () => printReceiptText(receiptEl.textContent || '', false));
on('closeReceiptBtn', 'onclick', () => { receiptWrapEl.style.display = 'none'; });

// ---------- Panels ----------
const addProductForm = $('add-product-form');
const editProductForm = $('edit-product-form');
const customerPanel = $('customer-panel');
const stockPanel = $('stock-panel');
const receiptsPanel = $('receipts-panel');
const pMsg = $('pMsg');
const customerList = $('customer-list');
const stockList = $('stock-list');
const receiptsList = $('receipts-list');
const cSearch = $('cSearch');
const sSearch = $('sSearch');
const rSearch = $('rSearch');
const rDate = $('rDate');
const cMsg = $('cMsg');
const sMsg = $('sMsg');
const rMsg = $('rMsg');
const eProductId = $('eProductId');
const eSku = $('eSku');
const eBarcode = $('eBarcode');
const eName = $('eName');
const eCategory = $('eCategory');
const eUnit = $('eUnit');
const ePurchasePrice = $('ePurchasePrice');
const eSalePrice = $('eSalePrice');
const eLowStock = $('eLowStock');
const eHsn = $('eHsn');
const eBin = $('eBin');
const eActive = $('eActive');
const eMsg = $('eMsg');

let returnToStockPanel = false;

function closeAllPanels() {
  returnToStockPanel = false;
  addProductForm.style.display = 'none';
  editProductForm.style.display = 'none';
  customerPanel.style.display = 'none';
  stockPanel.style.display = 'none';
  if (receiptsPanel) receiptsPanel.style.display = 'none';
}

function closeProductForm(formEl, msgEl) {
  formEl.style.display = 'none';
  msgEl.textContent = '';
  if (returnToStockPanel) {
    returnToStockPanel = false;
    stockPanel.style.display = 'block';
    loadStockPanel();
  }
}

on('addProductBtn', 'onclick', () => {
  const wasOpen = addProductForm.style.display === 'block';
  const wasStockOpen = stockPanel.style.display === 'block';
  closeAllPanels();
  if (!wasOpen) {
    returnToStockPanel = wasStockOpen;
    addProductForm.style.display = 'block';
    pMsg.textContent = '';
    setProductIconPreview('pIcon', 'pIconPreview', '');
    $('pName').focus();
  }
});
on('pCancelBtn', 'onclick', () => closeProductForm(addProductForm, pMsg));
on('pCancelTopBtn', 'onclick', () => closeProductForm(addProductForm, pMsg));
on('eCancelBtn', 'onclick', () => closeProductForm(editProductForm, eMsg));
on('eCancelTopBtn', 'onclick', () => closeProductForm(editProductForm, eMsg));
on('cCloseBtn', 'onclick', () => { customerPanel.style.display = 'none'; });
on('sCloseBtn', 'onclick', () => { stockPanel.style.display = 'none'; });
on('rCloseBtn', 'onclick', () => { if (receiptsPanel) receiptsPanel.style.display = 'none'; });

on('toggleReceiptsBtn', 'onclick', () => {
  const wasOpen = receiptsPanel.style.display === 'block';
  closeAllPanels();
  if (!wasOpen) {
    receiptsPanel.style.display = 'block';
    loadReceiptsPanel();
  }
});

let receiptTab = 'sales';
document.querySelectorAll('#receiptTabPills .pill-btn').forEach(btn => {
  btn.onclick = () => {
    receiptTab = btn.dataset.tab || 'sales';
    document.querySelectorAll('#receiptTabPills .pill-btn').forEach(b => b.classList.toggle('active', b === btn));
    loadReceiptsPanel();
  };
});

async function loadReceiptsPanel() {
  try {
    const params = new URLSearchParams();
    if (rSearch && rSearch.value.trim()) params.set('search', rSearch.value.trim());
    if (rDate && rDate.value) params.set('date', rDate.value);
    if (receiptTab === 'purchases') {
      const purchases = await api('/api/purchases?' + params.toString());
      if (!purchases || purchases.length === 0) {
        receiptsList.innerHTML = '<div class="cart-empty">No matching purchase receipts found.</div>';
        return;
      }
      receiptsList.innerHTML = purchases.map(p => {
        const dt = (p.created_at || '').slice(0, 16);
        const sup = p.supplier_name ? esc(p.supplier_name) : 'Direct Restock';
        return '<div class="list-row">' +
          '<div style="flex:1;min-width:0">' +
            '<div class="tnum" style="font-weight:700">' + esc(p.purchase_no) + '</div>' +
            '<div style="font-size:0.78rem;color:var(--color-muted-fg)">' + esc(dt) + ' · ' + sup + (p.supplier_invoice_no ? ' · #' + esc(p.supplier_invoice_no) : '') + '</div>' +
          '</div>' +
          '<div class="tnum" style="font-weight:700">₹' + Number(p.total_cost || 0).toFixed(2) + '</div>' +
          '<button type="button" class="btn secondary sm" onclick="viewPurchaseReceipt(' + p.id + ')">View</button>' +
        '</div>';
      }).join('');
      return;
    }
    const sales = await api('/api/sales?' + params.toString());
    if (!sales || sales.length === 0) {
      receiptsList.innerHTML = '<div class="cart-empty">No matching invoices found.</div>';
      return;
    }
    receiptsList.innerHTML = sales.map(s => {
      const dt = (s.created_at || '').slice(0, 16);
      const cust = s.customer_name ? esc(s.customer_name) : 'Walk-in';
      return '<div class="list-row">' +
        '<div style="flex:1;min-width:0">' +
          '<div class="tnum" style="font-weight:700">' + esc(s.invoice_no) + '</div>' +
          '<div style="font-size:0.78rem;color:var(--color-muted-fg)">' + esc(dt) + ' · ' + cust + ' · ' + esc((s.payment_type || '').toUpperCase()) + '</div>' +
        '</div>' +
        '<div class="tnum" style="font-weight:700">₹' + Number(s.total || 0).toFixed(2) + '</div>' +
        '<button type="button" class="btn secondary sm" onclick="viewReceipt(' + s.id + ')">View</button>' +
      '</div>';
    }).join('');
  } catch (e) {
    rMsg.textContent = 'Error loading receipts: ' + e.message;
    rMsg.style.color = '#DC2626';
  }
}

window.deletePurchaseReceipt = (purchaseId, purchaseNo) => {
  requestOwnerPin((pin) => {
    let forceDelete = false;
    openModal({
      title: 'Delete Purchase ' + (purchaseNo || ''),
      submitLabel: 'Delete Purchase',
      submitClass: 'danger',
      bodyHtml:
        '<p style="margin:0;font-size:0.9rem">Delete purchase receipt <strong>' + esc(purchaseNo || ('#' + purchaseId)) + '</strong>? This will subtract the restocked quantities back from inventory.</p>' +
        '<div id="purchase-del-warn" style="display:none;margin-top:10px;padding:8px 10px;border-radius:var(--radius-sm);background:#FEF3C7;border:1px solid #F59E0B;color:#92400E;font-size:0.84rem"></div>',
      onSubmit: async () => {
        try {
          const r = await fetch('/api/purchases/' + purchaseId, {
            method: 'DELETE',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ pin, force: forceDelete }),
          });
          const data = await r.json().catch(() => ({}));
          if (r.status === 409 && data.requiresForce) {
            forceDelete = true;
            const warn = $('purchase-del-warn');
            if (warn) {
              warn.style.display = 'block';
              warn.textContent = '⚠ ' + (data.error || 'Some stock from this purchase was already sold.') + ' Click "Force Delete Anyway" to proceed.';
            }
            const submitBtn = document.querySelector('#modal-overlay button[data-submit], #modal-submit-btn');
            if (submitBtn) submitBtn.textContent = 'Force Delete Anyway';
            return;
          }
          if (!r.ok) {
            showModalError('Delete failed: ' + (data.error || r.status));
            return;
          }
          closeModal();
          loadReceiptsPanel();
          window.__products = await api('/api/products');
          renderProducts(window.__products);
          if (stockPanel && stockPanel.style.display === 'block') loadStockPanel();
          showToast('Purchase receipt deleted & stock reversed', 'info');
        } catch (e) {
          showModalError('Delete failed: ' + e.message);
        }
      }
    });
  });
};

window.viewPurchaseReceipt = async (purchaseId) => {
  try {
    const data = await api('/api/purchases/' + purchaseId);
    const p = data.purchase || {};
    openModal({
      title: 'Purchase ' + (p.purchase_no || ''),
      submitLabel: 'Print Receipt',
      extraFooterHtml:
        '<button type="button" class="btn danger sm" id="deletePurchaseModalBtn">' + ICON_TRASH + ' Delete</button>' +
        '<a href="/labels?purchase=' + encodeURIComponent(p.id) + '" class="btn secondary sm" style="margin-right:auto">' + ICON_BARCODE + ' Print Labels</a>',
      bodyHtml:
        '<div style="font-size:0.8rem;color:var(--color-muted-fg);display:flex;justify-content:space-between;flex-wrap:wrap;gap:6px">' +
          '<span>Supplier: <strong>' + esc(p.supplier_name || 'Direct Restock') + '</strong></span>' +
          '<span class="tnum">' + esc((p.created_at || '').slice(0, 16)) + '</span>' +
        '</div>' +
        '<pre id="modal-receipt" class="receipt-panel" style="margin:0;border:1px solid var(--color-border);border-radius:var(--radius-sm)">' + esc(data.receipt || '') + '</pre>',
      onRender: () => {
        const delBtn = $('deletePurchaseModalBtn');
        if (delBtn) delBtn.onclick = () => window.deletePurchaseReceipt(p.id, p.purchase_no);
      },
      onCancel: () => document.body.classList.remove('printing-modal'),
      onSubmit: async () => {
        await printReceiptText(data.receipt || '', true);
      }
    });
  } catch (e) {
    showToast('Failed to load purchase receipt: ' + e.message, 'error');
  }
};

async function openPurchaseBillModal() {
  const products = window.__products && window.__products.length ? window.__products : await api('/api/products');
  const lines = [];
  openModal({
    title: 'New Purchase / Restock Bill',
    submitLabel: 'Save Purchase Receipt',
    bodyHtml:
      '<div class="form-grid">' +
        '<div class="fld"><label for="pbSupplier">Supplier Name</label><input id="pbSupplier" placeholder="e.g. Sri Murugan Traders"></div>' +
        '<div class="fld"><label for="pbRef">Supplier Bill #</label><input id="pbRef" placeholder="e.g. INV-4421"></div>' +
      '</div>' +
      '<div style="display:flex;gap:6px;align-items:flex-end;flex-wrap:wrap">' +
        '<div class="fld" style="flex:2;min-width:160px"><label for="pbProd">Product</label><select id="pbProd">' +
          products.map(p => '<option value="' + p.id + '" data-cost="' + Number(p.purchase_price || 0) + '" data-unit="' + esc(p.unit) + '" data-name="' + esc(p.name) + '">' + esc(p.name) + ' (' + esc(p.unit) + ')</option>').join('') +
        '</select></div>' +
        '<div class="fld" style="width:82px"><label for="pbQty">Qty</label><input id="pbQty" type="number" step="any" min="0.001" value="1"></div>' +
        '<div class="fld" style="width:96px"><label for="pbCost">Unit Cost ₹</label><input id="pbCost" type="number" step="0.01" min="0" value="' + Number((products[0] && products[0].purchase_price) || 0) + '"></div>' +
        '<button type="button" class="btn secondary sm" id="pbAddLineBtn" style="min-height:42px">+ Add</button>' +
      '</div>' +
      '<div id="pbLines" class="list-panel" style="max-height:170px"></div>' +
      '<div class="tot-row" style="padding:8px 10px;background:var(--color-bg);border:1px solid var(--color-border);border-radius:6px">' +
        '<span>Total Purchase Cost</span><strong class="tnum" id="pbTotalCost">₹0.00</strong>' +
      '</div>',
    onRender: () => {
      const dlg = $('modal-dialog');
      if (dlg) dlg.classList.add('wide');
      const prodSel = $('pbProd');
      const costInp = $('pbCost');
      const qtyInp = $('pbQty');
      const linesEl = $('pbLines');
      const totalEl = $('pbTotalCost');

      function syncDefaultCost() {
        const opt = prodSel.options[prodSel.selectedIndex];
        if (opt) costInp.value = opt.dataset.cost || '0';
      }
      prodSel.onchange = syncDefaultCost;

      function renderLines() {
        if (lines.length === 0) {
          linesEl.innerHTML = '<div class="cart-empty" style="padding:14px">Add products above to build the purchase bill.</div>';
          totalEl.textContent = '₹0.00';
          return;
        }
        let sum = 0;
        linesEl.innerHTML = lines.map((l, idx) => {
          const lt = l.quantity * l.unit_cost;
          sum += lt;
          return '<div class="list-row" style="padding:6px 10px">' +
            '<div style="flex:1;min-width:0"><strong>' + esc(l.name) + '</strong> <span class="tnum" style="font-size:0.8rem;color:var(--color-muted-fg)">' + l.quantity + ' ' + esc(l.unit) + ' × ₹' + l.unit_cost.toFixed(2) + '</span></div>' +
            '<span class="tnum" style="font-weight:700">₹' + lt.toFixed(2) + '</span>' +
            '<button type="button" class="btn icon-btn" data-idx="' + idx + '" aria-label="Remove">' + ICON_CLOSE + '</button>' +
          '</div>';
        }).join('');
        totalEl.textContent = '₹' + sum.toFixed(2);
        linesEl.querySelectorAll('button[data-idx]').forEach(b => {
          b.onclick = () => { lines.splice(Number(b.dataset.idx), 1); renderLines(); };
        });
      }

      $('pbAddLineBtn').onclick = () => {
        const opt = prodSel.options[prodSel.selectedIndex];
        if (!opt) return;
        const pid = Number(opt.value);
        const qty = parseFloat(qtyInp.value);
        const cost = parseFloat(costInp.value) || 0;
        if (isNaN(qty) || qty <= 0) return showModalError('Enter a positive quantity.');
        clearModalError();
        lines.push({ product_id: pid, name: opt.dataset.name || opt.textContent, unit: opt.dataset.unit || '', quantity: qty, unit_cost: cost });
        qtyInp.value = '1';
        renderLines();
      };
      renderLines();
    },
    onSubmit: async () => {
      if (lines.length === 0) return showModalError('Add at least one item to save the purchase bill.');
      try {
        const res = await api('/api/purchases', {
          method: 'POST',
          body: {
            supplier_name: $('pbSupplier').value.trim() || null,
            supplier_invoice_no: $('pbRef').value.trim() || null,
            items: lines.map(l => ({ product_id: l.product_id, quantity: l.quantity, unit_cost: l.unit_cost }))
          }
        });
        closeModal();
        loadStockPanel();
        window.__products = await api('/api/products');
        renderProducts(window.__products);
        showToast('Purchase saved: ' + res.purchase.purchase_no, 'success');
        window.viewPurchaseReceipt(res.purchase.id);
      } catch (e) {
        showModalError('Error: ' + e.message);
      }
    }
  });
}

on('newPurchaseBtn', 'onclick', openPurchaseBillModal);

window.deleteReceipt = (saleId, invoiceNo) => {
  requestOwnerPin((pin) => {
    openModal({
      title: 'Delete Receipt ' + (invoiceNo || ''),
      submitLabel: 'Delete Receipt',
      submitClass: 'danger',
      bodyHtml: '<p style="margin:0;font-size:0.9rem">Delete invoice <strong>' + esc(invoiceNo || ('#' + saleId)) + '</strong>? This will restore item stock and reverse any customer credit from this bill.</p>',
      onSubmit: async () => {
        try {
          await api('/api/sales/' + saleId, { method: 'DELETE', body: { pin } });
          closeModal();
          loadReceiptsPanel();
          window.__products = await api('/api/products');
          renderProducts(window.__products);
          await loadCustomers();
          if (customerPanel.style.display === 'block') loadCustomerPanel();
          showToast('Receipt deleted & stock restored', 'info');
        } catch (e) {
          showModalError('Delete failed: ' + e.message);
        }
      }
    });
  });
};

window.viewReceipt = async (saleId) => {
  try {
    const data = await api('/api/sales/' + saleId);
    const s = data.sale || {};
    customerDisplayMode = 'receipt';
    const rt = String(data.receipt || '')
      .split('\n')
      .filter(line => !/^(Customer:|Phone:)/i.test(line.trim()))
      .join('\n');
    pushCustomerDisplay('receipt', {
      amount: Number(s.total || 0),
      subtotal: Number(s.subtotal || 0),
      tax_amount: Number(s.tax_amount || 0),
      discount_amount: Number(s.discount_amount || 0),
      total: Number(s.total || 0),
      payment_type: s.payment_type || '',
      receipt_title: s.invoice_no || 'Past Receipt',
      receipt_text: rt,
      items: Array.isArray(data.items) ? data.items.map(it => ({ name: it.name, quantity: it.quantity, unit: it.unit, unit_price: it.unit_price, line_total: it.line_total })) : [],
    }, true);
    openModal({
      title: 'Invoice ' + (s.invoice_no || ''),
      submitLabel: 'Print Receipt',
      extraFooterHtml: '<button type="button" class="btn danger sm" id="deleteReceiptModalBtn" style="margin-right:auto">' + ICON_TRASH + ' Delete</button>',
      bodyHtml:
        '<div style="font-size:0.8rem;color:var(--color-muted-fg);display:flex;justify-content:space-between;flex-wrap:wrap;gap:6px">' +
          '<span>Customer: <strong>' + esc(s.customer_name || 'Walk-in') + '</strong></span>' +
          '<span class="tnum">' + esc((s.created_at || '').slice(0, 16)) + '</span>' +
        '</div>' +
        '<pre id="modal-receipt" class="receipt-panel" style="margin:0;border:1px solid var(--color-border);border-radius:var(--radius-sm)">' + esc(data.receipt || '') + '</pre>',
      onRender: () => {
        const delBtn = $('deleteReceiptModalBtn');
        if (delBtn) delBtn.onclick = () => window.deleteReceipt(s.id, s.invoice_no);
      },
      onCancel: () => {
        document.body.classList.remove('printing-modal');
        customerDisplayMode = 'billing';
        pushCustomerDisplayContext(true);
      },
      onSubmit: async () => {
        await printReceiptText(data.receipt || '', true);
      }
    });
  } catch (e) {
    showToast('Failed to load invoice: ' + e.message, 'error');
  }
};

on('rSearch', 'oninput', () => { clearTimeout(window.__rTimer); window.__rTimer = setTimeout(loadReceiptsPanel, 200); });
on('rDate', 'onchange', () => loadReceiptsPanel());
on('rRefresh', 'onclick', () => loadReceiptsPanel());

async function fillNextBarcode(inputEl) {
  try {
    const res = await api('/api/products/next-barcode');
    if (res && res.barcode && inputEl) inputEl.value = res.barcode;
  } catch (e) {
    showToast('Failed to generate barcode: ' + e.message, 'error');
  }
}
on('pGenBarcodeBtn', 'onclick', () => fillNextBarcode($('pBarcode')));
on('eGenBarcodeBtn', 'onclick', () => fillNextBarcode(eBarcode));

function readNonNegNum(el, label, required, msgEl) {
  const raw = (el.value || '').trim();
  if (!raw) {
    if (required) {
      msgEl.textContent = label + ' is required.';
      msgEl.style.color = '#DC2626';
      el.focus();
      return null;
    }
    return 0;
  }
  const n = Number(raw);
  if (!Number.isFinite(n) || n < 0) {
    msgEl.textContent = label + ' must be 0 or greater.';
    msgEl.style.color = '#DC2626';
    el.focus();
    return null;
  }
  return n;
}

function buildProductPayload(prefix, msgEl) {
  const nameEl = $(prefix + 'Name');
  const name = nameEl.value.trim();
  if (!name) {
    msgEl.textContent = 'Name is required.';
    msgEl.style.color = '#DC2626';
    nameEl.focus();
    return null;
  }
  const purchasePrice = readNonNegNum($(prefix + 'PurchasePrice'), 'Purchase price', false, msgEl);
  if (purchasePrice === null) return null;
  const salePrice = readNonNegNum($(prefix + 'SalePrice'), 'Sale price', true, msgEl);
  if (salePrice === null) return null;
  const lowStock = readNonNegNum($(prefix + 'LowStock'), 'Low stock threshold', false, msgEl);
  if (lowStock === null) return null;
  const barcodeEl = $(prefix + 'Barcode');
  const payload = {
    sku: $(prefix + 'Sku').value.trim() || null,
    barcode: barcodeEl ? (barcodeEl.value.trim() || null) : null,
    name,
    category: $(prefix + 'Category').value.trim() || null,
    unit: $(prefix + 'Unit').value,
    purchase_price: purchasePrice,
    sale_price: salePrice,
    low_stock_threshold: lowStock,
    hsn_code: $(prefix + 'Hsn').value.trim() || null,
    bin_location: $(prefix + 'Bin').value.trim() || null,
    icon: $(prefix + 'Icon').value || null
  };
  if (prefix === 'p') {
    const initStock = readNonNegNum($('pInitialStock'), 'Initial stock', false, msgEl);
    if (initStock === null) return null;
    payload.initial_stock = initStock;
  } else {
    payload.active = eActive.value === '1';
  }
  return payload;
}

addProductForm.onsubmit = async (e) => {
  e.preventDefault();
  const payload = buildProductPayload('p', pMsg);
  if (!payload) return;
  try {
    const row = await api('/api/products', { method: 'POST', body: payload });
    ['pSku', 'pBarcode', 'pName', 'pCategory', 'pPurchasePrice', 'pSalePrice', 'pHsn', 'pBin', 'pIcon'].forEach(id => $(id).value = '');
    $('pLowStock').value = '10';
    $('pInitialStock').value = '0';
    window.__products = await api('/api/products');
    renderProducts(window.__products);
    closeProductForm(addProductForm, pMsg);
    showToast('Product added: ' + row.name, 'success');
  } catch (err) {
    pMsg.textContent = 'Error: ' + (err.message || err);
    pMsg.style.color = '#DC2626';
  }
};

on('toggleCustomers', 'onclick', () => {
  const wasOpen = customerPanel.style.display === 'block';
  closeAllPanels();
  if (!wasOpen) {
    customerPanel.style.display = 'block';
    loadCustomerPanel();
  }
});

on('toggleStockBtn', 'onclick', () => {
  const wasOpen = stockPanel.style.display === 'block';
  closeAllPanels();
  if (!wasOpen) {
    stockPanel.style.display = 'block';
    loadStockPanel();
  }
});

async function loadCustomerPanel() {
  try {
    const customers = await api('/api/customers');
    const q = cSearch.value.toLowerCase();
    const filtered = customers.filter(c => c.name.toLowerCase().includes(q) || (c.phone || '').includes(q));
    if (filtered.length === 0) {
      customerList.innerHTML = '<div class="cart-empty">No customers found.</div>';
      return;
    }
    customerList.innerHTML = filtered.map(c => {
      const overLimit = c.credit_limit > 0 && c.credit_balance > c.credit_limit;
      return '<div class="list-row">' +
        '<div style="min-width:0;flex:1"><div style="font-weight:600">' + esc(c.name) + '</div><div style="font-size:0.78rem;color:var(--color-muted-fg)">' + esc(c.phone || 'No phone') + ' · GST: ' + esc(c.tax_id || '-') + '</div></div>' +
        '<div style="text-align:right"><div class="tnum" style="font-weight:700;color:' + (c.credit_balance > 0 ? '#D97706' : '#059669') + '">₹' + c.credit_balance.toFixed(2) + '</div><div class="tnum" style="font-size:0.75rem;color:var(--color-muted-fg)">Limit: ₹' + c.credit_limit.toFixed(2) + (overLimit ? ' (OVER)' : '') + '</div></div>' +
        '<button type="button" class="btn secondary action-menu-btn" title="Customer actions" aria-label="Customer actions for ' + esc(c.name) + '" data-id="' + c.id + '" data-name="' + esc(c.name) + '" data-balance="' + c.credit_balance + '" onclick="openCustomerActionsModal(this.dataset.id, this.dataset.name, this.dataset.balance)">' + ICON_MORE + '</button>' +
        '</div>';
    }).join('');
  } catch (e) {
    cMsg.textContent = 'Error loading customers: ' + e.message;
    cMsg.style.color = '#DC2626';
  }
}

window.openCustomerActionsModal = (customerId, name, balance) => {
  openModal({
    title: name || 'Customer Actions',
    submitLabel: 'Close',
    submitClass: 'secondary',
    bodyHtml:
      '<div style="font-size:0.85rem;color:var(--color-muted-fg)">Balance: <strong class="tnum" style="color:' + (Number(balance) > 0 ? '#D97706' : '#059669') + '">₹' + Number(balance || 0).toFixed(2) + '</strong></div>' +
      '<div style="display:flex;flex-direction:column;gap:8px">' +
        '<button type="button" class="btn primary" id="caPayBtn">' + ICON_TAG + ' Record Payment</button>' +
        '<button type="button" class="btn secondary" id="caEditBtn">' + ICON_EDIT + ' Edit Customer</button>' +
        '<button type="button" class="btn danger" id="caDeleteBtn">' + ICON_TRASH + ' Delete Customer</button>' +
      '</div>',
    onRender: () => {
      const cancelBtn = $('modal-cancel-btn');
      if (cancelBtn) cancelBtn.style.display = 'none';
      $('caPayBtn').onclick = () => { closeModal(); window.payCustomer(customerId, name, balance); };
      $('caEditBtn').onclick = () => { closeModal(); window.openEditCustomerModal(customerId); };
      $('caDeleteBtn').onclick = () => { closeModal(); window.deleteCustomer(customerId, name); };
    },
    onSubmit: async () => { closeModal(); }
  });
};

window.openEditCustomerModal = async (customerId) => {
  try {
    const customers = await api('/api/customers');
    const c = customers.find(x => Number(x.id) === Number(customerId));
    if (!c) return showToast('Customer not found', 'error');
    openModal({
      title: 'Edit Customer',
      submitLabel: 'Save Changes',
      bodyHtml:
        '<div class="fld"><label for="ecName">Name <span class="req">*</span></label><input id="ecName" value="' + esc(c.name || '') + '" required></div>' +
        '<div class="fld"><label for="ecPhone">Phone</label><input id="ecPhone" type="tel" value="' + esc(c.phone || '') + '"></div>' +
        '<div class="fld"><label for="ecAddress">Address</label><input id="ecAddress" value="' + esc(c.address || '') + '"></div>' +
        '<div class="form-grid">' +
          '<div class="fld"><label for="ecGst">GSTIN (optional)</label><input id="ecGst" value="' + esc(c.tax_id || '') + '"></div>' +
          '<div class="fld"><label for="ecLimit">Credit Limit (₹)</label><input id="ecLimit" type="number" step="0.01" value="' + Number(c.credit_limit || 0) + '"></div>' +
        '</div>',
      onSubmit: async () => {
        const name = $('ecName').value.trim();
        if (!name) return showModalError('Customer name is required.');
        try {
          await api('/api/customers/' + customerId, {
            method: 'PUT',
            body: {
              name,
              phone: $('ecPhone').value.trim() || null,
              address: $('ecAddress').value.trim() || null,
              tax_id: $('ecGst').value.trim() || null,
              credit_limit: parseFloat($('ecLimit').value) || 0
            }
          });
          closeModal();
          loadCustomerPanel();
          await loadCustomers();
          showToast('Customer updated: ' + name, 'success');
        } catch (e) {
          showModalError('Failed to update customer: ' + e.message);
        }
      }
    });
  } catch (e) {
    showToast('Error loading customer: ' + e.message, 'error');
  }
};

window.deleteCustomer = (customerId, name) => {
  openModal({
    title: 'Delete Customer',
    submitLabel: 'Delete',
    submitClass: 'danger',
    bodyHtml: '<p style="margin:0;font-size:0.9rem">Delete <strong>' + esc(name || 'Customer') + '</strong>? Customers with existing receipts or credit balance cannot be deleted.</p>',
    onSubmit: async () => {
      try {
        await api('/api/customers/' + customerId, { method: 'DELETE' });
        if (String(selectedCustomerId) === String(customerId)) selectedCustomerId = null;
        closeModal();
        loadCustomerPanel();
        loadCustomers();
        showToast('Customer deleted', 'info');
      } catch (e) {
        let msg = e.message;
        try { msg = JSON.parse(msg).error || msg; } catch {}
        showModalError(msg);
      }
    }
  });
};

window.payCustomer = (customerId, name, balance) => {
  openModal({
    title: 'Record Customer Payment',
    submitLabel: 'Record Payment',
    bodyHtml:
      '<div style="font-size:0.875rem;color:var(--color-muted-fg)">Customer: <strong>' + esc(name || '') + '</strong> (Due: <strong class="tnum">₹' + Number(balance || 0).toFixed(2) + '</strong>)</div>' +
      '<div class="fld"><label for="payCustAmt">Payment Amount (₹)</label><input id="payCustAmt" type="number" step="0.01" min="0.01" value="' + (balance > 0 ? Number(balance).toFixed(2) : '') + '" required></div>',
    onSubmit: async () => {
      const amt = parseFloat($('payCustAmt').value);
      if (isNaN(amt) || amt <= 0) return showModalError('Enter a valid positive amount.');
      try {
        await api('/api/customers/' + customerId + '/credit', { method: 'POST', body: { amount: amt, type: 'payment', note: 'Cash/card payment received' } });
        closeModal();
        loadCustomerPanel();
        loadCustomers();
        showToast('Payment of ₹' + amt.toFixed(2) + ' recorded', 'success');
      } catch (e) {
        showModalError('Error: ' + e.message);
      }
    }
  });
};

on('cSearch', 'oninput', () => loadCustomerPanel());
on('cRefresh', 'onclick', () => loadCustomerPanel());

// ---------- Stock Management Panel ----------
function closeActionMenus() {
  document.querySelectorAll('.row-actions.open').forEach(function(el) {
    el.classList.remove('open', 'drop-up');
    const trigger = el.querySelector('.action-menu-btn');
    if (trigger) trigger.setAttribute('aria-expanded', 'false');
  });
}

window.toggleActionMenu = (event, btn) => {
  event.stopPropagation();
  const wrap = btn.parentElement;
  const wasOpen = wrap.classList.contains('open');
  closeActionMenus();
  if (!wasOpen) {
    const rect = wrap.getBoundingClientRect();
    if (window.innerHeight - rect.bottom < 170) wrap.classList.add('drop-up');
    wrap.classList.add('open');
    btn.setAttribute('aria-expanded', 'true');
  }
};

window.menuAdjust = btn => { closeActionMenus(); window.adjustStock(btn); };
window.menuEdit = id => { closeActionMenus(); window.openEditProduct(id); };
window.menuLabels = id => { closeActionMenus(); window.location.href = '/labels?product=' + encodeURIComponent(id); };
window.menuDelete = btn => { closeActionMenus(); window.deleteProduct(parseInt(btn.dataset.id, 10), btn.dataset.name); };

document.addEventListener('click', e => {
  if (!e.target.closest || !e.target.closest('.row-actions')) closeActionMenus();
});
document.addEventListener('keydown', e => {
  if (e.key === 'Tab') {
    trapModalFocus(e);
    return;
  }
  if (e.key === 'Escape') {
    closeActionMenus();
    if (modalBackdrop.style.display === 'flex') closeModal();
  }
});

async function loadStockPanel() {
  try {
    const showInactive = $('sShowInactive') && $('sShowInactive').checked;
    const products = await api('/api/products' + (showInactive ? '?include_inactive=1' : ''));
    const q = sSearch.value.toLowerCase();
    const filtered = products.filter(p => p.name.toLowerCase().includes(q) || (p.sku || '').toLowerCase().includes(q) || (p.barcode || '').toLowerCase().includes(q) || (p.category || '').toLowerCase().includes(q));
    if (filtered.length === 0) {
      stockList.innerHTML = '<div class="cart-empty">No products found.</div>';
      return;
    }
    stockList.innerHTML = filtered.map(p => {
      const qty = Number(p.quantity || 0);
      const threshold = Number(p.low_stock_threshold || 0);
      const low = qty <= threshold;
      const inactiveBadge = p.active ? '' : '<span class="badge-inactive">Inactive</span>';
      return '<div class="list-row"' + (p.active ? '' : ' style="opacity:0.72"') + '>' +
        '<div style="flex:1;min-width:0"><div style="font-weight:600">' + esc(p.name) + inactiveBadge + '</div><div style="font-size:0.78rem;color:var(--color-muted-fg)">' + esc(p.sku || '-') + (p.barcode ? ' · <span class="tnum">' + esc(p.barcode) + '</span>' : '') + ' · ' + esc(p.unit) + ' · ' + esc(p.category || '-') + '</div></div>' +
        '<div style="text-align:right;flex:none"><div class="tnum" style="font-weight:700;color:' + (low ? '#D97706' : '#059669') + '">' + qty + ' ' + esc(p.unit) + (low ? ' (LOW)' : '') + '</div><div class="tnum" style="font-size:0.75rem;color:var(--color-muted-fg)">Min: ' + threshold + '</div></div>' +
        '<div class="row-actions">' +
          '<button type="button" class="btn secondary action-menu-btn" title="Product actions" aria-label="Product actions" aria-haspopup="true" aria-expanded="false" onclick="toggleActionMenu(event, this)">' + ICON_MORE + '</button>' +
          '<div class="action-menu" role="menu">' +
            '<button type="button" role="menuitem" data-action="adjust" data-id="' + p.id + '" data-name="' + esc(p.name) + '" data-unit="' + esc(p.unit) + '" onclick="menuAdjust(this)">' + ICON_SCALE + ' Adjust stock</button>' +
            '<button type="button" role="menuitem" data-action="edit" onclick="menuEdit(' + p.id + ')">' + ICON_EDIT + ' Edit product</button>' +
            '<button type="button" role="menuitem" data-action="labels" onclick="menuLabels(' + p.id + ')">' + ICON_BARCODE + ' Print labels</button>' +
            '<button type="button" role="menuitem" data-action="delete" data-id="' + p.id + '" data-name="' + esc(p.name) + '" onclick="menuDelete(this)">' + ICON_TRASH + ' Delete product</button>' +
          '</div>' +
        '</div>' +
        '</div>';
    }).join('');
  } catch (e) {
    sMsg.textContent = 'Error loading stock: ' + e.message;
    sMsg.style.color = '#DC2626';
  }
}

window.adjustStock = (button) => {
  const productId = parseInt(button.dataset.id, 10);
  const unit = button.dataset.unit;
  const pname = button.dataset.name || 'Product';
  openModal({
    title: 'Adjust Stock — ' + pname,
    submitLabel: 'Apply Adjustment',
    bodyHtml:
      '<div class="fld"><label for="adjQty">Quantity Change (+ in / − out) in ' + esc(unit) + '</label><input id="adjQty" type="number" step="0.001" placeholder="e.g. 25 or -5" required></div>' +
      '<div class="fld"><label for="adjReason">Reason</label><select id="adjReason"><option value="purchase">Purchase / Restock</option><option value="adjustment">Manual Adjustment</option><option value="return">Customer Return</option><option value="damage">Damage / Loss</option><option value="sale">Sale Correction</option></select></div>' +
      '<div class="fld"><label for="adjRef">Reference (optional)</label><input id="adjRef" placeholder="Invoice / PO #"></div>',
    onSubmit: async () => {
      const change = parseFloat($('adjQty').value);
      if (isNaN(change) || change === 0) return showModalError('Enter a non-zero quantity change.');
      try {
        const result = await api('/api/stock/adjust', {
          method: 'POST',
          body: { product_id: productId, change_qty: change, reason: $('adjReason').value, reference_id: $('adjRef').value.trim() || null }
        });
        closeModal();
        loadStockPanel();
        window.__products = await api('/api/products');
        renderProducts(window.__products);
        showToast('Stock updated: ' + result.name + ' → ' + result.quantity + ' ' + result.unit, 'success');
      } catch (e) {
        showModalError('Error: ' + e.message);
      }
    }
  });
};

window.openEditProduct = async (id) => {
  try {
    const products = await api('/api/products?include_inactive=1');
    const p = products.find(x => x.id === id);
    if (!p) { sMsg.textContent = 'Product not found'; sMsg.style.color = '#DC2626'; return; }
    eProductId.value = p.id;
    eSku.value = p.sku || '';
    if (eBarcode) eBarcode.value = p.barcode || '';
    eName.value = p.name;
    eCategory.value = p.category || '';
    const unitVal = p.unit || 'piece';
    if (!Array.from(eUnit.options).some(o => o.value === unitVal)) {
      const opt = document.createElement('option');
      opt.value = unitVal;
      opt.textContent = unitVal;
      eUnit.appendChild(opt);
    }
    eUnit.value = unitVal;
    ePurchasePrice.value = p.purchase_price ?? 0;
    eSalePrice.value = p.sale_price ?? 0;
    eLowStock.value = p.low_stock_threshold ?? 0;
    eHsn.value = p.hsn_code || '';
    eBin.value = p.bin_location || '';
    eActive.value = p.active ? '1' : '0';
    setProductIconPreview('eIcon', 'eIconPreview', p.icon || '');
    eMsg.textContent = '';
    const wasStockOpen = stockPanel.style.display === 'block';
    closeAllPanels();
    returnToStockPanel = wasStockOpen;
    editProductForm.style.display = 'block';
    eName.focus();
  } catch (e) {
    sMsg.textContent = 'Error: ' + e.message;
    sMsg.style.color = '#DC2626';
  }
};

window.deleteProduct = (id, name) => {
  openModal({
    title: 'Delete Product',
    submitLabel: 'Delete',
    submitClass: 'danger',
    bodyHtml: '<p style="margin:0;font-size:0.9rem">Delete <strong>' + esc(name) + '</strong>? Products with existing sales history cannot be deleted.</p>',
    onSubmit: async () => {
      try {
        const res = await api('/api/products/' + id, { method: 'DELETE' });
        if (res.success) {
          closeModal();
          loadStockPanel();
          window.__products = await api('/api/products');
          renderProducts(window.__products);
          showToast('Product deleted', 'info');
        } else {
          showModalError(res.error || 'Delete failed');
        }
      } catch (e) {
        showModalError('Error: ' + e.message);
      }
    }
  });
};

editProductForm.onsubmit = async (e) => {
  e.preventDefault();
  const id = parseInt(eProductId.value, 10);
  const payload = buildProductPayload('e', eMsg);
  if (!payload) return;
  try {
    const row = await api('/api/products/' + id, { method: 'PUT', body: payload });
    closeProductForm(editProductForm, eMsg);
    window.__products = await api('/api/products');
    renderProducts(window.__products);
    showToast('Product updated: ' + row.name, 'success');
  } catch (err) {
    eMsg.textContent = 'Error: ' + (err.message || err);
    eMsg.style.color = '#DC2626';
  }
};

on('sSearch', 'oninput', () => loadStockPanel());
on('sShowInactive', 'onchange', () => loadStockPanel());
on('sRefresh', 'onclick', () => loadStockPanel());

load().catch((e) => {
  console.error(e);
  showToast('Failed to load POS data: ' + (e && e.message ? e.message : e), 'error');
});
