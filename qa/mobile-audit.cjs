// Mobile audit: 390x844 Chrome with touch, the size of an iPhone 12/13.
// Checks the three surfaces a person actually uses on a phone: the landing
// page, the editor and a received card. Screenshots land in qa/shots.
const fs = require('node:fs');
const path = require('node:path');
const {launch} = require('./browser.cjs');

const BASE = process.env.BASE || 'http://127.0.0.1:8788';
const SHOTS = path.join(__dirname, 'shots');
fs.mkdirSync(SHOTS, {recursive: true});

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

let passed = 0;
const failures = [];
const check = (name, ok, note = '') => {
  if (ok) { passed++; console.log(`PASS  ${name}${note ? '  — ' + note : ''}`); }
  else { failures.push(name); console.log(`FAIL  ${name}${note ? '  — ' + note : ''}`); }
};

async function createCard() {
  const welcome = await fetch(`${BASE}/auth/demo`, {redirect: 'manual'});
  const cookie = (welcome.headers.get('set-cookie') || '').split(';')[0];
  const response = await fetch(`${BASE}/api/cards`, {
    method: 'POST', headers: {'content-type': 'application/json', cookie}, body: JSON.stringify({state: STATE}),
  });
  if (!response.ok) throw new Error('card ' + response.status);
  const card = await response.json();
  return card.url.replace(/^https:\/\/xmascardmaker\.com/, BASE);
}

const metrics = page => page.eval(`(() => {
  const visible = el => { const r = el.getBoundingClientRect(); const s = getComputedStyle(el); return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.display !== 'none'; };
  const small = Array.from(document.querySelectorAll('button, a, input, select'))
    .filter(visible).map(el => { const r = el.getBoundingClientRect(); return {tag: el.tagName, text: (el.innerText || el.getAttribute('aria-label') || el.id || '').trim().slice(0, 28), w: Math.round(r.width), h: Math.round(r.height)}; })
    .filter(x => x.w < 40 || x.h < 40).slice(0, 12);
  const rect = sel => { const el = document.querySelector(sel); if (!el || !visible(el)) return null; const r = el.getBoundingClientRect(); return {x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height)}; };
  return {
    overflow: document.documentElement.scrollWidth - window.innerWidth,
    height: document.documentElement.scrollHeight,
    small,
    canvas: rect('#tree-canvas') || rect('#card-gl') || rect('canvas'),
    masthead: rect('.masthead'),
    dock: rect('.dock'),
    editor: rect('.editor'),
    dialog: rect('dialog[open]'),
    font: getComputedStyle(document.body).fontSize,
  };
})()`);

async function open(browser, url, width = 390, height = 844) {
  const page = await browser.newPage('about:blank', width, height);
  await page.send('Emulation.setTouchEmulationEnabled', {enabled: true, maxTouchPoints: 5});
  await page.send('Page.navigate', {url});
  await new Promise(r => setTimeout(r, 3000));
  return page;
}

(async () => {
  const browser = await launch();
  const cardUrl = await createCard();
  try {
    // Landing page.
    let page = await open(browser, BASE + '/');
    let m = await metrics(page);
    await page.shot(path.join(SHOTS, 'mobile-home.png'));
    check('home has no horizontal overflow', m.overflow <= 0, `overflow ${m.overflow}`);
    check('home header fits the viewport', m.masthead === null || (m.masthead.x >= 0 && m.masthead.x + m.masthead.w <= 390), JSON.stringify(m.masthead));
    console.log('  home small targets:', JSON.stringify(m.small));
    page.close();

    // Editor.
    page = await open(browser, BASE + '/make');
    await page.wait( "Boolean(window.WinterLetter)", 12000);
    await new Promise(r => setTimeout(r, 2500));
    m = await metrics(page);
    await page.shot(path.join(SHOTS, 'mobile-editor.png'));
    check('editor has no horizontal overflow', m.overflow <= 0, `overflow ${m.overflow}`);
    check('editor canvas fills the stage', Boolean(m.canvas) && m.canvas.w >= 300, JSON.stringify(m.canvas));
    check('editor dock stays on screen', Boolean(m.dock) && m.dock.x >= 0 && m.dock.x + m.dock.w <= 390, JSON.stringify(m.dock));
    console.log('  editor small targets:', JSON.stringify(m.small));

    // Sign-in dialog, the gate every sender meets.
    await page.click('#account-btn');
    await new Promise(r => setTimeout(r, 900));
    const signin = await metrics(page);
    await page.shot(path.join(SHOTS, 'mobile-signin.png'));
    check('sign-in dialog fits the viewport', Boolean(signin.dialog) && signin.dialog.w <= 390 && signin.dialog.x >= 0, JSON.stringify(signin.dialog));
    check('sign-in dialog does not overflow', signin.overflow <= 0, `overflow ${signin.overflow}`);
    console.log('  sign-in small targets:', JSON.stringify(signin.small));
    page.close();

    // The same editor on a 320px-wide phone: the masthead is the part that
    // used to wrap, so it gets its own check.
    page = await open(browser, BASE + '/make', 320, 568);
    await page.wait( "Boolean(window.WinterLetter)", 12000);
    await new Promise(r => setTimeout(r, 2000));
    m = await metrics(page);
    await page.shot(path.join(SHOTS, 'mobile-editor-320.png'));
    check('editor fits a 320px phone', m.overflow <= 0, `overflow ${m.overflow}`);
    check('masthead stays one line at 320px', Boolean(m.masthead) && m.masthead.h <= 70 && m.masthead.x >= 0 && m.masthead.x + m.masthead.w <= 320, JSON.stringify(m.masthead));
    page.close();

    // Received card: envelope, seal, open.
    page = await open(browser, cardUrl);
    await page.wait('Boolean(window.WinterLetter)', 12000);
    await new Promise(r => setTimeout(r, 2000));
    await page.shot(path.join(SHOTS, 'mobile-gift-envelope.png'));
    let g = await metrics(page);
    check('gift envelope has no overflow', g.overflow <= 0, `overflow ${g.overflow}`);
    if (await page.eval("Boolean(document.querySelector('#seal-open')) && !document.querySelector('#seal-open').disabled")) {
      await page.click('#seal-open');
      await new Promise(r => setTimeout(r, 4500));
    }
    await page.shot(path.join(SHOTS, 'mobile-gift-card.png'));
    g = await metrics(page);
    check('gift card has no overflow', g.overflow <= 0, `overflow ${g.overflow}`);
    console.log('  open button:', await page.eval("(() => { const b=document.querySelector('#open-btn'); if(!b) return null; const r=b.getBoundingClientRect(); return {text:b.innerText, disabled:b.disabled, x:Math.round(r.x), y:Math.round(r.y), w:Math.round(r.width), h:Math.round(r.height), display:getComputedStyle(b).display, stage:document.querySelector('#card-stage')?.dataset.open}; })()"));
    if (await page.eval("Boolean(document.querySelector('#open-btn')) && !document.querySelector('#open-btn').disabled")) {
      await page.click('#open-btn');
      await new Promise(r => setTimeout(r, 1500));
    }
    await page.shot(path.join(SHOTS, 'mobile-gift-open.png'));
    const opened = await page.eval("({open: document.querySelector('#card-stage')?.dataset.open || '', text: document.querySelector('#letter-message')?.innerText || ''})");
    check('card opens on a phone', opened.open === 'true', JSON.stringify(opened));
    page.close();

    console.log(`\n${passed}/${passed + failures.length} mobile checks passed`);
    if (failures.length) { console.log('failed: ' + failures.join(', ')); process.exitCode = 1; }
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exit(1); });
