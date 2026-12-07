#!/usr/bin/env node
// Walks the whole product the way a visitor does: open the site, press send,
// get asked to sign in, sign in, send, then open the link as the recipient and
// break the wax seal.
//
//   npx wrangler dev --port 8788 --var SESSION_SECRET:...   (in another shell)
//   node qa/verify-send-flow.cjs
const fs = require('node:fs');
const path = require('node:path');
const {launch} = require('./browser.cjs');

const BASE = process.env.BASE || 'http://127.0.0.1:8788';
const SHOTS = path.join(__dirname, 'shots');
fs.mkdirSync(SHOTS, {recursive: true});

let passed = 0;
const failures = [];
const check = (name, ok, detail = '') => {
  if (ok) { passed++; console.log(`PASS  ${name}${detail ? '  — ' + detail : ''}`); }
  else { failures.push(name); console.log(`FAIL  ${name}${detail ? '  — ' + detail : ''}`); }
};
const sleep = ms => new Promise(r => setTimeout(r, ms));

async function main() {
  const browser = await launch();
  try {
    const page = await browser.newPage(`${BASE}/make`, 1440, 1000);
    await sleep(1500);

    // 1. A visitor who is not signed in presses "Send as a link".
    // They have just typed something, so the last keystrokes must survive the
    // round trip to Google and land in the card that gets sent.
    await page.eval(`(() => {
      const set = (id, value) => { const el = document.querySelector('#' + id); el.value = value; el.dispatchEvent(new Event('input', {bubbles: true})); };
      set('recipient', 'Maya');
      set('message', 'Merry Christmas from the snowy side of town.');
      return 1;
    })()`);
    await page.click('#save-menu-btn');
    await sleep(300);
    await page.click('#send-btn');
    await sleep(500);
    check('sending without an account opens the sign-in dialog', await page.eval(`document.querySelector('#signin-dialog').open === true`));

    // 2. They sign in with the demo button (stand-in for Google/Apple).
    const hasDemo = await page.eval(`(() => { const d = document.querySelector('#signin-demo'); return Boolean(d) && !d.hidden; })()`);
    check('a sign-in method is offered', hasDemo);
    await page.click('#signin-demo');
    await page.wait('(document.querySelector("#account-btn")?.textContent || "Sign in") !== "Sign in"', 20000);
    check('the header greets the signed-in account', true, await page.eval(`document.querySelector('#account-btn').textContent`));

    // 3. Signing in finishes the send on its own: the click from step 1 is
    // remembered, so nobody has to press "Send & save" a second time.
    let openedByItself = true;
    await page.wait('document.querySelector("#send-dialog").open === true', 25000).catch(() => { openedByItself = false; });
    check('the share dialog opens by itself after signing in', openedByItself,
      openedByItself ? 'no second click' : 'still waiting for #send-dialog');
    const link = await page.eval(`document.querySelector('#send-link').value`);
    check('the card becomes a link', /\/g\/[A-Za-z0-9]+$/.test(link || ''), link);
    check('the draft survives the round trip to the provider',
      await page.eval(`window.WinterLetter.getState().recipient`) === 'Maya',
      await page.eval(`window.WinterLetter.getState().recipient`));
    check('the queued send is cleared once it is used', await page.eval(`localStorage.getItem('ccm-pending-send') === null`));
    await page.shot(path.join(SHOTS, 'send-dialog.png'));

    // 4. The recipient opens it with no account at all.
    // The Worker hands back the PUBLIC_ORIGIN link; follow it on the test host.
    const recipient = await browser.newPage(link.replace(/^https:\/\/xmascardmaker\.com/, BASE), 1440, 1000);
    await sleep(2500);
    check('the recipient sees a sealed envelope', await recipient.eval(`(() => { const s = document.querySelector('#envelope-scene'); return Boolean(s) && !s.hidden; })()`));
    await recipient.click('#seal-open');
    await sleep(2600);
    const opened = await recipient.eval(`(() => {
      const scene = document.body.dataset.scene;
      const hint = (document.querySelector('#envelope-hint') || {}).textContent || '';
      const card = document.querySelector('#card-scene');
      return { scene, hint, cardVisible: Boolean(card) && !card.hidden };
    })()`);
    check('breaking the seal leads to the card', opened.cardVisible || opened.scene === 'card', JSON.stringify(opened));
    await recipient.shot(path.join(SHOTS, 'gift-opened.png'));
    check('no runtime errors on the recipient side', (await recipient.eval(`(window.__errors||[]).length`)) === 0);
  } finally {
    await browser.close();
  }
  console.log(`\n${passed}/${passed + failures.length} passed`);
  if (failures.length) { console.log('failed: ' + failures.join(', ')); process.exit(1); }
}

main().catch(error => { console.error(error); process.exit(1); });

