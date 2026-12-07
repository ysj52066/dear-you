// Builds the static site plus the parallel asset tree that Cloudflare serves.
// Everything that used to be base64-inlined (fonts, index art) is now a real
// file, so the HTML stays small and the browser can cache and lazy-load it.
const fs = require('node:fs');
const path = require('node:path');
const sharp = require('sharp');

const here = __dirname;
const outDir = path.join(here, 'dist');
// Canonical origin. Everything absolute (canonical tags, OG images, sitemap)
// is built from this, so the site never advertises a workers.dev hostname.
const origin = (process.env.SITE_ORIGIN || 'https://xmascardmaker.com').replace(/\/+$/, '');
// The address printed on the legal pages, in the footer and in the mailto:
// links. Swap it with SUPPORT_EMAIL=support@xmascardmaker.com once a mailbox
// on the domain exists (Cloudflare Email Routing is enough).
const support = process.env.SUPPORT_EMAIL || 'ysj52066@gmail.com';

fs.rmSync(outDir, { recursive: true, force: true });
fs.mkdirSync(outDir, { recursive: true });

require('./research/prepare-upstream-tree.cjs');

const read = file => fs.readFileSync(path.join(here, file), 'utf8');
const write = (file, data) => {
  const full = path.join(outDir, file);
  fs.mkdirSync(path.dirname(full), { recursive: true });
  fs.writeFileSync(full, data);
  return Buffer.byteLength(data);
};

// ── fonts ────────────────────────────────────────────────────────────────────
// LongCang (Chinese calligraphy, 5.0 MB) is gone: the letter is written in
// Caveat now, which is 390 KB and reads like handwriting in English.
fs.mkdirSync(path.join(outDir, 'fonts'), { recursive: true });
for (const [from, to] of [
  ['third_party/fonts/PinyonScript-Regular.ttf', 'pinyon-script.ttf'],
  ['third_party/fonts/Caveat-Variable.ttf', 'caveat.ttf'],
]) fs.copyFileSync(path.join(here, from), path.join(outDir, 'fonts', to));

// ── icons ────────────────────────────────────────────────────────────────────
// One mark, every size: favicon.ico + PNG tabs, Apple touch icon, PWA icons and
// the 120px logo the Google OAuth branding page asks for.
require('node:child_process').execFileSync(process.execPath, [path.join(here, 'scripts/make-icons.cjs')], { stdio: 'inherit' });

// ── bundled renderer ─────────────────────────────────────────────────────────
const gpu = require('esbuild').buildSync({
  entryPoints: [path.join(here, 'renderers.js')],
  bundle: true, format: 'iife', globalName: 'WinterGL', minify: true,
  legalComments: 'none', write: false, target: 'es2022',
  alias: {
    three: path.join(here, 'third_party/card-engine/vendor/three.module.min.js'),
    '@/lib': path.join(here, 'third_party/christmas-cards/upstream/src/lib'),
  },
}).outputFiles[0].text;

// ── card art, as files ───────────────────────────────────────────────────────
const artRoot = path.join(here, 'third_party/christmas-cards');
const artFiles = {};
const layouts = {};
let artBytes = 0;
// The renderers look artwork up by its upstream key (/assets/cards/...), so the
// key stays and only the value becomes a real URL the browser can fetch.
const copyArt = (source, rel) => {
  const url = '/art/cards/' + rel;
  const target = path.join(outDir, url.replace(/^\//, ''));
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.copyFileSync(source, target);
  artFiles['/assets/cards/' + rel] = url;
  artBytes += fs.statSync(source).size;
};

for (const id of ['winter-moonlight', 'forest-letter', 'gift-atelier', 'snow-town']) {
  const layout = JSON.parse(fs.readFileSync(path.join(artRoot, 'layouts', id + '.layers.json'), 'utf8'));
  const manifest = JSON.parse(fs.readFileSync(path.join(artRoot, 'art', id, 'baked/manifest.json'), 'utf8'));
  layout.materials = manifest.entries.filter(e => e.name === 'base' || e.name.startsWith('layer-') || e.name === 'snow-mask');
  const areas = { 'winter-moonlight': [218, 140, 504, 655], 'forest-letter': [215, 130, 510, 720], 'gift-atelier': [135, 185, 670, 585], 'snow-town': [150, 180, 640, 560] };
  const lights = { 'winter-moonlight': [418, 640], 'forest-letter': [427, 612], 'gift-atelier': [470, 252], 'snow-town': [710, 700] };
  layout.backLine = ''; layout.live = null; layout.winterEffects = true;
  layout.maskShape = id === 'gift-atelier' ? 'rectangle' : 'arch';
  layout.particles = { kind: 'snow', area: areas[id], count: 78, size: .065 };
  layout.glow = { at: lights[id], color: '#ffd27a', size: id === 'gift-atelier' ? .24 : .22, intensity: .40, flicker: ['gift-atelier', 'snow-town'].includes(id) };
  layouts[id] = layout;

  for (const file of new Set([layout.base, layout.cover, ...layout.items.map(x => x.src)])) {
    copyArt(path.join(artRoot, 'art', file.replace('/assets/cards/', '')), file.replace('/assets/cards/', ''));
  }
  for (const entry of layout.materials) for (const file of [entry.normal, entry.surface, entry.src].filter(Boolean)) {
    copyArt(path.join(artRoot, 'art', id + '/baked/' + file), id + '/baked/' + file);
  }
}

// ── social preview images ────────────────────────────────────────────────────
fs.mkdirSync(path.join(outDir, 'og'), { recursive: true });
(async () => {
  for (const id of Object.keys(layouts)) {
    await sharp(path.join(artRoot, 'art', id, 'cover.webp'))
      .resize(1200, 630, { fit: 'cover', position: 'attention' })
      .jpeg({ quality: 84, mozjpeg: true })
      .toFile(path.join(outDir, 'og', id + '.jpg'));
  }
  await sharp(path.join(here, 'docs/images/cover.png'))
    .resize(1200, 630, { fit: 'cover' })
    .jpeg({ quality: 86, mozjpeg: true })
    .toFile(path.join(outDir, 'og/default.jpg'));

  // Product shots for the marketing pages. `opened` is a purpose-taken capture
  // in landing/img (fully unfolded card, no recipient prompt); the rest are the
  // QA screenshots, trimmed at the top so the in-app "free" chip does not leak
  // into the marketing pages.
  fs.mkdirSync(path.join(outDir, 'img'), { recursive: true });
  await sharp(path.join(here, 'landing/img/opened.png'))
    .resize(1400, null, { withoutEnlargement: true })
    .jpeg({ quality: 84, mozjpeg: true })
    .toFile(path.join(outDir, 'img/opened.jpg'));
  for (const [from, to, trim] of [
    ['editor-desktop', 'editor', 58],
    ['gift-desktop', 'gift', 0],
    ['card-desktop', 'card', 0],
    ['tree-desktop', 'tree', 0],
  ]) {
    let image = sharp(path.join(here, 'qa/shots', from + '.png'))
      .resize(1400, null, { withoutEnlargement: true });
    if (trim) {
      const resized = await image.toBuffer();
      const meta = await sharp(resized).metadata();
      image = sharp(resized).extract({ left: 0, top: trim, width: meta.width, height: meta.height - trim });
    }
    await image.jpeg({ quality: 82, mozjpeg: true }).toFile(path.join(outDir, 'img', to + '.jpg'));
  }
})();

// ── HTML ─────────────────────────────────────────────────────────────────────
const notices = read('LICENSE') + '\n' + read('THIRD_PARTY_NOTICES.txt') + '\n' +
  read('third_party/fonts/Caveat-OFL.txt') + '\n' + read('third_party/fonts/PinyonScript-OFL.txt');
const safe = value => JSON.stringify(value).replace(/</g, '\\u003c').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');
const authored = value => value.replace(/<(script|style)\b([^>]*)>/gi, '<$1$2 data-winter-source>');

const css = read('style.css')
  .replace('INLINE_FONT', origin + '/fonts/pinyon-script.ttf')
  .replace('INLINE_LETTER_FONT', origin + '/fonts/caveat.ttf');

const renderTemplate = ({ sceneControls, native, studio, gpuBundle }) => {
  let html = read('template.html');
  html = html.replace('<!-- INLINE_SCENE_CONTROLS -->', () => sceneControls);
  html = html.replace('/* INLINE_STYLE */', () => css);
  html = html.replace('/* INLINE_CORE */', () => read('core.js'));
  html = html.replace('/* INLINE_SCENE */', () => read('scene.js'));
  html = html.replace('/* INLINE_GPU */', () => (gpuBundle || gpu).replace(/<\/script/gi, '<\\/script'));
  html = html.replace('/* INLINE_CLOUD */', () => read('cloud.js'));
  html = html.replace('/* INLINE_APP */', () => read('app.js'));
  html = html.replace('"INLINE_NOTICES"', () => safe(notices));
  html = html.replace('"INLINE_ART"', () => safe({ layouts, files: artFiles }));
  return html;
};

const sceneControls = read('scene-controls.html');
const displayPreset = JSON.parse(fs.readFileSync(path.join(here, 'presets/display.json'), 'utf8'));
const cardDataPattern = /(<script\b[^>]*\bid="card-data"[^>]*>)([\s\S]*?)(<\/script>)/;

const seedState = { ...displayPreset, music: true };
const seed = { version: 2, mode: 'editor', draftId: 'dear-you-v7', state: seedState, musicPreference: true };

const editorHTML = renderTemplate({ sceneControls }).replace(
  cardDataPattern,
  (_, start, _data, end) => start + safe(seed) + end,
);
// The editor lives at /make now: the front door is a marketing page, because a
// bare canvas app has nothing for a search engine to read.
const makeHTML = editorHTML.replace('<!--OG_META-->', [
  '<meta name="robots" content="noindex,follow">',
  `<link rel="canonical" href="${origin}/make">`,
  '<meta property="og:type" content="website">',
  '<meta property="og:site_name" content="Christmas Card Maker">',
  '<meta property="og:title" content="Make a free Christmas card — Christmas Card Maker">',
  '<meta property="og:description" content="Write the letter, pick a paper-cut cover, light the tree. Free, and the person who opens it needs no account.">',
  `<meta property="og:image" content="${origin}/og/default.jpg">`,
  `<meta property="og:url" content="${origin}/make">`,
  '<meta name="twitter:card" content="summary_large_image">',
].join(''));
write('make.html', authored(makeHTML.replace(/<title>[^<]*<\/title>/, '<title>Make a free Christmas card — Christmas Card Maker</title>')));

// The gift page is the same app in gift mode with no state; the Worker fills
// in the card and the per-card preview tags on the way out.
const giftSeed = { version: 2, mode: 'gift', draftId: 'gift', state: null };
const giftHTML = renderTemplate({ sceneControls }).replace(
  cardDataPattern,
  (_, start, _data, end) => start + safe(giftSeed) + end,
);
write('gift.html', authored(giftHTML));

// ── the tree on its own ──────────────────────────────────────────────────────
const native = require('esbuild').buildSync({
  entryPoints: [path.join(here, 'tree-only.js')],
  bundle: true, format: 'iife', globalName: 'WinterTreeNative', minify: true,
  legalComments: 'none', write: false, target: 'es2022',
}).outputFiles[0].text;
const treeHTML = read('tree-reference.html')
  .replace('/* INLINE_STYLE */', () => css.replace(/@font-face\{font-family:LetterHand;[^}]*\}/g, ''))
  .replace('<!-- INLINE_SCENE_CONTROLS -->', () => sceneControls)
  .replace('/* INLINE_CORE */', () => read('core.js'))
  .replace('/* INLINE_NATIVE */', () => native.replace(/<\/script/gi, '<\\/script'))
  .replace('/* INLINE_STUDIO */', () => read('studio-app.js'))
  .replace('"INLINE_NOTICES"', () => safe(notices));
write('tree.html', authored(treeHTML));

// ── marketing pages ──────────────────────────────────────────────────────────
// Hand-written HTML in landing/, one file per search intent. Each has its own
// title, H1, canonical and FAQ schema; they cross-link to the editor and to
// each other so the crawl path never dead-ends.
fs.copyFileSync(path.join(here, 'landing/landing.css'), path.join(outDir, 'landing.css'));
for (const [from, to] of [
  ['index.html', 'index.html'],
  ['interactive-christmas-card.html', 'interactive-christmas-card/index.html'],
  ['christmas-card-messages.html', 'christmas-card-messages/index.html'],
  ['christmas-surprise-link.html', 'christmas-surprise-link/index.html'],
  // Legal pages: Google's OAuth branding form will not accept an app without a
  // public privacy policy on the same domain, and a reviewer will open it.
  ['privacy.html', 'privacy/index.html'],
  ['terms.html', 'terms/index.html'],
]) {
  const html = fs.readFileSync(path.join(here, 'landing', from), 'utf8')
    .replaceAll('{{ORIGIN}}', origin)
    .replaceAll('{{SUPPORT}}', support);
  write(to, html);
}

// ── odds and ends ────────────────────────────────────────────────────────────
write('sitemap.xml', ['<?xml version="1.0" encoding="UTF-8"?>',
  '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
  ...[
    ['/', '1.0', 'weekly'],
    ['/interactive-christmas-card/', '0.9', 'monthly'],
    ['/christmas-card-messages/', '0.8', 'monthly'],
    ['/christmas-surprise-link/', '0.8', 'monthly'],
    ['/privacy/', '0.3', 'yearly'],
    ['/terms/', '0.3', 'yearly'],
  ].map(([path, priority, freq]) => `  <url><loc>${origin}${path}</loc><lastmod>2026-12-08</lastmod><changefreq>${freq}</changefreq><priority>${priority}</priority></url>`),
  '</urlset>', ''].join('\n'));

const nav = '<p><a href="/">Home</a> · <a href="/make">Make a card</a> · <a href="/interactive-christmas-card/">Interactive card</a> · <a href="/christmas-card-messages/">Messages</a> · <a href="/christmas-surprise-link/">Surprise link</a></p>';
write('404.html', `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Not here — Christmas Card Maker</title><link rel="icon" href="/favicon.svg" type="image/svg+xml"><link rel="apple-touch-icon" href="/apple-touch-icon.png"><link rel="manifest" href="/manifest.webmanifest"><style>body{margin:0;min-height:100vh;display:grid;place-items:center;background:#08080c;color:#f3ece4;font:16px/1.7 "Segoe UI",system-ui,sans-serif;text-align:center;padding:24px}a{color:#e8b6d3}</style></head><body><div><h1 style="font-weight:400">This page went looking for snow.</h1><p>Nothing lives at that address.</p>${nav}</div></body></html>`);

// Sent cards are private links: let search engines index the pages we wrote,
// never the ones a user sent.
write('robots.txt', [
  'User-agent: *',
  'Allow: /',
  'Disallow: /g/',
  'Disallow: /api/',
  'Disallow: /auth/',
  '',
  `Sitemap: ${origin}/sitemap.xml`,
  '',
].join('\n'));

console.log(`make.html       ${(fs.statSync(path.join(outDir, 'make.html')).size / 1024).toFixed(0)} KB`);
console.log(`gift.html       ${(fs.statSync(path.join(outDir, 'gift.html')).size / 1024).toFixed(0)} KB`);
console.log(`tree.html       ${(fs.statSync(path.join(outDir, 'tree.html')).size / 1024).toFixed(0)} KB`);
console.log(`landing pages   6 (4 marketing + privacy + terms), canonical origin ${origin}`);
console.log(`art on disk     ${(artBytes / 1024 / 1024).toFixed(1)} MB in ${Object.keys(artFiles).length} files`);
