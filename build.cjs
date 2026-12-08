// Builds the static site plus the parallel asset tree that Cloudflare serves.
// Everything that used to be base64-inlined (fonts, index art) is now a real
// file, so the HTML stays small and the browser can cache and lazy-load it.
const fs = require('node:fs');
const path = require('node:path');
const sharp = require('sharp');
const TurndownService = require('turndown');

const here = __dirname;
const outDir = path.join(here, 'dist');
// Canonical origin. Everything absolute (canonical tags, OG images, sitemap)
// is built from this, so the site never advertises a workers.dev hostname.
const origin = (process.env.SITE_ORIGIN || 'https://xmascardmaker.com').replace(/\/+$/, '');
// The address printed on the legal pages, in the footer and in the mailto:
// links. Cloudflare Email Routing already publishes MX for the domain; the
// address itself has to exist there (or forward somewhere that does).
const support = process.env.SUPPORT_EMAIL || 'support@xmascardmaker.com';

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
// The three hand-made share cards (qa/make-og.cjs) carry the page's own
// headline; the covers below stay as art for the cards themselves.
for (const file of fs.readdirSync(path.join(here, 'brand/og'))) {
  fs.copyFileSync(path.join(here, 'brand/og', file), path.join(outDir, 'og', file));
}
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
//
// The build also writes the files an answer engine reads before it reads HTML:
// /llms.txt, /llms-full.txt and a Markdown twin of every indexable page (the
// llmstxt.org convention of appending .md to the page URL), plus sitemap.xml,
// robots.txt, security.txt and an IndexNow key file.
fs.copyFileSync(path.join(here, 'landing/landing.css'), path.join(outDir, 'landing.css'));
// One first-party loader for GA4, Clarity and PVUV. Keeping the ids and the
// per-page rules (no replay in the editor, no slug on a card page) in one file
// means the CSP only has to name the three vendors, and the pages stay clean.
fs.copyFileSync(path.join(here, 'landing/analytics.js'), path.join(outDir, 'analytics.js'));

// Bump this when the pages change; it is what sitemap.xml tells crawlers. A
// date alone is valid, but a full W3C datetime with an offset is unambiguous
// once a page is edited more than once a day.
const CONTENT_UPDATED = process.env.SITE_UPDATED || '2026-12-08T00:00:00+00:00';
const PAGES = [
  {from: 'index.html', to: 'index.html', path: '/', priority: '1.0', freq: 'weekly'},
  {from: 'interactive-christmas-card.html', to: 'interactive-christmas-card/index.html', path: '/interactive-christmas-card/', priority: '0.9', freq: 'monthly'},
  {from: 'christmas-card-messages.html', to: 'christmas-card-messages/index.html', path: '/christmas-card-messages/', priority: '0.8', freq: 'monthly'},
  {from: 'christmas-surprise-link.html', to: 'christmas-surprise-link/index.html', path: '/christmas-surprise-link/', priority: '0.8', freq: 'monthly'},
  // Legal pages: Google's OAuth branding form will not accept an app without a
  // public privacy policy on the same domain, and a reviewer will open it.
  {from: 'privacy.html', to: 'privacy/index.html', path: '/privacy/', priority: '0.3', freq: 'yearly'},
  {from: 'terms.html', to: 'terms/index.html', path: '/terms/', priority: '0.3', freq: 'yearly'},
];
const ld = data => `<script type="application/ld+json">\n${JSON.stringify(data, null, 2)}\n</script>`;
const pageMeta = [];

for (const page of PAGES) {
  let html = fs.readFileSync(path.join(here, 'landing', page.from), 'utf8')
    .replaceAll('{{ORIGIN}}', origin)
    .replaceAll('{{SUPPORT}}', support);
  const title = ((html.match(/<title[^>]*>([\s\S]*?)<\/title>/i) || [])[1] || '').replace(/\s+/g, ' ').trim();
  const description = ((html.match(/<meta name="description" content="([^"]*)"/i) || [])[1] || '').trim();
  const h1 = ((html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i) || [])[1] || '')
    .replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();

  // The site entity and its publisher belong on the home page only; inner pages
  // get the breadcrumb trail Google shows instead of a raw URL.
  const structured = page.path === '/' ? {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'WebSite',
        name: 'Christmas Card Maker',
        url: `${origin}/`,
        description,
        inLanguage: 'en',
        publisher: {'@type': 'Organization', name: 'Christmas Card Maker', url: `${origin}/`},
      },
      {
        '@type': 'Organization',
        name: 'Christmas Card Maker',
        url: `${origin}/`,
        logo: {'@type': 'ImageObject', url: `${origin}/icons/icon-512.png`, width: 512, height: 512},
      },
    ],
  } : {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      {'@type': 'ListItem', position: 1, name: 'Home', item: `${origin}/`},
      {'@type': 'ListItem', position: 2, name: h1, item: `${origin}${page.path}`},
    ],
  };
  // Tell readers that a clean Markdown copy exists next to the page, then add
  // the structured data that describes the page itself.
  const mdPath = page.path === '/' ? 'index.md' : `${page.path.replace(/^\/|\/$/g, '')}.md`;
  html = html.replace('</head>', `<link rel="alternate" type="text/markdown" href="${origin}/${mdPath}">\n${ld(structured)}\n<script src="/analytics.js" defer></script>\n</head>`);
  write(page.to, html);
  pageMeta.push({...page, title, description, html, mdPath});
}

// ── machine-readable files ───────────────────────────────────────────────────
write('sitemap.xml', ['<?xml version="1.0" encoding="UTF-8"?>',
  '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
  ...PAGES.map(page => `  <url><loc>${origin}${page.path}</loc><lastmod>${CONTENT_UPDATED}</lastmod><changefreq>${page.freq}</changefreq><priority>${page.priority}</priority></url>`),
  '</urlset>', ''].join('\n'));

// llms.txt: the short directory an assistant can read in one pass.
// llms-full.txt: the longer set of facts, so an answer engine quotes this site
// instead of guessing. Both keep their prose in landing/ so it can be edited
// like copy rather than generated.
for (const file of ['llms.txt', 'llms-full.txt']) {
  write(file, read(`landing/${file}`).replaceAll('{{ORIGIN}}', origin).replaceAll('{{SUPPORT}}', support));
}

// Markdown twins, at the page URL plus .md (/index.md for the home page).
// Readers that follow the llms.txt convention can quote clean text instead of
// parsing the marketing HTML.
const turndown = new TurndownService({headingStyle: 'atx', bulletListMarker: '-', codeBlockStyle: 'fenced'});
turndown.remove(['script', 'style', 'noscript', 'svg', 'form', 'button']);
for (const page of pageMeta) {
  const main = (page.html.match(/<main[\s\S]*?<\/main>/i) || [page.html])[0]
    // <details><summary>Q</summary>A</details> is how the FAQ is marked up; an
    // h3 reads the same way in Markdown and keeps the question visible.
    .replace(/<details[^>]*>\s*<summary[^>]*>([\s\S]*?)<\/summary>([\s\S]*?)<\/details>/gi, '<h3>$1</h3>$2')
    .replace(/(href|src)="\//g, `$1="${origin}/`);
  // The page's own h1 is already the Markdown title, so demote any h1 inside
  // the body: one title per file, then sections.
  const body = turndown.turndown(main).replace(/^# /gm, '## ').replace(/\n{3,}/g, '\n\n').trim();
  write(page.mdPath, `# ${page.title.replaceAll('&amp;', '&')}\n\n> ${page.description}\n\n${body}\n\nCanonical: ${origin}${page.path}\n`);
}

// RFC 9116. A real mailbox, an expiry inside a year, and the canonical URL.
write('.well-known/security.txt', [
  `Contact: mailto:${support}`,
  'Expires: 2027-12-31T00:00:00.000Z',
  `Canonical: ${origin}/.well-known/security.txt`,
  'Preferred-Languages: en',
  '',
].join('\n'));

// IndexNow: Bing, Yandex and Seznam fetch the key from this file, then accept
// the URLs scripts/indexnow.cjs submits after a deploy.
const indexnowKey = fs.readFileSync(path.join(here, 'indexnow.key'), 'utf8').trim();
write(`${indexnowKey}.txt`, indexnowKey);

// Headers Cloudflare applies to the static assets. HSTS is safe because the
// zone is HTTPS-only; the rest are the cheap ones an SEO audit looks for.
// The CSP is scoped to the marketing and legal pages on purpose: the editor
// (/make) is a single-page app with inline scripts, blob workers and data:
// images, and needs its own policy, not this one.
const csp = "default-src 'self'; img-src 'self' data: https://*.google-analytics.com https://*.clarity.ms https://c.bing.com https://www.pvuv.ai https://in.pvuv.ai; style-src 'self' 'unsafe-inline'; script-src 'self' 'unsafe-inline' https://www.googletagmanager.com https://*.clarity.ms https://www.pvuv.ai https://static.cloudflareinsights.com; font-src 'self'; connect-src 'self' https://*.google-analytics.com https://*.analytics.google.com https://www.googletagmanager.com https://*.clarity.ms https://c.bing.com https://cloudflareinsights.com https://www.pvuv.ai https://in.pvuv.ai; frame-ancestors 'self'; base-uri 'self'; form-action 'self'";
write('_headers', [
  '/*',
  '  Strict-Transport-Security: max-age=31536000; includeSubDomains',
  '  X-Content-Type-Options: nosniff',
  '  Referrer-Policy: strict-origin-when-cross-origin',
  '  Permissions-Policy: camera=(), microphone=(), geolocation=()',
  '  X-Frame-Options: SAMEORIGIN',
  '',
  '/*.md',
  '  X-Robots-Tag: noindex',
  '',
  ...[
    '/', '/interactive-christmas-card/*', '/christmas-card-messages/*',
    '/christmas-surprise-link/*', '/privacy/*', '/terms/*',
  ].flatMap(route => [route, `  Content-Security-Policy: ${csp}`, '']),
].join('\n'));

const nav = '<p><a href="/">Home</a> · <a href="/make">Make a card</a> · <a href="/interactive-christmas-card/">Interactive card</a> · <a href="/christmas-card-messages/">Messages</a> · <a href="/christmas-surprise-link/">Surprise link</a></p>';
write('404.html', `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Not here — Christmas Card Maker</title><link rel="icon" href="/favicon.svg" type="image/svg+xml"><link rel="apple-touch-icon" href="/apple-touch-icon.png"><link rel="manifest" href="/manifest.webmanifest"><script src="/analytics.js" defer></script><style>body{margin:0;min-height:100vh;display:grid;place-items:center;background:#08080c;color:#f3ece4;font:16px/1.7 "Segoe UI",system-ui,sans-serif;text-align:center;padding:24px}a{color:#e8b6d3}</style></head><body><div><h1 style="font-weight:400">This page went looking for snow.</h1><p>Nothing lives at that address.</p>${nav}</div></body></html>`);

// Sent cards are private links: let search engines index the pages we wrote,
// never the ones a user sent. AI crawlers are named explicitly so a later
// Cloudflare bot policy cannot quietly lock ChatGPT out; /llms.txt is the
// summary they should read first.
const aiCrawlers = ['GPTBot', 'OAI-SearchBot', 'ChatGPT-User', 'ClaudeBot', 'Claude-User', 'PerplexityBot', 'Google-Extended', 'Applebot-Extended'];
write('robots.txt', [
  '# Search engines and AI assistants are welcome on the public pages.',
  '# A plain-text summary for assistants: ' + `${origin}/llms.txt`,
  '',
  'User-agent: *',
  'Allow: /',
  'Disallow: /g/',
  'Disallow: /api/',
  'Disallow: /auth/',
  '',
  ...aiCrawlers.flatMap(agent => [`User-agent: ${agent}`, 'Allow: /', 'Disallow: /g/', '']),
  `Sitemap: ${origin}/sitemap.xml`,
  '',
].join('\n'));


console.log(`make.html       ${(fs.statSync(path.join(outDir, 'make.html')).size / 1024).toFixed(0)} KB`);
console.log(`gift.html       ${(fs.statSync(path.join(outDir, 'gift.html')).size / 1024).toFixed(0)} KB`);
console.log(`tree.html       ${(fs.statSync(path.join(outDir, 'tree.html')).size / 1024).toFixed(0)} KB`);
console.log(`landing pages   6 (4 marketing + privacy + terms), canonical origin ${origin}`);
console.log(`art on disk     ${(artBytes / 1024 / 1024).toFixed(1)} MB in ${Object.keys(artFiles).length} files`);
