// Edit this file before sharing the page with residents.
//
// prices          Rupees for each pack size, in grams. Only these sizes can be ordered.
// upiId           UPI ID that receives the payment.
// payeeName       Name shown in the resident's UPI app.
// appsScriptUrl   Web app URL from the Google Sheet script. It ends in /exec.
// collectionNote  Where residents collect the paneer.
// whatsappNumber     Mobile number that receives each order on WhatsApp.
// whatsappGroupName  Kept for reference. Orders are sent to whatsappNumber.
// whatsappGroupUrl   Optional invite link: https://chat.whatsapp.com/...
//
// Order email is sent by the Google Sheet script, not by this page.
// Change the address in NOTIFY.to at the top of google-apps-script/Code.gs,
// or on the Settings tab key notifyEmail. Current address: gs7876.bksc@gmail.com

export const CONFIG = {
  societyName: 'Prestige Elysian',
  collectionNote: 'Please collect the paneer from Prestige Elysian, Tower 1, Flat No 1088',
  prices: {
    'Malai Paneer': {
      100: 90,
      200: 180,
      250: 220,
      300: 260,
      400: 340,
      500: 420,
      750: 630,
      1000: 840,
    },
    'Low Fat Paneer': {
      100: 95,
      200: 190,
      250: 235,
      300: 280,
      400: 370,
      500: 460,
      750: 690,
      1000: 920,
    },
  },
  upiId: 'tarunaoberoi@okhdfcbank',
  payeeName: 'Prestige Elysian Paneer',
  appsScriptUrl: 'https://script.google.com/macros/s/AKfycbyvkC2-_S9wslV_hYEpkcM73ZssKu7UA9iI2SnNpSUpXX-RJb39aRWPuMpdtqwJ3kEiYQ/exec',
  whatsappNumber: '9988845200',
  whatsappGroupName: 'PannerOrdersRecord',
  whatsappGroupUrl: 'https://chat.whatsapp.com/JPKZZSMDGr0DNulQhNcja5',
};


