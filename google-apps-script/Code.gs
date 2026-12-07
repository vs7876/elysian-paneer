/**
 * Prestige Elysian paneer orders.
 *
 * Paste this into Extensions → Apps Script on a Google Sheet.
 * Deploy → New deployment → Web app → Execute as: Me → Who has access: Anyone.
 * Copy the URL that ends in /exec into js/config.js.
 * After any later edit, deploy a new version or the site keeps calling the old one.
 */

var HEADERS = [
  'Submitted at (IST)',
  'Order id',
  'Delivery date',
  'Delivery time',
  'Name',
  'Mobile',
  'Flat number',
  'Paneer type',
  'Quantity (g)',
  'Amount (₹)',
  'UPI ID',
  'Marked as paid'
];

function doGet(e) {
  try {
    var params = e && e.parameter ? e.parameter : {};
    if (params.flat && params.date) return json(lookupFlatDate_(params.flat, params.date));
    return json({ ok: true, service: 'elysian-paneer' });
  } catch (err) {
    return json({ ok: false, error: cleanError(err) });
  }
}

function doPost(e) {
  try {
    if (!e || !e.postData || !e.postData.contents) {
      return json({ ok: false, error: 'The order could not be read.' });
    }
    return saveOrder(JSON.parse(e.postData.contents));
  } catch (err) {
    return json({ ok: false, error: cleanError(err) });
  }
}

function saveOrder(data) {
  var order = assertOrder(data);
  var lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    var sheet = ensureSheet_();
    var existing = countFlatDate_(sheet, order.flat, order.deliveryDate);
    var row = sheet.getLastRow() + 1;
    sheet.getRange(row, 1, 1, HEADERS.length).setValues([[
      new Date(),
      order.orderId,
      order.deliveryDate,
      order.deliveryTime,
      order.name,
      order.mobile,
      order.flat,
      order.paneerType,
      order.quantityGrams,
      order.amount,
      order.upiId,
      order.paid
    ]]);
    return json({ ok: true, orderId: order.orderId, duplicate: existing > 0, count: existing });
  } finally {
    lock.releaseLock();
  }
}

function assertOrder(data) {
  if (!data || typeof data !== 'object') throw new Error('The order could not be read.');

  var orderId = String(data.orderId || '').trim();
  var deliveryDate = String(data.deliveryDate || '').trim();
  var deliveryTime = String(data.deliveryTime || '').trim();
  var name = safeText_(data.name, 60);
  var mobile = String(data.mobile || '').trim();
  var flat = safeText_(data.flat, 20);
  var paneerType = safeText_(data.paneerType, 40);
  var upiId = safeText_(data.upiId, 80);
  var grams = Number(data.quantityGrams);
  var amount = Number(data.amount);
  var paid = data.paid === 'Yes' ? 'Yes' : '';

  if (!/^EP-\d{6}-\d{4}$/.test(orderId)) throw new Error('The order could not be read.');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(deliveryDate)) throw new Error('Choose a valid delivery date.');
  if (!/^\d{2}:\d{2}$/.test(deliveryTime)) throw new Error('Choose the delivery time.');
  if (name.length < 2) throw new Error('Enter the name for this order.');
  if (!/^[6-9]\d{9}$/.test(mobile)) throw new Error('Enter a 10-digit mobile number.');
  if (!flat) throw new Error('Enter the flat number.');
  if (!paneerType) throw new Error('Choose a paneer type.');
  if (!isFinite(grams) || Math.round(grams) !== grams || grams < 50 || grams > 1000) {
    throw new Error(grams > 1000 ? 'For more than 1,000 g, place two orders.' : 'Choose a pack size.');
  }
  if (!isFinite(amount) || amount <= 0 || amount > 100000) throw new Error('The amount could not be calculated.');
  if (upiId.indexOf('@') < 1) throw new Error('Add the society UPI ID in js/config.js.');
  if (data.paid !== 'Yes' && data.paid !== 'No') throw new Error('The order could not be read.');

  return {
    orderId: orderId,
    deliveryDate: deliveryDate,
    deliveryTime: deliveryTime,
    name: name,
    mobile: mobile,
    flat: flat,
    paneerType: paneerType,
    quantityGrams: grams,
    amount: Math.round(amount * 100) / 100,
    upiId: upiId,
    paid: paid === 'Yes' ? 'Yes' : 'No'
  };
}

function ensureSheet_() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  ss.setSpreadsheetTimeZone('Asia/Kolkata');
  var sheet = ss.getSheetByName('Orders');
  if (!sheet) sheet = ss.insertSheet('Orders');
  if (sheet.getLastRow() === 0) {
    sheet.appendRow(HEADERS);
    sheet.getRange(1, 1, 1, HEADERS.length).setFontWeight('bold');
    sheet.setFrozenRows(1);
    sheet.autoResizeColumns(1, HEADERS.length);
  }
  sheet.getRange('A:A').setNumberFormat('yyyy-mm-dd hh:mm:ss');
  sheet.getRange('B:H').setNumberFormat('@');
  sheet.getRange('I:I').setNumberFormat('#,##0');
  sheet.getRange('J:J').setNumberFormat('#,##0.00');
  sheet.getRange('K:L').setNumberFormat('@');
  return sheet;
}

function lookupFlatDate_(flat, date) {
  var wantedDate = String(date || '').trim();
  if (!normalizeKey_(flat) || !/^\d{4}-\d{2}-\d{2}$/.test(wantedDate)) {
    throw new Error('The order could not be read.');
  }
  var count = countFlatDate_(ensureSheet_(), flat, wantedDate);
  return { ok: true, duplicate: count > 0, count: count };
}

function countFlatDate_(sheet, flat, date) {
  var wantedFlat = normalizeKey_(flat);
  var wantedDate = String(date || '').trim();
  var last = sheet.getLastRow();
  if (last < 2 || !wantedFlat) return 0;
  var values = sheet.getRange(2, 3, last - 1, 5).getValues();
  var count = 0;
  for (var i = 0; i < values.length; i++) {
    if (sheetDate_(values[i][0]) === wantedDate && normalizeKey_(values[i][4]) === wantedFlat) count++;
  }
  return count;
}

function sheetDate_(value) {
  if (Object.prototype.toString.call(value) === '[object Date]' && !isNaN(value.getTime())) {
    return Utilities.formatDate(value, 'Asia/Kolkata', 'yyyy-MM-dd');
  }
  var text = String(value == null ? '' : value).trim();
  var match = /^(\d{4}-\d{2}-\d{2})/.exec(text);
  return match ? match[1] : text;
}

function normalizeKey_(value) {
  return String(value == null ? '' : value).replace(/^'/, '').trim().toLowerCase().replace(/\s+/g, ' ');
}

function safeText_(value, max) {
  var text = String(value == null ? '' : value).trim().slice(0, max);
  if (/^[=+\-@]/.test(text)) return "'" + text;
  return text;
}

function cleanError(err) {
  return String(err && err.message ? err.message : err).replace(/^Exception:\s*/, '');
}

function json(data) {
  return ContentService
    .createTextOutput(JSON.stringify(data))
    .setMimeType(ContentService.MimeType.JSON);
}
