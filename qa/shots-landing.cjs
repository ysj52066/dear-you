// Screenshots for eyeballing the marketing pages. Not a regression suite.
const path = require('node:path');
const fs = require('node:fs');
const { launch } = require('./browser.cjs');

const SHOTS = path.join(__dirname, 'shots');
const BASE = process.env.BASE || 'http://127.0.0.1:8787';
const sleep = ms => new Promise(r => setTimeout(r, ms));

(async () => {
  fs.mkdirSync(SHOTS, { recursive: true });
  const browser = await launch();
  try {
    for (const [url, name, width, height] of [
      [`${BASE}/`, 'land-home.png', 1440, 1200],
      [`${BASE}/`, 'land-home-mobile.png', 390, 1400],
      [`${BASE}/christmas-card-messages/`, 'land-messages.png', 1440, 1200],
      [`${BASE}/christmas-surprise-link/`, 'land-surprise.png', 1440, 1000],
    ]) {
      const page = await browser.newPage('about:blank', width, height);
      await page.send('Page.navigate', { url });
      await sleep(1500);
      await page.shot(path.join(SHOTS, name));
      console.log('shot', name);
    }
  } finally {
    await browser.close();
  }
})();
