// The sign-in dialog after Apple and demo were removed: Google is the only
// button, the email form is hidden until Resend is configured, and the note
// explains why.
const path = require('node:path');
const {launch} = require('./browser.cjs');

const BASE = process.env.BASE || 'https://xmascardmaker.com';
const out = name => path.join(__dirname, 'shots', name);

async function main() {
  const browser = await launch();
  try {
    for (const [width, height, file] of [[1440, 1000, 'signin-google-only.png'], [390, 900, 'signin-google-only-mobile.png']]) {
      const page = await browser.newPage(`${BASE}/make`, width, height);
      await page.eval('new Promise(r => setTimeout(r, 600))');
      await page.click('#account-btn');
      await page.eval('new Promise(r => setTimeout(r, 400))');
      const state = await page.eval(`(() => ({
        apple: Boolean(document.querySelector('#signin-apple')),
        demoHidden: document.querySelector('#signin-demo').hidden,
        emailHidden: document.querySelector('#signin-email-form').hidden,
        noteHidden: document.querySelector('#signin-email-off').hidden,
        googleHref: document.querySelector('#signin-google').getAttribute('href')
      }))()`);
      console.log(file, JSON.stringify(state));
      await page.shot(out(file));
      page.close();
    }
  } finally {
    await browser.close();
  }
}

main().catch(error => { console.error(error); process.exit(1); });
