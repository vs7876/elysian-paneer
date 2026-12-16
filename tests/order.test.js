import assert from 'node:assert/strict';
import test from 'node:test';
import { CONFIG } from '../js/config.js';
import {
  availableSlots,
  buildOrder,
  duplicateMessage,
  formatInr,
  formatMobile,
  formatTime,
  isGroupInvite,
  isSheetConfigured,
  isUpiConfigured,
  lookupDuplicate,
  makeOrderId,
  normalizeMobile,
  savedDuplicateCount,
  packPrice,
  previewBill,
  sheetPayload,
  submitToSheet,
  upiLink,
  whatsappShareUrl,
  whatsappText,
} from '../js/order.js';

const config = CONFIG;

const validInput = {
  deliveryDate: '2026-12-08',
  deliveryTime: '07:30',
  name: 'Asha Menon',
  mobile: '+91 98765-43210',
  flat: 'A-1204',
  paneerType: 'Malai Paneer',
  quantityGrams: '500',
  paid: true,
};

test('pack prices match the society rate card', () => {
  assert.deepEqual(CONFIG.prices['Malai Paneer'], {
    100: 90,
    200: 180,
    250: 220,
    300: 260,
    400: 340,
    500: 420,
    750: 630,
    1000: 840,
  });
  assert.deepEqual(CONFIG.prices['Low Fat Paneer'], {
    100: 95,
    200: 190,
    250: 235,
    300: 280,
    400: 370,
    500: 460,
    750: 690,
    1000: 920,
  });
  assert.equal(packPrice(CONFIG, 'Malai Paneer', 150), null);
  assert.equal(packPrice(CONFIG, 'Malai Paneer', 750), 630);
  assert.equal(packPrice(CONFIG, 'Malai Paneer', 1000), 840);
  assert.equal(packPrice(CONFIG, 'Low Fat Paneer', 150), null);
  assert.equal(packPrice(CONFIG, 'Low Fat Paneer', 750), 690);
  assert.equal(packPrice(CONFIG, 'Low Fat Paneer', 1000), 920);
});

test('today hides collection windows that have already ended', () => {
  const today = '2026-12-07';
  const at = (hour, minute) => new Date(2026, 11, 7, hour, minute);
  assert.deepEqual(availableSlots(today, at(9, 30)).map((slot) => slot.label), ['8-10 AM', '1-3 PM', '7-9 PM']);
  assert.deepEqual(availableSlots(today, at(10, 0)).map((slot) => slot.label), ['1-3 PM', '7-9 PM']);
  assert.deepEqual(availableSlots(today, at(15, 0)).map((slot) => slot.label), ['7-9 PM']);
  assert.deepEqual(availableSlots(today, at(21, 0)).map((slot) => slot.label), []);
  assert.deepEqual(availableSlots('2026-12-08', at(21, 0)).map((slot) => slot.label), ['8-10 AM', '1-3 PM', '7-9 PM']);
});

test('money and phone formatting', () => {
  assert.match(formatInr(200), /200$/);
  assert.match(formatInr(112.5), /112\.50$/);
  assert.equal(formatMobile('9876543210'), '+91 98765 43210');
  assert.equal(formatTime('08:00'), '8-10 AM');
  assert.equal(formatTime('13:00'), '1-3 PM');
  assert.equal(formatTime('19:00'), '7-9 PM');
  assert.equal(formatTime('07:05'), '7:05 AM');
  assert.equal(formatTime('19:30:00'), '7:30 PM');
  assert.equal(formatTime('00:15'), '12:15 AM');
});

test('mobile numbers accept common Indian formats', () => {
  assert.equal(normalizeMobile('9876543210'), '9876543210');
  assert.equal(normalizeMobile('+91 98765 43210'), '9876543210');
  assert.equal(normalizeMobile('09876543210'), '9876543210');
  assert.equal(normalizeMobile('1234567890'), '');
  assert.equal(normalizeMobile('98765'), '');
});

test('a complete order stores the shown amount', () => {
  const result = buildOrder(validInput, config, '2026-12-07', 0.1);
  assert.equal(result.ok, true);
  assert.equal(result.order.orderId, 'EP-261208-1900');
  assert.equal(result.order.mobile, '9876543210');
  assert.equal(result.order.deliveryTime, '07:30');
  assert.equal(result.order.amount, 420);
  assert.equal(result.order.quantityGrams, 500);
  assert.equal(result.order.paid, true);
  assert.equal(sheetPayload(result.order).amount, 420);
  assert.equal('ratePerKg' in sheetPayload(result.order), false);
  assert.equal(sheetPayload(result.order).paid, 'Yes');
});

test('today is allowed and yesterday is not', () => {
  const today = buildOrder({ ...validInput, deliveryDate: '2026-12-07' }, config, '2026-12-07', 0);
  const yesterday = buildOrder({ ...validInput, deliveryDate: '2026-12-06' }, config, '2026-12-07', 0);
  assert.equal(today.ok, true);
  assert.equal(yesterday.ok, false);
  assert.match(yesterday.errors.deliveryDate, /today or a later date/);
});

test('flat numbers can include letters and symbols', () => {
  for (const flat of ['D102', 'd-102', '#D102', 'A/1204', 'Block 2 · 12']) {
    const result = buildOrder({ ...validInput, flat }, config, '2026-12-07', 0);
    assert.equal(result.ok, true, flat);
    assert.equal(result.order.flat, flat);
  }
  assert.equal(buildOrder({ ...validInput, flat: '   ' }, config, '2026-12-07', 0).ok, false);
});

test('empty orders report every missing field', () => {
  const result = buildOrder({}, { prices: {} }, '2026-12-07');
  assert.equal(result.ok, false);
  for (const field of ['deliveryDate', 'deliveryTime', 'name', 'mobile', 'flat', 'paneerType', 'quantityGrams']) {
    assert.ok(result.errors[field], field);
  }
});

test('only listed pack sizes are billed', () => {
  const missing = buildOrder({ ...validInput, paneerType: 'Low Fat Paneer', quantityGrams: '150' }, config, '2026-12-07');
  assert.equal(missing.ok, false);
  assert.match(missing.errors.quantityGrams, /pack size/);
  const preview = previewBill({ paneerType: 'Malai Paneer', quantityGrams: '10' }, config);
  assert.equal(preview.amount, null);
  const bill = previewBill({ paneerType: 'Low Fat Paneer', quantityGrams: '250' }, config);
  assert.equal(bill.amount, 235);
  assert.equal(previewBill({ paneerType: 'Malai Paneer', quantityGrams: '400' }, config).amount, 340);
  assert.equal(previewBill({ paneerType: 'Low Fat Paneer', quantityGrams: '300' }, config).amount, 280);
});

test('upi link keeps the VPA and includes the amount', () => {
  const link = upiLink({
    upiId: 'society@okaxis',
    payeeName: 'Prestige Elysian Paneer',
    amount: 200,
    note: 'Paneer A-1204',
  });
  assert.equal(
    link,
    'upi://pay?pa=society@okaxis&pn=Prestige%20Elysian%20Paneer&cu=INR&am=200.00&tn=Paneer%20A-1204',
  );
});

test('whatsapp message carries the order and opens the configured number', () => {
  const order = buildOrder(validInput, config, '2026-12-07', 0.1).order;
  const text = whatsappText(order, config);
  assert.match(text, /\*Order placed\* EP-261208-1900/);
  assert.match(text, /Flat: A-1204/);
  assert.match(text, /Qty: 500 g/);
  assert.match(text, /Please collect the paneer from Prestige Elysian, Tower 1, Flat No 1088/);
  assert.match(text, /Pay to this UPI/);
  assert.match(text, /Payment is not mandatory Now, it can be done post delivery as well/);
  const url = new URL(whatsappShareUrl(text, config.whatsappNumber));
  assert.equal(url.hostname, 'wa.me');
  assert.equal(url.pathname, `/91${config.whatsappNumber}`);
  assert.match(url.searchParams.get('text'), /A-1204/);
});

test('setup checks reject the placeholder UPI and accept a sheet URL', () => {
  assert.equal(isUpiConfigured({ upiId: 'yourname@upi' }), false);
  assert.equal(isUpiConfigured({ upiId: 'society@okaxis' }), true);
  assert.equal(isSheetConfigured({ appsScriptUrl: '' }), false);
  assert.equal(
    isSheetConfigured({ appsScriptUrl: 'https://script.google.com/macros/s/AKfycbw123_abc-XYZ/exec' }),
    true,
  );
  assert.equal(isGroupInvite('https://chat.whatsapp.com/AbCdEf123'), true);
  assert.equal(isGroupInvite('javascript:alert(1)'), false);
});

test('order ids stay four digits', () => {
  assert.equal(makeOrderId('2026-12-08', 0), 'EP-261208-1000');
  assert.equal(makeOrderId('2026-12-08', 1), 'EP-261208-9999');
});

test('a saved sheet row reports an existing flat and date', () => {
  assert.equal(savedDuplicateCount({ ok: true, orderId: 'EP-261207-1234' }), 0);
  assert.equal(savedDuplicateCount({ ok: true, duplicate: true, count: 1 }), 1);
  assert.equal(savedDuplicateCount({ ok: true, duplicate: true, count: 2 }), 2);
  assert.match(
    duplicateMessage('1042', '7 Dec 2026', 1),
    /Flat 1042 already has an order for 7 Dec 2026\. If you still want to place this order, you can\./,
  );
});

test('sheet lookup asks for the flat and date before an order is saved', async () => {
  const original = globalThis.fetch;
  const calls = [];
  try {
    globalThis.fetch = async (url) => {
      calls.push(String(url));
      return new Response(JSON.stringify({ ok: true, duplicate: true, count: 1 }));
    };
    const found = await lookupDuplicate(
      'https://script.google.com/macros/s/AKfycbw123_abc-XYZ/exec',
      '1042',
      '2026-12-07',
    );
    assert.equal(found.duplicate, true);
    assert.equal(found.count, 1);
    const lookup = new URL(calls[0]);
    assert.equal(lookup.searchParams.get('flat'), '1042');
    assert.equal(lookup.searchParams.get('date'), '2026-12-07');
  } finally {
    globalThis.fetch = original;
  }
});

test('sheet submit posts plain text and reads the JSON result', async (t) => {
  const original = globalThis.fetch;
  t.after(() => {
    globalThis.fetch = original;
  });
  const calls = [];
  globalThis.fetch = async (url, options) => {
    calls.push({ url, options });
    return new Response(JSON.stringify({ ok: true, orderId: 'EP-261208-1900' }), { status: 200 });
  };
  const endpoint = 'https://script.google.com/macros/s/AKfycbw123/exec';
  const result = await submitToSheet(endpoint, { orderId: 'EP-261208-1900' });
  assert.equal(result.ok, true);
  assert.equal(calls[0].options.method, 'POST');
  assert.equal(calls[0].options.redirect, 'follow');
  assert.equal(calls[0].options.headers['Content-Type'], 'text/plain;charset=utf-8');
  assert.deepEqual(JSON.parse(calls[0].options.body), { orderId: 'EP-261208-1900' });
});

test('an HTML response from the sheet becomes a clear error', async (t) => {
  const original = globalThis.fetch;
  t.after(() => {
    globalThis.fetch = original;
  });
  globalThis.fetch = async () => new Response('<html>sign in</html>', { status: 200 });
  await assert.rejects(
    () => submitToSheet('https://script.google.com/macros/s/AKfycbw123/exec', {}),
    /did not accept the order/,
  );
});
