// Tells Bing, Yandex and Seznam that the pages changed. GeFeiSites does this
// automatically when a site is published; on a plain Worker it is one POST.
//
//   node scripts/indexnow.cjs            (reads SITE_ORIGIN and dist/sitemap.xml)
//   SITE_ORIGIN=https://xmascardmaker.com node scripts/indexnow.cjs
const fs = require('node:fs');
const path = require('node:path');

const here = path.join(__dirname, '..');
const origin = (process.env.SITE_ORIGIN || 'https://xmascardmaker.com').replace(/\/+$/, '');
const key = fs.readFileSync(path.join(here, 'indexnow.key'), 'utf8').trim();
const sitemap = fs.readFileSync(path.join(here, 'dist/sitemap.xml'), 'utf8');
const urlList = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map(match => match[1]);

async function main() {
  if (!urlList.length) throw new Error('No URLs in dist/sitemap.xml');
  const response = await fetch('https://api.indexnow.org/indexnow', {
    method: 'POST',
    headers: {'content-type': 'application/json; charset=utf-8'},
    body: JSON.stringify({
      host: new URL(origin).host,
      key,
      keyLocation: `${origin}/${key}.txt`,
      urlList,
    }),
  });
  const body = await response.text();
  console.log(`IndexNow ${response.status} ${response.statusText} — ${urlList.length} URLs`);
  if (body) console.log(body.slice(0, 500));
  if (response.status >= 400) process.exit(1);
}

main().catch(error => { console.error(error); process.exit(1); });
