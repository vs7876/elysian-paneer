export function packsFor(config, paneerType) {
  const prices = (config.prices || {})[paneerType] || {};
  return Object.entries(prices)
    .map(([grams, price]) => ({ grams: Number(grams), price: Number(price) }))
    .filter((pack) => Number.isInteger(pack.grams) && pack.grams > 0 && Number.isFinite(pack.price) && pack.price > 0)
    .sort((a, b) => a.grams - b.grams);
}

export function packPrice(config, paneerType, grams) {
  return packsFor(config, paneerType).find((pack) => pack.grams === grams)?.price ?? null;
}

export function maxPackGrams(config) {
  const sizes = Object.values(config.prices || {}).flatMap((table) => Object.keys(table).map(Number));
  return sizes.length ? Math.max(...sizes) : 0;
}

export function formatInr(amount) {
  const value = Number(amount);
  const fractionDigits = Number.isInteger(value) ? 0 : 2;
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: fractionDigits,
    maximumFractionDigits: 2,
  }).format(value);
}

export function formatGrams(grams) {
  return `${new Intl.NumberFormat('en-IN').format(grams)} g`;
}

export function formatMobile(digits) {
  return `+91 ${digits.slice(0, 5)} ${digits.slice(5)}`;
}

export function formatDate(iso) {
  const [year, month, day] = iso.split('-').map(Number);
  return new Intl.DateTimeFormat('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(new Date(year, month - 1, day));
}

export const COLLECTION_SLOTS = [
  { value: '08:00', end: '10:00', label: '8-10 AM' },
  { value: '13:00', end: '15:00', label: '1-3 PM' },
  { value: '17:00', end: '19:00', label: '5-7 PM' },
];

export function availableSlots(date, now = new Date()) {
  if (date !== localISODate(now)) return COLLECTION_SLOTS;
  const nowMinutes = now.getHours() * 60 + now.getMinutes();
  return COLLECTION_SLOTS.filter((slot) => {
    const [hour, minute] = slot.end.split(':').map(Number);
    return nowMinutes < hour * 60 + minute;
  });
}

export function normalizeTime(value) {
  const match = /^(\d{1,2}):(\d{2})(?::\d{2})?$/.exec(String(value || '').trim());
  if (!match) return '';
  const hour = Number(match[1]);
  const minute = Number(match[2]);
  if (hour > 23 || minute > 59) return '';
  return `${String(hour).padStart(2, '0')}:${match[2]}`;
}

export function formatTime(value) {
  const time = normalizeTime(value);
  if (!time) return '';
  const slot = COLLECTION_SLOTS.find((item) => item.value === time);
  if (slot) return slot.label;
  const [hourText, minute] = time.split(':');
  const hour = Number(hourText);
  const period = hour >= 12 ? 'PM' : 'AM';
  const hour12 = hour % 12 || 12;
  return `${hour12}:${minute} ${period}`;
}

export function normalizeMobile(value) {
  let digits = String(value || '').replace(/\D/g, '');
  if (digits.length === 12 && digits.startsWith('91')) digits = digits.slice(2);
  if (digits.length === 11 && digits.startsWith('0')) digits = digits.slice(1);
  if (!/^[6-9]\d{9}$/.test(digits)) return '';
  return digits;
}

export function normalizeQuantity(value) {
  if (typeof value === 'number') return Number.isInteger(value) ? value : null;
  const text = String(value ?? '').trim();
  if (!/^\d+$/.test(text)) return null;
  return Number(text);
}

export function localISODate(now = new Date()) {
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function isRealISODate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split('-').map(Number);
  const date = new Date(year, month - 1, day);
  return date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day;
}

export function makeOrderId(dateIso, roll = Math.random()) {
  const compact = dateIso.replaceAll('-', '').slice(2);
  const safe = Math.min(Math.max(Number(roll) || 0, 0), 0.999999);
  const n = Math.floor(1000 + safe * 9000);
  return `EP-${compact}-${n}`;
}

export function isUpiConfigured(config) {
  const upi = String(config.upiId || '').trim();
  if (!/^[\w.\-]{2,}@[\w.\-]{2,}$/.test(upi)) return false;
  return upi.toLowerCase() !== 'yourname@upi';
}

export function isSheetConfigured(config) {
  return /^https:\/\/script\.google\.com\/macros\/s\/[a-zA-Z0-9_-]+\/exec\/?$/.test(
    String(config.appsScriptUrl || '').trim(),
  );
}

export function isGroupInvite(url) {
  try {
    const parsed = new URL(String(url || ''));
    return parsed.protocol === 'https:' && parsed.hostname === 'chat.whatsapp.com' && parsed.pathname.length > 1;
  } catch {
    return false;
  }
}

export function upiLink({ upiId, payeeName, amount, note }) {
  const pairs = [
    ['pa', upiId],
    ['pn', String(payeeName || 'Paneer').slice(0, 50)],
    ['cu', 'INR'],
  ];
  if (amount > 0) pairs.push(['am', Number(amount).toFixed(2)]);
  if (note) pairs.push(['tn', String(note).slice(0, 80)]);
  const query = pairs
    .map(([key, value]) => `${key}=${encodeURIComponent(value).replace(/%40/g, '@')}`)
    .join('&');
  return `upi://pay?${query}`;
}

export function previewBill(input, config) {
  const paneerType = String(input.paneerType || '');
  const packs = packsFor(config, paneerType);
  const quantityGrams = normalizeQuantity(input.quantityGrams);
  const amount = quantityGrams == null ? null : packPrice(config, paneerType, quantityGrams);
  let note = '';
  if (!paneerType) note = 'Choose a paneer to see the pack sizes.';
  else if (!packs.length) note = 'This paneer is not available right now.';
  else if (quantityGrams != null && amount == null) note = 'Choose a pack size.';
  return {
    paneerType,
    quantityGrams: amount == null ? null : quantityGrams,
    amount,
    note,
  };
}

export function buildOrder(input, config, today, roll) {
  const errors = {};
  const deliveryDate = String(input.deliveryDate || '').trim();
  const deliveryTime = normalizeTime(input.deliveryTime);
  const name = String(input.name || '').trim();
  const mobile = normalizeMobile(input.mobile);
  const flat = String(input.flat || '').trim();
  const paneerType = String(input.paneerType || '').trim();
  const packs = packsFor(config, paneerType);
  const quantityGrams = normalizeQuantity(input.quantityGrams);
  const amount = quantityGrams == null ? null : packPrice(config, paneerType, quantityGrams);

  if (!isRealISODate(deliveryDate)) errors.deliveryDate = 'Choose a valid delivery date.';
  else if (deliveryDate < today) errors.deliveryDate = 'Choose today or a later date.';

  if (!deliveryTime) errors.deliveryTime = 'Choose the delivery time.';
  if (!/^[\p{L}][\p{L} .'-]{1,59}$/u.test(name)) errors.name = 'Enter the name for this order.';
  if (!mobile) errors.mobile = 'Enter a 10-digit mobile number.';
  if (!/^[a-zA-Z0-9][a-zA-Z0-9 /-]{0,19}$/.test(flat)) {
    errors.flat = 'Enter the flat number, such as A-1204.';
  }

  if (!paneerType) errors.paneerType = 'Choose Malai Paneer or Low Fat Paneer.';
  else if (!packs.length) errors.paneerType = 'This paneer is not available right now.';

  if (amount == null) errors.quantityGrams = 'Choose a pack size.';

  if (Object.keys(errors).length) return { ok: false, errors };

  return {
    ok: true,
    errors,
    order: {
      orderId: makeOrderId(deliveryDate, roll),
      deliveryDate,
      deliveryTime,
      name,
      mobile,
      flat,
      paneerType,
      quantityGrams,
      amount,
      upiId: String(config.upiId || '').trim(),
      paid: Boolean(input.paid),
    },
  };
}

export function sheetPayload(order) {
  return {
    orderId: order.orderId,
    deliveryDate: order.deliveryDate,
    deliveryTime: order.deliveryTime,
    name: order.name,
    mobile: order.mobile,
    flat: order.flat,
    paneerType: order.paneerType,
    quantityGrams: order.quantityGrams,
    amount: order.amount,
    upiId: order.upiId,
    paid: order.paid ? 'Yes' : 'No',
  };
}

export function whatsappText(order, config) {
  return [
    `*Order placed* ${order.orderId}`,
    config.societyName,
    '',
    `Name: ${order.name}`,
    `Flat: ${order.flat}`,
    `Mobile: ${formatMobile(order.mobile)}`,
    `Collection: ${formatDate(order.deliveryDate)}, ${formatTime(order.deliveryTime)}`,
    ...(String(config.collectionNote || '').trim() ? [String(config.collectionNote).trim()] : []),
    `Type: ${order.paneerType}`,
    `Qty: ${formatGrams(order.quantityGrams)}`,
    `Amount: ${formatInr(order.amount)}`,
    `Pay to this UPI: ${order.upiId}`,
    'Payment is not mandatory Now, it can be done post delivery as well.',
  ].join('\n');
}

export function duplicateMessage(flat, dateLabel, count) {
  const orders = count > 1 ? `${count} orders` : 'an order';
  return `Flat ${flat} already has ${orders} for ${dateLabel}. If you still want to place this order, you can.`;
}

export async function lookupDuplicate(url, flat, date) {
  const endpoint = String(url || '').trim();
  if (!isSheetConfigured({ appsScriptUrl: endpoint })) return { ok: false };
  let response;
  try {
    const lookup = new URL(endpoint);
    lookup.searchParams.set('flat', String(flat).trim());
    lookup.searchParams.set('date', date);
    response = await fetch(lookup, { method: 'GET', redirect: 'follow' });
  } catch {
    return { ok: false };
  }
  let data;
  try {
    data = JSON.parse(await response.text());
  } catch {
    return { ok: false };
  }
  if (!data || data.ok !== true || typeof data.duplicate !== 'boolean') return { ok: false };
  const count = Number(data.count);
  return { ok: true, duplicate: data.duplicate, count: Number.isFinite(count) && count > 0 ? count : (data.duplicate ? 1 : 0) };
}

export function savedDuplicateCount(result) {
  if (!result || result.duplicate !== true) return 0;
  const count = Number(result.count);
  return Number.isFinite(count) && count > 0 ? count : 1;
}

export function whatsappShareUrl(text, mobile) {
  const digits = normalizeMobile(mobile);
  const encoded = encodeURIComponent(text);
  if (!digits) return `https://wa.me/?text=${encoded}`;
  return `https://wa.me/91${digits}?text=${encoded}`;
}

export async function submitToSheet(url, payload) {
  const endpoint = String(url || '').trim();
  if (!isSheetConfigured({ appsScriptUrl: endpoint })) {
    throw new Error('Paste the Google Apps Script URL into js/config.js. This order was not saved.');
  }

  let response;
  try {
    response = await fetch(endpoint, {
      method: 'POST',
      redirect: 'follow',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(payload),
    });
  } catch {
    throw new Error('Could not reach Google Sheets. Check the connection and try again.');
  }

  let data;
  try {
    data = JSON.parse(await response.text());
  } catch {
    throw new Error(
      'Google Sheets did not accept the order. Deploy the script as a web app that anyone can open, then update js/config.js.',
    );
  }

  if (!data.ok) throw new Error(data.error || 'The order was not saved.');
  return data;
}
