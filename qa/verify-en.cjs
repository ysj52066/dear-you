// End-to-end check of the English, Cloudflare-shaped build.
// Usage: node qa/verify-en.cjs   (set CHROME_PATH if Chrome is somewhere odd)
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const { launch } = require('./browser.cjs');

const here = path.join(__dirname, '..');
const shots = path.join(here, 'qa', 'shots');
fs.mkdirSync(shots, { recursive: true });

const results = [];
const check = (name, pass, detail) => {
  results.push({ name, pass, detail });
  console.log(`${pass ? 'PASS' : 'FAIL'}  ${name}${detail ? '  — ' + detail : ''}`);
};

const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

(async () => {
  const server = spawn(process.execPath, [path.join(here, 'server.cjs')], { cwd: here, stdio: 'ignore' });
  await sleep(900);
  const browser = await launch();
  const errors = [];
  try {
    const page = await browser.newPage('about:blank', 1440, 1000);
    await page.send('Page.addScriptToEvaluateOnNewDocument', {
      source: `window.__errors=[];addEventListener('error',e=>window.__errors.push(String(e.message)));addEventListener('unhandledrejection',e=>window.__errors.push(String(e.reason)));`,
    });
    await page.navigate('http://127.0.0.1:8789/make');
    await sleep(1200);

    check('app boots', await page.eval('Boolean(window.WinterLetter)'));
    check('html lang is en', await page.eval('document.documentElement.lang') === 'en');
    check('title is English', /Christmas Card Maker/.test(await page.eval('document.title')));

    const cjk = await page.eval(`(()=>{const t=document.body.innerText;return (t.match(/[\\u4e00-\\u9fa5]/g)||[]).join('')})()`);
    check('no Chinese in rendered text', cjk === '', cjk ? 'found: ' + cjk.slice(0, 40) : 'clean');

    check('tree rendered', await page.eval('window.WinterLetter.getStats().pointCount > 1000'),
      await page.eval('String(window.WinterLetter.getStats().pointCount)'));

    await page.shot(path.join(shots, 'tree-desktop.png'));

    // Editor + all four covers must resolve their art from /art/ files.
    await page.click('#edit-btn');
    await sleep(400);
    await page.shot(path.join(shots, 'editor-desktop.png'));
    for (const cover of ['winter-moonlight', 'gift-atelier', 'snow-town', 'forest-letter']) {
      await page.eval(`document.querySelector('[data-cover="${cover}"]').click()`);
      await sleep(900);
      const loaded = await page.eval(`[...document.querySelectorAll('#cover-art img')].filter(i=>i.complete&&i.naturalWidth>0).length`);
      check(`cover ${cover} art loads`, loaded > 0, `${loaded} image(s)`);
    }

    await page.click('[data-scene="card"]');
    await sleep(700);
    await page.shot(path.join(shots, 'card-desktop.png'));

    const stats = await page.eval('JSON.stringify(window.WinterLetter.getStats().cardRender||{})');
    check('card renderer reports ready', /true/.test(stats), stats.slice(0, 120));

    // Mobile pass
    const mobile = await browser.newPage('http://127.0.0.1:8789/make', 390, 844);
    await sleep(1500);
    await mobile.shot(path.join(shots, 'tree-mobile.png'));
    const overflow = await mobile.eval('document.documentElement.scrollWidth <= window.innerWidth + 2');
    check('no horizontal overflow on mobile', overflow);
    check('mobile app boots', await mobile.eval('Boolean(window.WinterLetter)'));

    const runtimeErrors = await page.eval('window.__errors.join(" | ")');
    check('no runtime errors', !runtimeErrors, runtimeErrors ? String(runtimeErrors).slice(0, 200) : 'clean');

    const weight = await page.eval(`performance.getEntriesByType('resource').reduce((sum,e)=>sum+(e.encodedBodySize||0),0)`);
    check('resources stay under 12 MB', weight < 12 * 1024 * 1024, (weight / 1024 / 1024).toFixed(1) + ' MB');
  } catch (error) {
    check('run completed', false, error.message);
  } finally {
    await browser.close();
    server.kill();
  }
  const failed = results.filter(r => !r.pass);
  console.log(`\n${results.length - failed.length}/${results.length} passed`);
  process.exit(failed.length ? 1 : 0);
})();

