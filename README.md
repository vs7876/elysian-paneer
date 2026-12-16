# Prestige Elysian paneer orders

A mobile page for Prestige Elysian residents to order Malai Paneer or Low Fat Paneer. The amount is the pack price you set. Residents pay the shown UPI ID, the order is saved to a Google Sheet, and WhatsApp opens a chat with the order number already written.

GitHub Pages hosts only the page. The sheet is updated by a Google Apps Script web app. Change prices, the UPI ID, and the sheet URL in [`js/config.js`](js/config.js).

Residents can order only the pack sizes listed in `js/config.js`. A yellow note stays on the page until the Google Sheet URL is set.

## 1. Set the prices and UPI ID

Open `js/config.js`.

- `prices` lists each pack in grams and its price in rupees. The largest pack is 1,000 g. A larger amount is placed as two orders.
- `upiId` is the account residents pay.
- `payeeName` is the name shown in their UPI app.
- `whatsappNumber` is the mobile number that receives each order.

## 2. Connect the Google Sheet

1. Create a new Google Sheet, for example “Prestige Elysian Paneer Orders”.
2. Choose **Extensions → Apps Script**.
3. Replace the sample code with the contents of [`google-apps-script/Code.gs`](google-apps-script/Code.gs).
4. Choose **Deploy → New deployment**. Click the gear and choose **Web app**.
5. Set **Execute as** to **Me**, and **Who has access** to **Anyone**.
6. Deploy it and allow the requested access to the spreadsheet. That permission is only for your Google account.
7. Copy the web app URL. It ends in `/exec`.
8. Paste it into `appsScriptUrl` in `js/config.js`.

Opening that URL in a browser should show `{"ok":true,"service":"elysian-paneer"}` or download that text. After you edit the script later, deploy a new version. The old URL keeps running the previous code until you do. When an order is submitted, the script checks the sheet for the same flat and collection date. Deploy the latest script or that warning cannot see existing rows. The order is still saved.

Each order is one row on the **Orders** tab: time in IST, order id, delivery date and time, name, mobile, flat, paneer, grams, amount, UPI ID, and whether the resident marked it as paid. If an older script is already deployed, deploy a new version so the sheet no longer expects a rate per kilogram.

After the row is saved, the script emails the order. The address starts as `gs7876.bksc@gmail.com`, set in `NOTIFY.to` at the top of `Code.gs`. Deploy a new version and allow the script to send email. The resident still sees the order as placed if the email cannot be sent.

The first saved order adds a **Settings** tab. Edit a cell there to change the mail without another deploy:

- `notifyEmail` — one address, or several separated by commas
- `notifyEnabled` — `Yes` or `No`
- `notifySubject` — the start of the subject line
- `fromName` — the name shown on the email
- `societyName` and `collectionNote` — lines included in the email

A filled Settings cell is used instead of the matching value in `NOTIFY`.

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
3. The page shows where to pay. Payment is not mandatory Now, it can be done post delivery as well.
4. Submit. The row is added to the sheet first. The page then shows the order number and details, and WhatsApp opens a chat with the number in `js/config.js`. Press send. If the chat does not open, use the button on the confirmation.

## Try it on this computer

```bash
./scripts/start
./scripts/stop
./scripts/restart
```

Start opens http://127.0.0.1:8765/ . Stop turns that local page off. Restart stops it and starts it again. Check the amount maths with:

```bash
npm test
```
