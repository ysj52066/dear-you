// Builds the per-page share images. One 1200x630 card per marketing page,
// same paper palette as the site, so a link in iMessage or Slack shows the
// page's own promise instead of the generic tree.
//
//   node qa/make-og.cjs      -> brand/og/*.jpg (build.cjs copies them to dist/og)
const fs = require('node:fs');
const path = require('node:path');
const sharp = require('sharp');
const {launch} = require('./browser.cjs');

const here = path.join(__dirname, '..');
const outDir = path.join(here, 'brand', 'og');
fs.mkdirSync(outDir, {recursive: true});

const font = fs.readFileSync(path.join(here, 'dist/fonts/pinyon-script.ttf')).toString('base64');
const cover = fs.readFileSync(path.join(here, 'dist/og/forest-letter.jpg')).toString('base64');

const CARDS = [
  {
    file: 'interactive.jpg',
    title: 'An interactive Christmas card<br>that opens like a real one',
    sub: 'A wax seal, a paper-cut cover that unfolds, and a tree of light behind the letter.',
  },
  {
    file: 'messages.jpg',
    title: '90 Christmas card messages<br>that sound like a person wrote them',
    sub: 'Family, partners, friends, coworkers, kids, grandparents — plus how to write your own.',
  },
  {
    file: 'surprise.jpg',
    title: 'Send a Christmas surprise<br>as one link',
    sub: 'WhatsApp, iMessage or email. They open it in the browser without an account.',
  },
];

function html(card) {
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><style>
  @font-face{font-family:Pinyon;src:url(data:font/ttf;base64,${font}) format("truetype")}
  *{box-sizing:border-box}
  html,body{margin:0;width:1200px;height:630px;overflow:hidden}
  body{font-family:"Segoe UI",system-ui,sans-serif;background:#faf9f7;color:#241f26}
  .card{display:grid;grid-template-columns:640px 560px;height:100%}
  .left{padding:58px 56px 44px;display:flex;flex-direction:column;background:#faf9f7}
  .brand{font-family:Pinyon,Georgia,serif;font-size:31px;line-height:1}
  .kicker{margin-top:8px;font-size:12.5px;letter-spacing:.15em;text-transform:uppercase;color:#6b6470}
  h1{margin:40px 0 20px;font-size:51px;line-height:1.1;letter-spacing:-.022em;font-weight:600;max-width:540px}
  .sub{font-size:21px;line-height:1.5;color:#6b6470;max-width:520px;margin:0}
  .foot{margin-top:auto;padding-top:18px;border-top:1px solid #e6e0d6;display:flex;justify-content:space-between;font-size:15px;color:#6b6470}
  .foot b{font-weight:600;color:#241f26}
  .right{position:relative;overflow:hidden;background:#0c0b10}
  .right img{width:100%;height:100%;object-fit:cover}

  </style></head><body>
  <div class="card">
    <div class="left">
      <div class="brand">Christmas Card Maker</div>
      <div class="kicker">Free · sent as a link</div>
      <h1>${card.title}</h1>
      <p class="sub">${card.sub}</p>
      <div class="foot"><span><b>xmascardmaker.com</b></span><span>No account to open</span></div>
    </div>
    <div class="right"><img alt="" src="data:image/jpeg;base64,${cover}"></div>
  </div>
  </body></html>`;
}

async function main() {
  const browser = await launch();
  try {
    for (const card of CARDS) {
      const file = path.join(require('node:os').tmpdir(), `og-${card.file.replace('.jpg', '')}.html`);
      fs.writeFileSync(file, html(card));
      const page = await browser.newPage('about:blank', 1215, 630);
      await page.send('Page.navigate', {url: 'file:///' + file.replaceAll('\\', '/')});
      await page.wait('document.readyState === "complete"', 15000);
      await page.eval('document.fonts.ready.then(() => 1)');
      await new Promise(r => setTimeout(r, 400));
      const png = path.join(require('node:os').tmpdir(), `og-${card.file.replace('.jpg', '')}.png`);
      await page.shot(png);
      page.close();
      await sharp(png).extract({left: 0, top: 0, width: 1200, height: 630}).jpeg({quality: 84, mozjpeg: true}).toFile(path.join(outDir, card.file));
      console.log('wrote', card.file, fs.statSync(path.join(outDir, card.file)).size, 'bytes');
    }
  } finally {
    await browser.close();
  }
}

main().catch(error => { console.error(error); process.exit(1); });
