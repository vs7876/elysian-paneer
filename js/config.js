// Edit this file before sharing the page with residents.
//
// prices          Rupees for each pack size, in grams. Only these sizes can be ordered.
// upiId           UPI ID that receives the payment.
// payeeName       Name shown in the resident's UPI app.
// appsScriptUrl   Web app URL from the Google Sheet script. It ends in /exec.
// whatsappGroupName  Group residents should send the order to.
// whatsappGroupUrl   Optional invite link: https://chat.whatsapp.com/...

export const CONFIG = {
  societyName: 'Prestige Elysian',
  prices: {
    'Malai Paneer': {
      100: 90,
      200: 180,
      250: 220,
      300: 260,
      400: 340,
      500: 420,
      1000: 840,
    },
    'Low Fat Paneer': {
      100: 95,
      200: 190,
      250: 235,
      300: 280,
      400: 370,
      500: 460,
      1000: 920,
    },
  },
  upiId: '9900047281@upi',
  payeeName: 'Prestige Elysian Paneer',
  appsScriptUrl: '',
  whatsappGroupName: 'PannerOrdersRecord',
  whatsappGroupUrl: 'https://chat.whatsapp.com/JPKZZSMDGr0DNulQhNcja5',
};
