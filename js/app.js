import { CONFIG } from './config.js';
import {
  buildOrder,
  duplicateMessage,
  availableSlots,
  formatDate,
  formatGrams,
  formatInr,
  formatMobile,
  maxPackGrams,
  formatTime,
  isSheetConfigured,
  lookupDuplicate,
  normalizeMobile,
  isUpiConfigured,
  localISODate,
  packsFor,
  previewBill,
  sheetPayload,
  submitToSheet,
  whatsappShareUrl,
  whatsappText,
} from './order.js';

const MEMORY_KEY = 'elysian-paneer-contact';
const THEME_KEY = 'elysian-paneer-theme';
const FIELD_ORDER = ['deliveryDate', 'deliveryTime', 'name', 'mobile', 'flat', 'paneerType', 'quantityGrams'];

const form = document.querySelector('#orderForm');
const setup = document.querySelector('#setup');
const success = document.querySelector('#success');
const successTitle = document.querySelector('#successTitle');
const successLead = document.querySelector('#successLead');
const successId = document.querySelector('#successId');
const successSummary = document.querySelector('#successSummary');
const whatsappLink = document.querySelector('#whatsappLink');
const another = document.querySelector('#another');
const formAlert = document.querySelector('#formAlert');
const amount = document.querySelector('#amount');
const billDetail = document.querySelector('#billDetail');
const upiId = document.querySelector('#upiId');
const copyUpi = document.querySelector('#copyUpi');
const dateSlots = document.querySelector('#dateSlots');
const timeSlots = document.querySelector('#timeSlots');
const timeHint = document.querySelector('#timeHint');
const duplicateNote = document.querySelector('#duplicateNote');
const collectionNote = document.querySelector('#collectionNote');
const themeLight = document.querySelector('#themeLight');
const themeDark = document.querySelector('#themeDark');
const submitButton = document.querySelector('#submitOrder');
const quantityPacks = document.querySelector('#quantityPacks');
const quantityHint = document.querySelector('#quantityHint');
const splitOrder = document.querySelector('#splitOrder');
const deliveryDateInput = document.querySelector('#deliveryDate');
const deliveryTimeInput = document.querySelector('#deliveryTime');
const nameInput = document.querySelector('#name');
const mobileInput = document.querySelector('#mobile');
const flatInput = document.querySelector('#flat');
const paneerTypes = document.querySelector('#paneerTypes');

let submitting = false;
let proceedKey = '';

function applyTheme(theme) {
  const next = theme === 'light' ? 'light' : 'dark';
  document.documentElement.dataset.theme = next;
  const color = document.querySelector('meta[name="theme-color"]');
  if (color) color.content = next === 'light' ? '#f2f2f7' : '#1c1c1e';
  themeLight.setAttribute('aria-pressed', String(next === 'light'));
  themeDark.setAttribute('aria-pressed', String(next === 'dark'));
  try {
    localStorage.setItem(THEME_KEY, next);
  } catch {
    // The chosen mode still applies for this visit.
  }
}

function orderKey(order) {
  return `${String(order.flat).trim().toLowerCase()}|${order.deliveryDate}`;
}

function showDuplicate(message) {
  duplicateNote.hidden = !message;
  duplicateNote.textContent = message || '';
}

function clearDuplicatePrompt() {
  proceedKey = '';
  showDuplicate('');
}

function orderWhatsApp() {
  const digits = normalizeMobile(CONFIG.whatsappNumber);
  return digits ? formatMobile(digits) : String(CONFIG.whatsappNumber || '').trim();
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
    paid: false,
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
    notes.push('Add the society UPI ID in js/config.js.');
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

function shiftDate(iso, days) {
  const [year, month, day] = iso.split('-').map(Number);
  const date = new Date(year, month - 1, day);
  date.setDate(date.getDate() + days);
  return localISODate(date);
}

function dayParts(iso) {
  const [year, month, day] = iso.split('-').map(Number);
  return new Date(year, month - 1, day);
}

function slotChoice(className, name, value, label, detail) {
  const choice = document.createElement('label');
  choice.className = className;
  const input = document.createElement('input');
  input.type = 'radio';
  input.name = name;
  input.value = value;
  const text = document.createElement('span');
  const title = document.createElement('strong');
  title.textContent = label;
  text.append(title);
  if (detail) {
    const sub = document.createElement('small');
    sub.textContent = detail;
    text.append(sub);
  }
  input.setAttribute('aria-label', detail ? `${label}, ${detail}` : label);
  choice.append(input, text);
  return choice;
}

function renderDates() {
  const today = localISODate();
  const selected = deliveryDateInput.value;
  dateSlots.replaceChildren();
  for (let offset = 0; offset < 3; offset += 1) {
    const iso = shiftDate(today, offset);
    const title = offset === 0
      ? 'Today'
      : offset === 1
        ? 'Tomorrow'
        : new Intl.DateTimeFormat('en-IN', { weekday: 'short' }).format(dayParts(iso));
    const detail = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short' }).format(dayParts(iso));
    const choice = slotChoice('day', 'dateChoice', iso, title, detail);
    choice.querySelector('input').checked = iso === selected;
    dateSlots.append(choice);
  }
}

function renderTimes() {
  const slots = availableSlots(deliveryDateInput.value);
  if (!slots.some((slot) => slot.value === deliveryTimeInput.value)) deliveryTimeInput.value = '';
  const selected = deliveryTimeInput.value;
  timeSlots.replaceChildren();
  for (const slot of slots) {
    const choice = slotChoice('time', 'timeChoice', slot.value, slot.label);
    choice.querySelector('input').checked = slot.value === selected;
    timeSlots.append(choice);
  }
  const today = localISODate();
  timeHint.hidden = slots.length > 0 || deliveryDateInput.value !== today;
  timeHint.textContent = "Today's collection times have passed. Choose tomorrow.";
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
    submitButton.textContent = proceedKey ? 'Place order anyway' : 'Submit order';
    return;
  }

  amount.textContent = formatInr(bill.amount);
  billDetail.textContent = `${bill.paneerType} · ${formatGrams(bill.quantityGrams)}`;
  submitButton.textContent = proceedKey
    ? 'Place order anyway'
    : `Submit order · ${formatInr(bill.amount)}`;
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
    ['Pay to', order.upiId],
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
  successId.textContent = `Order number ${order.orderId}`;
  const recipient = orderWhatsApp();
  successLead.textContent = opened
    ? `Order ${order.orderId} is placed. WhatsApp is open with these details for ${recipient}. Press send.`
    : `Order ${order.orderId} is placed.`;
  whatsappLink.href = url;
  whatsappLink.textContent = `Send details to ${recipient}`;
  whatsappLink.hidden = opened;
  fillSummary(order);
  successTitle.focus();
  success.scrollTop = 0;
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
  const field = event?.target?.name;
  if (field === 'flat' || field === 'dateChoice') clearDuplicatePrompt();
  if (!submitting) updateBill();
}

let savedTheme = 'dark';
try {
  if (localStorage.getItem(THEME_KEY) === 'light') savedTheme = 'light';
} catch {
  savedTheme = 'dark';
}
applyTheme(savedTheme);
themeLight.addEventListener('click', () => applyTheme('light'));
themeDark.addEventListener('click', () => applyTheme('dark'));
collectionNote.textContent = CONFIG.collectionNote;
document.querySelector('#societyName').textContent = CONFIG.societyName;
document.title = `${CONFIG.societyName} paneer order`;
upiId.textContent = isUpiConfigured(CONFIG) ? CONFIG.upiId.trim() : 'Not set';
copyUpi.hidden = !isUpiConfigured(CONFIG);
renderDates();
renderTimes();
renderTypes();
renderPacks();
renderSetup();
recallContact();
updateBill();

form.addEventListener('input', refreshFromInput);
form.addEventListener('change', (event) => {
  if (event.target.name === 'paneerType') renderPacks();
  if (event.target.name === 'dateChoice') {
    deliveryDateInput.value = event.target.value;
    renderTimes();
  }
  if (event.target.name === 'timeChoice') deliveryTimeInput.value = event.target.value;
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

  const key = orderKey(built.order);
  if (proceedKey !== key) {
    submitting = true;
    setFormDisabled(true);
    submitButton.textContent = 'Checking…';
    let found = { ok: false };
    try {
      found = await lookupDuplicate(CONFIG.appsScriptUrl, built.order.flat, built.order.deliveryDate);
    } catch {
      found = { ok: false };
    } finally {
      submitting = false;
      setFormDisabled(false);
    }
    if (!found.ok || found.duplicate) {
      proceedKey = key;
      showDuplicate(found.duplicate
        ? duplicateMessage(built.order.flat, formatDate(built.order.deliveryDate), found.count)
        : 'The sheet could not be checked. If you still want to place this order, you can.');
      updateBill();
      duplicateNote.scrollIntoView({ block: 'nearest' });
      return;
    }
  }

  submitting = true;
  const url = whatsappShareUrl(whatsappText(built.order, CONFIG), CONFIG.whatsappNumber);
  const savePromise = submitToSheet(CONFIG.appsScriptUrl, sheetPayload(built.order));
  const popup = openWhatsApp(url);
  setFormDisabled(true);
  submitButton.textContent = 'Saving order…';

  try {
    await savePromise;
    rememberContact(built.order);
    clearDuplicatePrompt();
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
  renderDates();
  renderTimes();
  for (const radio of paneerRadios()) radio.checked = false;
  renderPacks();
  clearFieldErrors();
  formAlert.hidden = true;
  clearDuplicatePrompt();
  renderSetup();
  updateBill();
  document.querySelector('#screen').scrollTop = 0;
  dateSlots.querySelector('input')?.focus();
});
