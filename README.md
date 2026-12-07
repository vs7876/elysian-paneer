# Prestige Elysian paneer orders

A mobile page for Prestige Elysian residents to order Malai Paneer or Low Fat Paneer. The amount is the pack price you set. Residents pay the shown UPI ID, the order is saved to a Google Sheet, and WhatsApp opens with the message ready for the society group.

GitHub Pages hosts only the page. The sheet is updated by a Google Apps Script web app. Change prices, the UPI ID, and the sheet URL in [`js/config.js`](js/config.js).

Residents can order only the pack sizes listed in `js/config.js`. A yellow note stays on the page until the Google Sheet URL is set.

## 1. Set the prices and UPI ID

Open `js/config.js`.

- `prices` lists each pack in grams and its price in rupees. The largest pack is 1,000 g. A larger amount is placed as two orders.
- `upiId` is the account residents pay.
- `payeeName` is the name shown in their UPI app.
- `whatsappGroupName` is the group they should send the order to.
- `whatsappGroupUrl` is optional. Paste a `https://chat.whatsapp.com/...` invite if you want an extra “open the group” button.

## 2. Connect the Google Sheet

1. Create a new Google Sheet, for example “Prestige Elysian Paneer Orders”.
2. Choose **Extensions → Apps Script**.
3. Replace the sample code with the contents of [`google-apps-script/Code.gs`](google-apps-script/Code.gs).
4. Choose **Deploy → New deployment**. Click the gear and choose **Web app**.
5. Set **Execute as** to **Me**, and **Who has access** to **Anyone**.
6. Deploy it and allow the requested access to the spreadsheet. That permission is only for your Google account.
7. Copy the web app URL. It ends in `/exec`.
8. Paste it into `appsScriptUrl` in `js/config.js`.

Opening that URL in a browser should show `{"ok":true,"service":"elysian-paneer"}` or download that text. After you edit the script later, deploy a new version. The old URL keeps running the previous code until you do.

Each order is one row on the **Orders** tab: time in IST, order id, delivery date and time, name, mobile, flat, paneer, grams, amount, UPI ID, and whether the resident marked it as paid. If an older script is already deployed, deploy a new version so the sheet no longer expects a rate per kilogram.

## 3. Publish on GitHub Pages

The files in this repository are the site. No build step is required.

1. Push the `main` branch to GitHub.
2. In the repository, open **Settings → Pages**.
3. Under **Build and deployment**, choose **Deploy from a branch**.
4. Choose branch **main** and folder **/ (root)**, then save.

The page will be at:

https://vs7876.github.io/elysian-paneer/

The UPI ID and the Apps Script URL are visible to anyone who can open the page. That is required for residents to pay and to save an order. Share the link inside the society.

## What a resident does

1. Enter the delivery date and time, name, mobile number, and flat.
2. Choose Malai Paneer or Low Fat Paneer and the quantity in grams.
3. Pay the amount with the UPI ID or the QR code. The QR includes the amount; the UPI app should be checked before paying.
4. Tick **I have paid this amount** if the payment is done. The order can still be submitted without it.
5. Submit. The row is added to the sheet, and WhatsApp opens with the order written out.
6. Choose the society group and press send.

A GitHub Pages site cannot post into a WhatsApp group on its own. WhatsApp opens with the message filled in, and the resident sends it to the group.

## Try it on this computer

```bash
python3 -m http.server 8765
```

Open http://127.0.0.1:8765/ . Check the amount maths with:

```bash
npm test
```

The QR drawing uses Kazuhiko Arase’s MIT-licensed generator in `vendor/qrcode.js`.
