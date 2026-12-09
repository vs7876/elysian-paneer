/**
 * Prestige Elysian paneer orders.
 *
 * Paste this into Extensions → Apps Script on a Google Sheet.
 * Deploy → New deployment → Web app → Execute as: Me → Who has access: Anyone.
 * Copy the URL that ends in /exec into js/config.js.
 * After any later edit, deploy a new version or the site keeps calling the old one.
 * The first deploy of the email step asks permission to send mail as you.
 */

/**
 * Email sent after each saved order. It is sent by the Google account that
 * owns this script. Edit these values, or edit the Settings tab this script
 * adds to the sheet. A filled Settings cell wins over the value here.
 * Redeploy after editing this block. A Settings tab edit does not need a redeploy.
 * Set enabled to false, or Settings notifyEnabled to No, to stop the email.
 * Separate several addresses with commas.
 */
var NOTIFY = {
  enabled: true,
  to: 'gentlemenpaneeremaildl@googlegroups.com,gs7876.bksc@gmail.com',
  subject: 'New paneer order Received',
  fromName: 'GentlemenPaneer-PrestigeElysian',
  societyName: 'Prestige Elysian',
  collectionNote: 'Please manage the order from https://vs7876.github.io/GentlemenPannerAdmin'
};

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
  var existing = 0;
  try {
    var sheet = ensureSheet_();
    existing = countFlatDate_(sheet, order.flat, order.deliveryDate);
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
  } finally {
    lock.releaseLock();
  }
  var notification = notifyNewOrder_(order, existing);
  return json({
    ok: true,
    orderId: order.orderId,
    duplicate: existing > 0,
    count: existing,
    notification: notification
  });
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

/** Run this once from the Apps Script editor and allow sending email. */
function authorizeEmail() {
  var recipients = notifyRecipients_(NOTIFY.to);
  if (!recipients.length) throw new Error('Add an email address in NOTIFY.to.');
  MailApp.sendEmail({
    to: recipients.join(','),
    subject: 'Paneer order email is working',
    body: 'This Google account can send paneer order emails.',
    name: String(NOTIFY.fromName || 'Paneer orders').slice(0, 70)
  });
}

function notifyNewOrder_(order, existing) {
  try {
    var settings = notifySettings_();
    if (!settings.enabled) return 'skipped';
    var recipients = notifyRecipients_(settings.to);
    if (!recipients.length) return 'skipped';
    MailApp.sendEmail({
      to: recipients.join(','),
      subject: notifySubject_(settings, order),
      body: notifyBody_(settings, order, existing),
      name: String(settings.fromName || 'Paneer orders').slice(0, 70)
    });
    return 'sent';
  } catch (err) {
    return 'failed';
  }
}

function notifySettings_() {
  var settings = {
    enabled: NOTIFY.enabled !== false,
    to: NOTIFY.to,
    subject: NOTIFY.subject || 'New paneer order',
    fromName: NOTIFY.fromName || 'Paneer orders',
    societyName: NOTIFY.societyName || '',
    collectionNote: NOTIFY.collectionNote || ''
  };
  try {
    var ss = SpreadsheetApp.getActiveSpreadsheet();
    var sheet = ss.getSheetByName('Settings');
    if (!sheet) {
      sheet = ss.insertSheet('Settings');
      var seed = [
        ['Key', 'Value'],
        ['notifyEnabled', settings.enabled ? 'Yes' : 'No'],
        ['notifyEmail', String(settings.to || '')],
        ['notifySubject', String(settings.subject || '')],
        ['fromName', String(settings.fromName || '')],
        ['societyName', String(settings.societyName || '')],
        ['collectionNote', String(settings.collectionNote || '')]
      ];
      sheet.getRange(1, 1, seed.length, 2).setValues(seed);
      sheet.getRange(1, 1, 1, 2).setFontWeight('bold');
      sheet.setFrozenRows(1);
      sheet.autoResizeColumns(1, 2);
      return settings;
    }
    var last = sheet.getLastRow();
    if (last < 2) return settings;
    var values = sheet.getRange(2, 1, last - 1, 2).getValues();
    var map = {};
    for (var i = 0; i < values.length; i++) {
      var key = String(values[i][0] || '').trim();
      if (key) map[key] = values[i][1];
    }
    if (String(map.notifyEnabled == null ? '' : map.notifyEnabled).trim() !== '') {
      var flag = String(map.notifyEnabled).trim().toLowerCase();
      settings.enabled = flag === 'yes' || flag === 'true' || flag === '1';
    }
    if (String(map.notifyEmail == null ? '' : map.notifyEmail).trim() !== '') {
      settings.to = String(map.notifyEmail).trim();
    }
    if (String(map.notifySubject == null ? '' : map.notifySubject).trim() !== '') {
      settings.subject = String(map.notifySubject).trim();
    }
    if (String(map.fromName == null ? '' : map.fromName).trim() !== '') {
      settings.fromName = String(map.fromName).trim();
    }
    if (String(map.societyName == null ? '' : map.societyName).trim() !== '') {
      settings.societyName = String(map.societyName).trim();
    }
    if (String(map.collectionNote == null ? '' : map.collectionNote).trim() !== '') {
      settings.collectionNote = String(map.collectionNote).trim();
    }
  } catch (err) {
    return settings;
  }
  return settings;
}

function notifyRecipients_(value) {
  return String(value || '').split(/[,;]+/).map(function (item) {
    return item.trim();
  }).filter(function (item) {
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(item);
  });
}

function notifySubject_(settings, order) {
  var prefix = String(settings.subject || 'New paneer order').trim() || 'New paneer order';
  return (prefix + ' · ' + order.orderId + ' · Flat ' + order.flat).slice(0, 180);
}

function notifyBody_(settings, order, existing) {
  var lines = ['Order ' + order.orderId, ''];
  if (String(settings.societyName || '').trim()) lines.push('Society: ' + String(settings.societyName).trim());
  lines.push('Collection: ' + formatDateLabel_(order.deliveryDate) + ', ' + formatSlot_(order.deliveryTime));
  if (String(settings.collectionNote || '').trim()) lines.push(String(settings.collectionNote).trim());
  lines.push('');
  lines.push('Name: ' + order.name);
  lines.push('Mobile: ' + formatMobile_(order.mobile));
  lines.push('Flat: ' + order.flat);
  lines.push('Paneer: ' + order.paneerType);
  lines.push('Quantity: ' + order.quantityGrams + ' g');
  lines.push('Amount: ' + formatInr_(order.amount));
  lines.push('UPI: ' + order.upiId);
  if (existing > 0) {
    var orders = existing > 1 ? existing + ' orders' : 'an order';
    lines.push('');
    lines.push('Flat ' + order.flat + ' already has ' + orders + ' for ' + formatDateLabel_(order.deliveryDate) + '.');
  }
  return lines.join('\n');
}

function formatDateLabel_(iso) {
  var months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  var parts = String(iso || '').split('-');
  if (parts.length !== 3) return String(iso || '');
  var month = months[Number(parts[1]) - 1];
  var day = Number(parts[2]);
  if (!month || !day) return String(iso || '');
  return day + ' ' + month + ' ' + parts[0];
}

function formatSlot_(value) {
  var labels = { '08:00': '8-10 AM', '13:00': '1-3 PM', '19:00': '7-9 PM' };
  return labels[value] || value;
}

function formatMobile_(digits) {
  var text = String(digits || '');
  if (!/^[6-9]\d{9}$/.test(text)) return text;
  return '+91 ' + text.slice(0, 5) + ' ' + text.slice(5);
}

function formatInr_(amount) {
  var value = Number(amount);
  var text = Math.round(value) === value ? String(Math.round(value)) : value.toFixed(2);
  return '₹' + text;
}

function cleanError(err) {
  return String(err && err.message ? err.message : err).replace(/^Exception:\s*/, '');
}

function json(data) {
  return ContentService
    .createTextOutput(JSON.stringify(data))
    .setMimeType(ContentService.MimeType.JSON);
}
