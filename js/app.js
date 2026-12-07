import { CONFIG } from './config.js';
import {
  buildOrder,
  formatDate,
  formatGrams,
  formatInr,
  formatMobile,
  maxPackGrams,
  formatTime,
  isGroupInvite,
  isSheetConfigured,
  isUpiConfigured,
  localISODate,
  packsFor,
  previewBill,
  sheetPayload,
  submitToSheet,
  upiLink,
  whatsappShareUrl,
  whatsappText,
} from './order.js';

const qrcode = globalThis.qrcode;
const MEMORY_KEY = 'elysian-paneer-contact';
const FIELD_ORDER = ['deliveryDate', 'deliveryTime', 'name', 'mobile', 'flat', 'paneerType', 'quantityGrams'];

const form = document.querySelector('#orderForm');
const setup = document.querySelector('#setup');
const success = document.querySelector('#success');
const successTitle = document.querySelector('#successTitle');
const successLead = document.querySelector('#successLead');
const successId = document.querySelector('#successId');
const successSummary = document.querySelector('#successSummary');
const whatsappLink = document.querySelector('#whatsappLink');
const groupLink = document.querySelector('#groupLink');
const another = document.querySelector('#another');
const formAlert = document.querySelector('#formAlert');
const amount = document.querySelector('#amount');
const billDetail = document.querySelector('#billDetail');
const upiId = document.querySelector('#upiId');
const copyUpi = document.querySelector('#copyUpi');
const qrHint = document.querySelector('#qrHint');
const formQr = document.querySelector('#formQr');
const successQr = document.querySelector('#successQr');
const submitButton = document.querySelector('#submitOrder');
const quantityPacks = document.querySelector('#quantityPacks');
const quantityHint = document.querySelector('#quantityHint');
const splitOrder = document.querySelector('#splitOrder');
const deliveryDateInput = document.querySelector('#deliveryDate');
const deliveryTimeInput = document.querySelector('#deliveryTime');
const nameInput = document.querySelector('#name');
const mobileInput = document.querySelector('#mobile');
const flatInput = document.querySelector('#flat');
const paidInput = document.querySelector('#paid');
const paneerTypes = document.querySelector('#paneerTypes');

const qrCache = new WeakMap();
let submitting = false;

if (qrcode?.stringToBytesFuncs?.['UTF-8']) {
  qrcode.stringToBytes = qrcode.stringToBytesFuncs['UTF-8'];
}

function groupName() {
  return String(CONFIG.whatsappGroupName || '').trim() || 'the WhatsApp group';
}

function radioList(field) {
  if (!field) return [];
  return typeof field.length === 'number' && !field.tagName ? [...field] : [field];
}

function paneerRadios() {
  return radioList(form.elements.paneerType);
}

function selectedQuantity() {
  return radioList(form.elements.quantityGrams).find((radio) => radio.checked)?.value || '';
}

function readInput() {
  return {
    deliveryDate: deliveryDateInput.value,
    deliveryTime: deliveryTimeInput.value,
    name: nameInput.value,
    mobile: mobileInput.value,
    flat: flatInput.value,
    paneerType: paneerRadios().find((radio) => radio.checked)?.value || '',
    quantityGrams: selectedQuantity(),
    paid: paidInput.checked,
  };
}

function priceRange(packs) {
  if (!packs.length) return 'No packs';
  const low = packs[0].price;
  const high = packs[packs.length - 1].price;
  if (low === high) return formatInr(low);
  return `${formatInr(low)} – ${formatInr(high)}`;
}

function renderTypes() {
  paneerTypes.replaceChildren();
  Object.keys(CONFIG.prices || {}).forEach((name) => {
    const label = document.createElement('label');
    label.className = 'choice';
    const input = document.createElement('input');
    input.type = 'radio';
    input.name = 'paneerType';
    input.value = name;
    const text = document.createElement('span');
    const title = document.createElement('strong');
    title.textContent = name;
    const price = document.createElement('small');
    price.textContent = priceRange(packsFor(CONFIG, name));
    text.append(title, price);
    label.append(input, text);
    paneerTypes.append(label);
  });
}

function renderPacks() {
  const keep = selectedQuantity();
  const type = paneerRadios().find((radio) => radio.checked)?.value || '';
  const packs = packsFor(CONFIG, type);
  quantityPacks.replaceChildren();
  quantityHint.hidden = packs.length > 0;
  if (!type) quantityHint.textContent = 'Choose a paneer to see the pack sizes.';
  else if (!packs.length) quantityHint.textContent = 'This paneer is not available right now.';

  for (const pack of packs) {
    const label = document.createElement('label');
    label.className = 'pack';
    const input = document.createElement('input');
    input.type = 'radio';
    input.name = 'quantityGrams';
    input.value = String(pack.grams);
    input.checked = String(pack.grams) === keep;
    const text = document.createElement('span');
    const size = document.createElement('strong');
    size.textContent = formatGrams(pack.grams);
    const price = document.createElement('small');
    price.textContent = formatInr(pack.price);
    text.append(size, price);
    label.append(input, text);
    quantityPacks.append(label);
  }
}

function renderSetup() {
  const notes = [];
  if (!isUpiConfigured(CONFIG) || !isSheetConfigured(CONFIG)) {
    notes.push('Do not share this page yet.');
  }
  if (!isUpiConfigured(CONFIG)) {
    notes.push('Add the society UPI ID in js/config.js. The QR code stays hidden until then.');
  }
  if (!isSheetConfigured(CONFIG)) {
    notes.push('Paste the Google Apps Script URL into js/config.js. Orders are not saved until then.');
  }
  setup.replaceChildren();
  for (const note of notes) {
    const paragraph = document.createElement('p');
    paragraph.textContent = note;
    setup.append(paragraph);
  }
  setup.hidden = notes.length === 0;
}

function drawQr(container, link) {
  if (qrCache.get(container) === link) return;
  qrCache.set(container, link);
  if (!link || typeof qrcode !== 'function') {
    container.hidden = true;
    container.replaceChildren();
    return;
  }
  try {
    const drawing = qrcode(0, 'M');
    drawing.addData(link);
    drawing.make();
    container.innerHTML = drawing.createSvgTag({
      cellSize: 4,
      margin: 8,
      scalable: true,
      alt: 'UPI QR code',
      title: 'UPI QR code',
    });
    container.hidden = false;
  } catch {
    container.hidden = true;
    container.replaceChildren();
  }
}

function paymentLink(amountValue, note) {
  return upiLink({
    upiId: CONFIG.upiId.trim(),
    payeeName: CONFIG.payeeName || CONFIG.societyName,
    amount: amountValue,
    note,
  });
}

function updateSplitNote(grams) {
  const maxLabel = formatGrams(maxPackGrams(CONFIG));
  splitOrder.textContent = grams && grams >= maxPackGrams(CONFIG)
    ? `This order is ${maxLabel}. For more than ${maxLabel}, place a second order.`
    : `For more than ${maxLabel}, place two orders.`;
}

function updateBill() {
  const input = readInput();
  const bill = previewBill(input, CONFIG);
  updateSplitNote(bill.quantityGrams);

  if (bill.amount == null) {
    amount.textContent = '—';
    billDetail.textContent = bill.note || 'Choose a pack size.';
    submitButton.textContent = 'Submit order';
    drawQr(formQr, '');
    qrHint.textContent = isUpiConfigured(CONFIG)
      ? 'The QR code appears once the amount is ready.'
      : 'Add a UPI ID in js/config.js to show the QR code.';
    return;
  }

  amount.textContent = formatInr(bill.amount);
  billDetail.textContent = `${bill.paneerType} · ${formatGrams(bill.quantityGrams)}`;
  submitButton.textContent = `Submit order · ${formatInr(bill.amount)}`;
  if (!isUpiConfigured(CONFIG)) {
    drawQr(formQr, '');
    qrHint.textContent = 'Add a UPI ID in js/config.js to show the QR code.';
    return;
  }
  const note = input.flat.trim() ? `Paneer ${input.flat.trim()}` : 'Paneer order';
  drawQr(formQr, paymentLink(bill.amount, note));
  qrHint.textContent = 'This QR includes the amount. Confirm it in your UPI app before you pay.';
}

function clearFieldErrors() {
  for (const node of form.querySelectorAll('.field-error')) {
    node.hidden = true;
    node.textContent = '';
  }
  for (const node of form.querySelectorAll('[aria-invalid="true"]')) {
    node.removeAttribute('aria-invalid');
  }
}

function showFieldErrors(errors) {
  clearFieldErrors();
  let first = null;
  for (const name of FIELD_ORDER) {
    if (!errors[name]) continue;
    const slot = document.getElementById(`${name}Error`);
    if (slot) {
      slot.textContent = errors[name];
      slot.hidden = false;
    }
    const wrap = form.querySelector(`[data-field="${name}"]`);
    if (wrap) wrap.setAttribute('aria-invalid', 'true');
    if (!first) first = wrap?.querySelector('input') || null;
  }
  first?.focus();
}

function showAlert(message) {
  formAlert.textContent = message;
  formAlert.hidden = false;
  formAlert.scrollIntoView({ block: 'nearest' });
}

function setFormDisabled(disabled) {
  for (const element of form.elements) element.disabled = disabled;
}

function fillSummary(order) {
  const rows = [
    ['Delivery', `${formatDate(order.deliveryDate)}, ${formatTime(order.deliveryTime)}`],
    ['Name', order.name],
    ['Flat', order.flat],
    ['Mobile', formatMobile(order.mobile)],
    ['Paneer', `${order.paneerType}, ${formatGrams(order.quantityGrams)}`],
    ['Amount', formatInr(order.amount)],
    ['UPI', order.upiId],
    ['Payment', order.paid ? 'Marked as paid' : 'Not marked as paid'],
  ];
  successSummary.replaceChildren();
  for (const [label, value] of rows) {
    const row = document.createElement('div');
    const term = document.createElement('dt');
    term.textContent = label;
    const detail = document.createElement('dd');
    detail.textContent = value;
    row.append(term, detail);
    successSummary.append(row);
  }
}

function showSuccess(order, url, opened) {
  form.hidden = true;
  setup.hidden = true;
  success.hidden = false;
  successId.textContent = order.orderId;
  const group = groupName();
  successLead.textContent = opened
    ? `WhatsApp should be open with this order. Choose the ${group} group and press send.`
    : `Tap the button, choose the ${group} group, and press send.`;
  whatsappLink.href = url;
  whatsappLink.textContent = `Send to ${group}`;
  fillSummary(order);
  drawQr(successQr, paymentLink(order.amount, `Paneer ${order.flat} ${order.orderId}`));
  if (isGroupInvite(CONFIG.whatsappGroupUrl)) {
    groupLink.href = CONFIG.whatsappGroupUrl;
    groupLink.hidden = false;
  } else {
    groupLink.hidden = true;
  }
  successTitle.focus();
  window.scrollTo(0, 0);
}

function rememberContact(order) {
  try {
    localStorage.setItem(MEMORY_KEY, JSON.stringify({
      name: order.name,
      mobile: order.mobile,
      flat: order.flat,
    }));
  } catch {
    // The order is already saved. Remembering the contact is optional.
  }
}

function recallContact() {
  try {
    const saved = JSON.parse(localStorage.getItem(MEMORY_KEY) || 'null');
    if (!saved || typeof saved !== 'object') return;
    if (saved.name) nameInput.value = saved.name;
    if (saved.mobile) mobileInput.value = saved.mobile;
    if (saved.flat) flatInput.value = saved.flat;
  } catch {
    // Ignore unreadable saved details.
  }
}

async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const input = document.createElement('textarea');
    input.value = text;
    input.setAttribute('readonly', '');
    input.style.position = 'fixed';
    input.style.left = '-999px';
    document.body.append(input);
    input.select();
    let ok = false;
    try {
      ok = document.execCommand('copy');
    } catch {
      ok = false;
    }
    input.remove();
    return ok;
  }
}

function openWhatsApp(url) {
  try {
    const popup = window.open(url, '_blank');
    if (!popup) return null;
    try {
      popup.opener = null;
    } catch {
      // The window can still be closed from this page.
    }
    return popup;
  } catch {
    return null;
  }
}

function refreshFromInput(event) {
  const wrap = event.target.closest?.('[data-field]');
  if (wrap) {
    wrap.removeAttribute('aria-invalid');
    const slot = wrap.querySelector('.field-error');
    if (slot) {
      slot.hidden = true;
      slot.textContent = '';
    }
  }
  if (!formAlert.hidden) formAlert.hidden = true;
  if (!submitting) updateBill();
}

document.querySelector('#societyName').textContent = CONFIG.societyName;
document.title = `${CONFIG.societyName} paneer order`;
upiId.textContent = isUpiConfigured(CONFIG) ? CONFIG.upiId.trim() : 'Not set';
copyUpi.hidden = !isUpiConfigured(CONFIG);
deliveryDateInput.min = localISODate();

renderTypes();
renderPacks();
renderSetup();
recallContact();
updateBill();

deliveryDateInput.addEventListener('focus', () => {
  deliveryDateInput.min = localISODate();
});

form.addEventListener('input', refreshFromInput);
form.addEventListener('change', (event) => {
  if (event.target.name === 'paneerType') renderPacks();
  refreshFromInput(event);
});

copyUpi.addEventListener('click', async () => {
  if (!isUpiConfigured(CONFIG)) return;
  const ok = await copyText(CONFIG.upiId.trim());
  copyUpi.textContent = ok ? 'Copied' : 'Select UPI';
  window.setTimeout(() => {
    copyUpi.textContent = 'Copy';
  }, 1600);
});

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  if (submitting) return;

  const built = buildOrder(readInput(), CONFIG, localISODate());
  if (!built.ok) {
    showFieldErrors(built.errors);
    return;
  }
  if (!isUpiConfigured(CONFIG)) {
    showAlert('Add the society UPI ID in js/config.js before taking payments.');
    return;
  }
  if (!isSheetConfigured(CONFIG)) {
    showAlert('Paste the Google Apps Script URL into js/config.js. This order was not saved.');
    return;
  }

  submitting = true;
  const url = whatsappShareUrl(whatsappText(built.order, CONFIG));
  const savePromise = submitToSheet(CONFIG.appsScriptUrl, sheetPayload(built.order));
  const popup = openWhatsApp(url);
  setFormDisabled(true);
  submitButton.textContent = 'Saving order…';

  try {
    await savePromise;
    rememberContact(built.order);
    showSuccess(built.order, url, Boolean(popup));
  } catch (error) {
    try {
      if (popup && !popup.closed) popup.close();
    } catch {
      // WhatsApp may already have taken the window.
    }
    const message = error instanceof Error ? error.message : 'The order was not saved.';
    showAlert(popup ? `${message} If WhatsApp opened, do not send that message.` : message);
  } finally {
    submitting = false;
    setFormDisabled(false);
    if (success.hidden) updateBill();
  }
});

another.addEventListener('click', () => {
  success.hidden = true;
  form.hidden = false;
  deliveryDateInput.value = '';
  deliveryTimeInput.value = '';
  paidInput.checked = false;
  for (const radio of paneerRadios()) radio.checked = false;
  renderPacks();
  clearFieldErrors();
  formAlert.hidden = true;
  renderSetup();
  updateBill();
  deliveryDateInput.focus();
  window.scrollTo(0, 0);
});
