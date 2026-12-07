// Builds the static site plus the parallel asset tree that Cloudflare serves.
// Everything that used to be base64-inlined (fonts, index art) is now a real
// file, so the HTML stays small and the browser can cache and lazy-load it.
const fs = require('node:fs');
const path = require('node:path');
const sharp = require('sharp');

const here = __dirname;
const outDir = path.join(here, 'dist');
const origin = (process.env.SITE_ORIGIN || '').replace(/\/+$/, '');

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
const indexHTML = origin
  ? editorHTML.replace('<!--OG_META-->', `<meta property="og:type" content="website"><meta property="og:site_name" content="Dear You"><meta property="og:title" content="Dear You — a letter they can open"><meta property="og:description" content="Write a Christmas letter, pick a paper-cut card, decorate a tree of light, and send it as a link."><meta property="og:image" content="${origin}/og/default.jpg"><meta property="og:url" content="${origin}/"><meta name="twitter:card" content="summary_large_image">`)
  : editorHTML.replace('<!--OG_META-->', '');
write('index.html', authored(indexHTML));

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

// ── odds and ends ────────────────────────────────────────────────────────────
write('404.html', `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Not here — Dear You</title><link rel="icon" href="/favicon.svg"><style>body{margin:0;min-height:100vh;display:grid;place-items:center;background:#08080c;color:#f3ece4;font:16px/1.7 "Segoe UI",system-ui,sans-serif;text-align:center;padding:24px}a{color:#e8b6d3}</style></head><body><div><h1 style="font-weight:400">This page went looking for snow.</h1><p>Nothing lives at that address.</p><p><a href="/">Make a card instead</a></p></div></body></html>`);
write('favicon.svg', `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="14" fill="#141018"/><circle cx="32" cy="32" r="15" fill="#8d3b46"/><circle cx="32" cy="32" r="15" fill="none" stroke="#e8b6d3" stroke-opacity=".55" stroke-width="1.6"/><path d="M25 32h14M32 25v14" stroke="#f3ece4" stroke-opacity=".35" stroke-width="1.4"/></svg>`);

// Sent cards are private links: let search engines index the maker, never the gifts.
write('robots.txt', [
  'User-agent: *',
  'Allow: /$',
  'Disallow: /g/',
  'Disallow: /api/',
  'Disallow: /auth/',
  '',
].join('\n'));

console.log(`index.html      ${(fs.statSync(path.join(outDir, 'index.html')).size / 1024).toFixed(0)} KB`);
console.log(`gift.html       ${(fs.statSync(path.join(outDir, 'gift.html')).size / 1024).toFixed(0)} KB`);
console.log(`tree.html       ${(fs.statSync(path.join(outDir, 'tree.html')).size / 1024).toFixed(0)} KB`);
console.log(`art on disk     ${(artBytes / 1024 / 1024).toFixed(1)} MB in ${Object.keys(artFiles).length} files`);
