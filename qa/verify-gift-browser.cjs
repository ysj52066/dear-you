#!/usr/bin/env node
// Opens a real sent card in Chrome, the way a recipient would. Checks that the
// gift page boots on its own, keeps its envelope and card, hides the editor,
// and leaves a clean console.
//
//   npx wrangler dev --port 8788 --var SESSION_SECRET:...   (in another shell)
//   node qa/verify-gift-browser.cjs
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

const STATE = {
  recipient: 'Maya', sender: 'Noah', title: 'Merry Christmas',
  message: 'I would love to spend\nthis winter with you.', date: '2026-12-25',
  theme: 'rose', shape: 'classic', cover: 'forest-letter', topper: 'star',
  bodyColor: '#d6edff', light: '#fafcff', ribbonColor: '#d6edff', topperColor: '#d8f8ff',
  particleColor: '#eef4f8', sceneBackground: '#040306', sceneHazeColor: '#6d7988',
  galaxyColor: '#dce8ef', ornaments: 44, snow: 100, pointSize: 72, brightness: 100,
  glow: 48, ribbonWidth: 70, ribbonLoops: 5.85, ribbonGlow: 75, topperSize: 75,
  topperGlow: 65, speed: 100, treeScale: 131, sceneHaze: 100, sceneZoom: 100,
  sceneTilt: 43, galaxyDensity: 46, galaxySpeed: 100, particleSize: 100,
  particleSpeed: 100, particleOpacity: 85, particleWind: 0, particleDepth: 100,
  particleMode: 'snow', groundMode: 'snow', ribbon: true, rotate: true, music: false,
  galaxyVisible: true, treeModel: 'spruce', photos: [],
};

async function createCard() {
  const welcome = await fetch(`${BASE}/auth/demo`, {redirect: 'manual'});
  const cookie = (welcome.headers.get('set-cookie') || '').split(';')[0];
  const response = await fetch(`${BASE}/api/cards`, {
    method: 'POST',
    headers: {'content-type': 'application/json', cookie},
    body: JSON.stringify({state: STATE}),
  });
  if (!response.ok) throw new Error('Could not create a card: ' + response.status);
  return response.json();
}

async function inspect(browser, url, width, height, shot) {
  const page = await browser.newPage(url, width, height);
  const errors = [];
  await page.eval(`window.__errors=[];addEventListener('error',e=>__errors.push(String(e.message)));addEventListener('unhandledrejection',e=>__errors.push(String(e.reason&&e.reason.message||e.reason)))`);
  await new Promise(r => setTimeout(r, 2500));
  const report = await page.eval(`(() => {
    const canvas = document.querySelector('canvas');
    const gl = canvas && (canvas.getContext('webgl2') || canvas.getContext('webgl'));
    return {
      mode: document.body.dataset.scene,
      gift: document.body.classList.contains('gift-mode'),
      canvas: canvas ? [canvas.width, canvas.height] : null,
      hasGL: Boolean(gl),
      letterTo: (document.querySelector('#letter-to') || {}).textContent,
      letterTitle: (document.querySelector('#letter-title') || {}).textContent,
      sendHidden: !document.querySelector('#send-btn') || getComputedStyle(document.querySelector('#send-btn')).display === 'none',
      accountHidden: !document.querySelector('#account-btn') || getComputedStyle(document.querySelector('#account-btn')).display === 'none',
      overflow: document.documentElement.scrollWidth - window.innerWidth,
      text: document.body.innerText,
      errors: window.__errors || [],
    };
  })()`);
  if (shot) await page.shot(path.join(SHOTS, shot));
  page.close();
  return report;
}

async function main() {
  const card = await createCard();
  // The Worker advertises PUBLIC_ORIGIN; follow the same slug on the test host.
  card.url = card.url.replace(/^https:\/\/xmascardmaker\.com/, BASE);
  const browser = await launch();
  try {
    const desktop = await inspect(browser, card.url, 1440, 1000, 'gift-desktop.png');
    check('gift page boots with no errors', desktop.errors.length === 0, desktop.errors.join(' | ') || 'clean');
    check('gift page opens on the card', desktop.mode === 'card' || desktop.mode === 'envelope', desktop.mode);
    check('gift page is marked read-only', desktop.gift === true);
    check('webgl scene is live', desktop.hasGL, JSON.stringify(desktop.canvas));
    check('letter greets the recipient', /Maya/.test(desktop.letterTo || ''), desktop.letterTo);
    check('heading is the sender\'s', /Merry Christmas/.test(desktop.letterTitle || ''), desktop.letterTitle);
    check('sending is hidden for the recipient', desktop.sendHidden);
    check('account UI is hidden for the recipient', desktop.accountHidden);
    check('no Chinese on the page', !/[\u4e00-\u9fa5]/.test(desktop.text));

    const mobile = await inspect(browser, card.url, 390, 844, 'gift-mobile.png');
    check('gift page works on mobile', mobile.errors.length === 0 && mobile.overflow <= 0, `overflow ${mobile.overflow}`);
  } finally {
    await browser.close();
  }
  console.log(`\n${passed}/${passed + failures.length} passed`);
  if (failures.length) { console.log('failed: ' + failures.join(', ')); process.exit(1); }
}

main().catch(error => { console.error(error); process.exit(1); });

