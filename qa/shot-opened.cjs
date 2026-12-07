// Capture the fully opened card, without the recipient CTA (it appears at 9s).
const path = require('node:path');
const fs = require('node:fs');
const { launch } = require('./browser.cjs');

const GIFT = process.env.GIFT_URL;
const OUT = process.env.OUT || path.join(__dirname, '..', 'landing', 'img', 'opened.png');
const sleep = ms => new Promise(r => setTimeout(r, ms));

(async () => {
  if (!GIFT) throw new Error('Set GIFT_URL');
  fs.mkdirSync(path.dirname(OUT), { recursive: true });
  const browser = await launch();
  try {
    const page = await browser.newPage(GIFT, 1440, 1000);
    await sleep(2600);
    await page.click('#seal-open');
    // The envelope animation runs for several seconds; wait it out, then hide
    // the recipient invitation so the marketing shot is just the card.
    await sleep(9500);
    await page.eval("(()=>{const c=document.querySelector('#gift-cta');if(c)c.hidden=true;})()");
    await sleep(400);
    await page.shot(OUT);
    console.log('saved', OUT, await page.eval("JSON.stringify({scene:document.body.dataset.scene,cta:!document.querySelector('#gift-cta').hidden})"));
  } finally {
    await browser.close();
  }
})();
