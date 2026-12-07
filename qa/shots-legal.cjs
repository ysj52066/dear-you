// Screenshots of the pages Google's OAuth branding form will open.
const path = require('node:path');
const {launch} = require('./browser.cjs');

const BASE = process.env.BASE || 'https://xmascardmaker.com';
const out = p => path.join(__dirname, 'shots', p);

async function main() {
  const browser = await launch();
  try {
    const shoot = async (url, file, width, height, scrollTo = 0) => {
      const page = await browser.newPage('about:blank', width, height);
      await page.send('Page.navigate', {url});
      await page.eval('new Promise(r => document.readyState === "complete" ? r(1) : addEventListener("load", () => r(1)))');
      await page.eval(`document.fonts.ready.then(() => 1)`);
      await new Promise(r => setTimeout(r, 400));
      if (scrollTo) {
        await page.eval(`window.scrollTo(0, ${scrollTo})`);
        await new Promise(r => setTimeout(r, 250));
      }
      await page.shot(out(file));
      console.log(`shot ${file}`);
      page.close();
    };

    await shoot(`${BASE}/privacy/`, 'legal-privacy.png', 1440, 1100);
    await shoot(`${BASE}/privacy/`, 'legal-privacy-body.png', 1440, 1100, 620);
    await shoot(`${BASE}/privacy/`, 'legal-privacy-mobile.png', 390, 1100);
    await shoot(`${BASE}/terms/`, 'legal-terms.png', 1440, 1100);
    await shoot(`${BASE}/`, 'live-home-footer.png', 1440, 1000, 5000);
  } finally {
    await browser.close();
  }
}

main().catch(error => { console.error(error); process.exit(1); });
