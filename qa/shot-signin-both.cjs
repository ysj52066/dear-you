// The sign-in dialog with both doors live: Google and the email form.
const path = require('node:path');
const {launch} = require('./browser.cjs');

const BASE = process.env.BASE || 'https://xmascardmaker.com';
const out = name => path.join(__dirname, 'shots', name);

async function main() {
  const browser = await launch();
  try {
    for (const [name, width, height] of [['signin-both.png', 1440, 900], ['signin-both-mobile.png', 390, 844]]) {
      const page = await browser.newPage('about:blank', width, height);
      await page.send('Page.navigate', {url: `${BASE}/make`});
      await page.wait('document.readyState === "complete"', 20000);
      await page.wait('Boolean(window.WinterLetter)', 20000);
      await page.eval(`document.querySelector('#account-btn').click()`);
      await new Promise(r => setTimeout(r, 600));
      await page.shot(out(name));
      console.log('shot', name, await page.eval(`(() => {
        const d = document.querySelector('#signin-dialog');
        const form = document.querySelector('#signin-email-form');
        return JSON.stringify({open: d.open, emailForm: Boolean(form) && !form.hidden, note: document.querySelector('#signin-email-off')?.hidden});
      })()`));
      page.close();
    }
  } finally {
    await browser.close();
  }
}

main().catch(error => { console.error(error); process.exit(1); });
