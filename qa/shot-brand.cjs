// Visual check after the brand swap: header wordmark at desktop and phone
// widths, the editor's top line, and the new open-source credit in the footer.
const path = require('node:path');
const {launch} = require('./browser.cjs');

const BASE = process.env.BASE || 'http://127.0.0.1:8788';
const out = name => path.join(__dirname, 'shots', name);

async function main() {
  const browser = await launch();
  try {
    const shoot = async (url, file, width, height, waitFor = 'document.readyState === "complete"', scroll = 0, delay = 500) => {
      const page = await browser.newPage('about:blank', width, height);
      await page.send('Page.navigate', {url});
      await page.wait('document.readyState === "complete"', 20000);
      if (waitFor) await page.wait(waitFor, 20000).catch(() => {});
      await page.eval('document.fonts.ready.then(() => 1)');
      await new Promise(r => setTimeout(r, delay));
      if (scroll) {
        await page.eval(`window.scrollTo(0, ${scroll})`);
        await new Promise(r => setTimeout(r, 300));
      }
      await page.shot(out(file));
      console.log('shot', file);
      page.close();
    };

    await shoot(`${BASE}/`, 'brand-home.png', 1440, 900);
    await shoot(`${BASE}/`, 'brand-home-mobile.png', 390, 844);
    await shoot(`${BASE}/`, 'brand-footer.png', 1440, 900, 'document.readyState === "complete"', 9000);
    await shoot(`${BASE}/make`, 'brand-editor.png', 1440, 900, 'Boolean(window.WinterLetter)', 0, 1200);
  } finally {
    await browser.close();
  }
}

main().catch(error => { console.error(error); process.exit(1); });
