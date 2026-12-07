// Visual check for the free/recipient-loop UI: chip, sign-in copy, share row,
// and the gift-page invitation. Not a regression suite.
const path = require('node:path');
const fs = require('node:fs');
const { launch } = require('./browser.cjs');

const BASE = process.env.BASE || 'http://127.0.0.1:8787';
const SHOTS = path.join(__dirname, 'shots');
const sleep = ms => new Promise(r => setTimeout(r, ms));

const STATE = {
  recipient: 'Maya', title: 'Merry Christmas, you two', message: 'Thank you for the year, the soup, and the lift to the airport at 5am.',
  sender: 'Jonah', date: '2026-12-25', cover: 'forest-letter', shape: 'classic', topper: 'heart',
  bodyColor: '#1d3b2a', light: '#ffd27a', ornaments: 60, pointSize: 90, brightness: 100, glow: 45,
  ribbon: true, ribbonColor: '#c9a227', ribbonWidth: 60, ribbonLoops: 3.2, ribbonGlow: 80,
  topperColor: '#f2d9a0', topperSize: 100, topperGlow: 80, speed: 100, rotate: true, music: false,
  photos: [], galaxyVisible: true, treeModel: 'spruce',
};

async function createCard() {
  const welcome = await fetch(`${BASE}/auth/demo`, { redirect: 'manual' });
  const cookie = (welcome.headers.get('set-cookie') || '').split(';')[0];
  const response = await fetch(`${BASE}/api/cards`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', cookie },
    body: JSON.stringify({ state: STATE }),
  });
  if (!response.ok) throw new Error('card create failed ' + response.status);
  const card = await response.json();
  return card.url.replace(/^https:\/\/xmascardmaker\.com/, BASE);
}

(async () => {
  fs.mkdirSync(SHOTS, { recursive: true });
  const url = await createCard();
  const browser = await launch();
  try {
    const gift = await browser.newPage(url, 1440, 1000);
    await sleep(2500);
    await gift.click('#seal-open');
    await sleep(9000);
    console.log('cta', await gift.eval("JSON.stringify({cta:document.querySelector('#gift-cta').hidden,env:document.querySelector('#envelope-scene').hidden,scene:document.body.dataset.scene})"));
    await gift.shot(path.join(SHOTS, 'gift-cta.png'));

    const giftMobile = await browser.newPage(url, 390, 844);
    await sleep(2500);
    await giftMobile.click('#seal-open');
    await sleep(4200);
    await giftMobile.shot(path.join(SHOTS, 'gift-cta-mobile.png'));

    const editor = await browser.newPage(`${BASE}/make`, 1440, 1000);
    await sleep(1500);
    await editor.click('#save-menu-btn');
    await sleep(300);
    await editor.click('#send-btn');
    await sleep(700);
    await editor.shot(path.join(SHOTS, 'signin-free.png'));

    // sign in, then open the share dialog
    await editor.click('#signin-demo');
    await editor.wait('document.querySelector("#account-btn").textContent !== "Sign in"', 15000);
    await editor.click('#save-menu-btn');
    await sleep(300);
    await editor.click('#send-btn');
    await editor.wait('document.querySelector("#send-dialog").open === true', 15000);
    await sleep(400);
    await editor.shot(path.join(SHOTS, 'send-share.png'));
    console.log('done', url);
  } finally {
    await browser.close();
  }
})();

