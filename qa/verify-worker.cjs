#!/usr/bin/env node
// End-to-end check of the Worker: sign-in, create a card, open the public link,
// delete it again. Runs against `wrangler dev` (local D1), so it exercises the
// same code that will run on Cloudflare.
//
//   npx wrangler dev --port 8788     (in another shell)
//   node qa/verify-worker.cjs
const BASE = process.env.BASE || 'http://127.0.0.1:8788';
const fs = require('node:fs');
const path = require('node:path');

let passed = 0;
const failures = [];
function check(name, ok, detail = '') {
  if (ok) { passed++; console.log(`PASS  ${name}${detail ? '  — ' + detail : ''}`); }
  else { failures.push(name); console.log(`FAIL  ${name}${detail ? '  — ' + detail : ''}`); }
}

// A state shaped exactly like the editor's own draft.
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
  galaxyVisible: true, treeModel: 'spruce',
  photos: [{ data: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8AAAwAB/AH/7jWJYwAAAABJRU5ErkJggg==', caption: 'Us, last winter' }],
};

async function main() {
  const home = await fetch(`${BASE}/`);
  const homeHTML = await home.text();
  check('landing page is served', home.status === 200 && homeHTML.includes('<html lang="en"') && homeHTML.includes('Free Christmas Card Maker'));
  check('landing page has a canonical tag', homeHTML.includes(`rel="canonical" href="https://xmascardmaker.com/"`));

  const make = await fetch(`${BASE}/make`);
  const makeHTML = await make.text();
  check('editor is served at /make', make.status === 200 && makeHTML.includes('id="card-data"'), `status ${make.status}`);
  check('editor is noindex', /name="robots" content="noindex/.test(makeHTML));

  for (const page of ['/interactive-christmas-card/', '/christmas-card-messages/', '/christmas-surprise-link/']) {
    const response = await fetch(BASE + page);
    check(`content page ${page} is served`, response.status === 200 && (await response.text()).includes('<h1>'));
  }
  check('sitemap lists six pages', (await (await fetch(`${BASE}/sitemap.xml`)).text()).match(/<loc>/g)?.length === 6);
  const sitemapXML = await (await fetch(`${BASE}/sitemap.xml`)).text();
  check('sitemap lastmod is a full ISO datetime', /<lastmod>\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}[+-]\d{2}:\d{2}<\/lastmod>/.test(sitemapXML));
  check('robots points at the sitemap', (await (await fetch(`${BASE}/robots.txt`)).text()).includes('Sitemap: https://xmascardmaker.com/sitemap.xml'));
  check('robots lets AI assistants in', (await (await fetch(`${BASE}/robots.txt`)).text()).includes('User-agent: GPTBot'));

  // Answer engines read the plain-text layer before they read HTML.
  const llms = await fetch(`${BASE}/llms.txt`);
  const llmsText = await llms.text();
  check('/llms.txt is served', llms.status === 200 && llmsText.startsWith('# Christmas Card Maker'));
  check('/llms.txt links the editor', llmsText.includes('https://xmascardmaker.com/make'));
  check('/llms-full.txt is served', (await fetch(`${BASE}/llms-full.txt`)).status === 200);
  for (const md of ['/index.md', '/interactive-christmas-card.md']) {
    const response = await fetch(BASE + md);
    const type = response.headers.get('content-type') || '';
    check(`markdown twin ${md}`, response.status === 200 && type.includes('text/markdown'), type);
  }
  check('security.txt is served', (await fetch(`${BASE}/.well-known/security.txt`)).status === 200);
  const indexnowKey = fs.readFileSync(path.join(__dirname, '..', 'indexnow.key'), 'utf8').trim();
  check('IndexNow key file is served', (await fetch(`${BASE}/${indexnowKey}.txt`)).status === 200);

  // One first-party loader carries all three ids; the page just asks for it.
  const analytics = await fetch(`${BASE}/analytics.js`);
  const analyticsText = await analytics.text();
  check('analytics loader is served', analytics.status === 200
    && analyticsText.includes('G-DKXH0ZT841')
    && analyticsText.includes('zphjr9udp0')
    && analyticsText.includes('KKKf3fjM'), `status ${analytics.status}`);
  check('marketing page loads the analytics loader', homeHTML.includes('src="/analytics.js"'));
  check('editor loads the analytics loader', makeHTML.includes('src="/analytics.js"'));
  const homeCSP = (await fetch(`${BASE}/`)).headers.get('content-security-policy') || '';
  check('CSP allows GA4, Clarity and PVUV', ['googletagmanager.com', 'clarity.ms', 'pvuv.ai'].every(host => homeCSP.includes(host)));

  // Google will not move an OAuth app to production without a public privacy
  // policy on the same domain, so these two pages are part of the product now.
  for (const [page, needle] of [['/privacy/', 'Privacy Policy'], ['/terms/', 'Terms of Use']]) {
    const response = await fetch(BASE + page);
    const html = await response.text();
    check(`${page} is served`, response.status === 200 && html.includes(`<h1>${needle}</h1>`), `status ${response.status}`);
  }
  const privacyHTML = await (await fetch(`${BASE}/privacy/`)).text();
  check('privacy policy names the app and a contact address', privacyHTML.includes('Christmas Card Maker') && /mailto:[^"']+@/.test(privacyHTML));
  check('homepage links to the privacy policy', homeHTML.includes('href="/privacy/"') && homeHTML.includes('href="/terms/"'));

  // The icon set: a tab icon in three formats, an Apple touch icon and a
  // manifest whose icons all resolve.
  for (const path of ['/favicon.svg', '/favicon.ico', '/favicon-32.png', '/apple-touch-icon.png', '/manifest.webmanifest']) {
    check(`icon asset ${path} is served`, (await fetch(BASE + path)).status === 200, path);
  }
  const manifest = await (await fetch(`${BASE}/manifest.webmanifest`)).json();
  const manifestIcons = manifest.icons || [];
  const resolved = await Promise.all(manifestIcons.map(icon => fetch(BASE + icon.src).then(r => r.status)));
  check('manifest icons all resolve', manifestIcons.length >= 2 && resolved.every(status => status === 200), `${manifestIcons.length} icons`);
  check('homepage advertises the manifest and touch icon', homeHTML.includes('rel="manifest" href="/manifest.webmanifest"') && homeHTML.includes('rel="apple-touch-icon"'));

  check('static art is served', (await fetch(`${BASE}/art/cards/forest-letter/cover.webp`)).status === 200);
  check('font is served', (await fetch(`${BASE}/fonts/caveat.ttf`)).status === 200);
  check('og image is served', (await fetch(`${BASE}/og/forest-letter.jpg`)).status === 200);

  const anonymous = await fetch(`${BASE}/api/cards`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ state: STATE }) });
  check('sending without sign-in is refused', anonymous.status === 401, `status ${anonymous.status}`);

  const welcome = await fetch(`${BASE}/auth/demo`, { redirect: 'manual' });
  const cookie = (welcome.headers.get('set-cookie') || '').split(';')[0];
  check('demo sign-in sets a session cookie', welcome.status === 302 && /dy_session=/.test(cookie), cookie.slice(0, 24) + '…');

  const me = await (await fetch(`${BASE}/api/me`, { headers: { cookie } })).json();
  check('session reads back', me.user && me.user.id, me.user?.name);

  // Product decision: Google and email only. Apple must be gone, and the dialog
  // learns from `providers` which doors exist so it never shows a dead one.
  check('Apple sign-in is gone', (await fetch(`${BASE}/auth/apple`, { redirect: 'manual' })).status === 404);
  check('sign-in reports its providers', me.providers && typeof me.providers.google === 'boolean' && typeof me.providers.email === 'boolean', JSON.stringify(me.providers));

  const created = await fetch(`${BASE}/api/cards`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', cookie },
    body: JSON.stringify({ state: STATE }),
  });
  const card = await created.json();
  check('card is created', created.status === 200 && /^[A-Za-z0-9]{6,}$/.test(card.slug || ''), card.url);
  // The Worker advertises PUBLIC_ORIGIN, which is the real domain. When this
  // suite runs against a local wrangler, follow the same slug on the local host.
  const cardUrl = card.url.replace(/^https:\/\/xmascardmaker\.com/, BASE);

  const gift = await fetch(cardUrl);
  const giftHTML = await gift.text();
  check('public link renders', gift.status === 200 && giftHTML.includes('"mode":"gift"'));
  check('recipient reaches the page', giftHTML.includes('Maya'));
  check('open graph is filled in', giftHTML.includes(`content="${card.url}"`) && !giftHTML.includes('<!--OG_META-->'));
  check('public link is indexable=false', /noindex/.test(giftHTML));
  check('photos survive the round trip', giftHTML.includes('Us, last winter'));

  const list = await (await fetch(`${BASE}/api/cards`, { headers: { cookie } })).json();
  check('card appears in the owner list', (list.cards || []).some(c => c.slug === card.slug));

  const hostile = await fetch(`${BASE}/api/cards`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', cookie },
    body: JSON.stringify({ state: { ...STATE, title: '<img src=x onerror=alert(1)>', message: '</script><b>x</b>' } }),
  });
  const hostileCard = await hostile.json();
  const hostileHTML = await (await fetch(hostileCard.url)).text();
  check('markup in a card is neutralised', !hostileHTML.includes('<img src=x onerror=alert(1)>') && !hostileHTML.includes('</script><b>x</b>'));

  const missing = await fetch(`${BASE}/g/doesnotexist`);
  check('unknown link shows the 404 page', missing.status === 404);

  const removed = await fetch(`${BASE}/api/cards/${card.slug}`, { method: 'DELETE', headers: { cookie } });
  check('owner can delete a card', removed.status === 200);
  check('deleted link is gone', (await fetch(card.url)).status === 404);
  check('someone else cannot delete it', (await fetch(`${BASE}/api/cards/${hostileCard.slug}`, { method: 'DELETE' })).status === 401);

  console.log(`\n${passed}/${passed + failures.length} passed`);
  if (failures.length) { console.log('failed: ' + failures.join(', ')); process.exit(1); }
}

main().catch(error => { console.error(error); process.exit(1); });
