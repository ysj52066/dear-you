// Live-site screenshots. BASE=https://xmascardmaker.com GIFT_URL=... node qa/shots-live.cjs
const path = require('node:path');
const fs = require('node:fs');
const { launch } = require('./browser.cjs');

const BASE = process.env.BASE || 'https://xmascardmaker.com';
const GIFT = process.env.GIFT_URL || '';
const SHOTS = path.join(__dirname, 'shots');
const sleep = ms => new Promise(r => setTimeout(r, ms));

(async () => {
  fs.mkdirSync(SHOTS, { recursive: true });
  const browser = await launch();
  try {
    const home = await browser.newPage('about:blank', 1440, 1100);
    await home.send('Page.navigate', { url: BASE + '/' });
    await sleep(2200);
    await home.shot(path.join(SHOTS, 'live-home.png'));
    console.log('home', await home.eval('document.title'));

    if (GIFT) {
      const gift = await browser.newPage(GIFT, 1440, 1000);
      await sleep(2500);
      await gift.click('#seal-open');
      await sleep(9000);
      await gift.shot(path.join(SHOTS, 'live-gift.png'));
      console.log('gift', await gift.eval("JSON.stringify({cta:!document.querySelector('#gift-cta').hidden,scene:document.body.dataset.scene})"));

      const giftPhone = await browser.newPage(GIFT, 390, 844);
      await sleep(2600);
      await giftPhone.click('#seal-open');
      await sleep(10000);
      await giftPhone.shot(path.join(SHOTS, 'live-gift-mobile.png'));
      console.log('gift mobile', await giftPhone.eval("JSON.stringify({cta:!document.querySelector('#gift-cta').hidden})"));
    }
  } finally {
    await browser.close();
  }
})();
