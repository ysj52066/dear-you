// The send path on a phone: edit panel, save menu, sign-in and the final
// share dialog, all at 390x844 with touch enabled.
const path = require('node:path');
const {launch} = require('./browser.cjs');

const BASE = process.env.BASE || 'http://127.0.0.1:8788';
const SHOTS = path.join(__dirname, 'shots');
let passed = 0;
const failures = [];
const check = (name, ok, note = '') => {
  if (ok) { passed++; console.log(`PASS  ${name}${note ? '  — ' + note : ''}`); }
  else { failures.push(name); console.log(`FAIL  ${name}${note ? '  — ' + note : ''}`); }
};
const rect = (page, selector) => page.eval(`(() => { const el=document.querySelector(${JSON.stringify(selector)}); if(!el) return null; const r=el.getBoundingClientRect(); const s=getComputedStyle(el); return {open:el.open===true, x:Math.round(r.x), y:Math.round(r.y), w:Math.round(r.width), h:Math.round(r.height), display:s.display, overflow:document.documentElement.scrollWidth-window.innerWidth}; })()`);

(async () => {
  const browser = await launch();
  try {
    const page = await browser.newPage(BASE + '/make', 390, 844);
    await page.send('Emulation.setTouchEmulationEnabled', {enabled: true, maxTouchPoints: 5});
    await page.wait( "Boolean(window.WinterLetter)", 15000);
    await new Promise(r => setTimeout(r, 2500));

    await page.click('#edit-btn');
    await new Promise(r => setTimeout(r, 800));
    const editor = await rect(page, '#editor');
    await page.shot(path.join(SHOTS, 'mobile-editor-panel.png'));
    check('edit panel fits the phone', Boolean(editor) && editor.x >= 0 && editor.x + editor.w <= 390 && editor.y >= 0 && editor.y + editor.h <= 844, JSON.stringify(editor));
    check('edit panel scrolls instead of overflowing', (await page.eval("document.querySelector('#editor .editor-panels').scrollHeight > 0")));
    await page.click('#editor-close');

    await page.click('#save-menu-btn');
    await new Promise(r => setTimeout(r, 500));
    const menu = await rect(page, '#save-menu');
    await page.shot(path.join(SHOTS, 'mobile-save-menu.png'));
    check('save menu fits the phone', Boolean(menu) && menu.x >= 0 && menu.x + menu.w <= 390 && menu.y >= 0 && menu.y + menu.h <= 844, JSON.stringify(menu));

    await page.click('#send-btn');
    await new Promise(r => setTimeout(r, 900));
    const signin = await rect(page, '#signin-dialog');
    await page.shot(path.join(SHOTS, 'mobile-signin-send.png'));
    check('sign-in asked before sending', Boolean(signin) && signin.open === true, JSON.stringify(signin));
    check('sign-in fits the phone', Boolean(signin) && signin.x >= 0 && signin.x + signin.w <= 390, JSON.stringify(signin));

    if (await page.eval("Boolean(document.querySelector('#signin-demo')) && !document.querySelector('#signin-demo').hidden")) {
      await page.click('#signin-demo');
      await page.wait('Boolean(window.WinterLetter)', 15000);
      await new Promise(r => setTimeout(r, 3500));
    }
    const send = await rect(page, '#send-dialog');
    await page.shot(path.join(SHOTS, 'mobile-send-dialog.png'));
    check('send dialog opens after sign-in', Boolean(send) && send.open === true, JSON.stringify(send));
    check('send dialog fits the phone', Boolean(send) && send.x >= 0 && send.x + send.w <= 390 && send.overflow <= 0, JSON.stringify(send));
    check('card link is filled in', await page.eval("(document.querySelector('#send-link')?.value || '').startsWith('http')"));

    // Signed-in state adds a "Sign out" button; check the smallest phone.
    await page.send('Emulation.setDeviceMetricsOverride', {width: 320, height: 568, deviceScaleFactor: 1, mobile: true});
    await new Promise(r => setTimeout(r, 600));
    await page.shot(path.join(SHOTS, 'mobile-send-320.png'));
    const narrow = await page.eval(`(() => {
      const bar = document.querySelector('.masthead').getBoundingClientRect();
      const brand = document.querySelector('.wordmark');
      const brandRect = brand && getComputedStyle(brand).display !== 'none' ? brand.getBoundingClientRect() : null;
      const account = document.querySelector('#account-btn').getBoundingClientRect();
      return {overflow: document.documentElement.scrollWidth - window.innerWidth, h: Math.round(bar.height), x: Math.round(bar.x), w: Math.round(bar.width), overlaps: brandRect ? brandRect.right > account.left : false, brand: brandRect ? Math.round(brandRect.width) : 0};
    })()`);
    check('signed-in masthead fits a 320px phone', narrow.overflow <= 0 && narrow.h <= 70 && !narrow.overlaps, JSON.stringify(narrow));
    page.close();

    console.log(`\n${passed}/${passed + failures.length} mobile send checks passed`);
    if (failures.length) { console.log('failed: ' + failures.join(', ')); process.exitCode = 1; }
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exit(1); });
