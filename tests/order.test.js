import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';
import { CONFIG } from '../js/config.js';
import {
  buildOrder,
  formatInr,
  formatMobile,
  formatTime,
  isGroupInvite,
  isSheetConfigured,
  isUpiConfigured,
  makeOrderId,
  normalizeMobile,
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
    1000: 840,
  });
  assert.deepEqual(CONFIG.prices['Low Fat Paneer'], {
    100: 95,
    200: 190,
    250: 235,
    300: 280,
    400: 370,
    500: 460,
    1000: 920,
  });
  assert.equal(packPrice(CONFIG, 'Malai Paneer', 150), null);
  assert.equal(packPrice(CONFIG, 'Malai Paneer', 1000), 840);
  assert.equal(packPrice(CONFIG, 'Low Fat Paneer', 150), null);
  assert.equal(packPrice(CONFIG, 'Low Fat Paneer', 1000), 920);
});

test('money and phone formatting', () => {
  assert.match(formatInr(200), /200$/);
  assert.match(formatInr(112.5), /112\.50$/);
  assert.equal(formatMobile('9876543210'), '+91 98765 43210');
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

test('whatsapp message carries the order and opens a chooser', () => {
  const order = buildOrder(validInput, config, '2026-12-07', 0.1).order;
  const text = whatsappText(order, config);
  assert.match(text, /\*Paneer order\* EP-261208-1900/);
  assert.match(text, /Flat: A-1204/);
  assert.match(text, /Qty: 500 g/);
  assert.match(text, /Marked as paid/);
  const url = new URL(whatsappShareUrl(text));
  assert.equal(url.hostname, 'api.whatsapp.com');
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

test('upi payload fits in a QR code', () => {
  const context = {};
  vm.runInNewContext(
    fs.readFileSync(new URL('../vendor/qrcode.js', import.meta.url), 'utf8'),
    context,
  );
  const qrcode = context.qrcode;
  const drawing = qrcode(0, 'M');
  drawing.addData(upiLink({
    upiId: 'society@okaxis',
    payeeName: 'Prestige Elysian Paneer',
    amount: 200,
    note: 'Paneer A-1204',
  }));
  drawing.make();
  const svg = drawing.createSvgTag({ cellSize: 4, margin: 8, scalable: true, alt: 'UPI QR code' });
  assert.match(svg, /<svg/);
  assert.match(svg, /viewBox/);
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
