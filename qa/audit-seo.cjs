// On-page audit of the live site, following the checklist GeFeiSites applies
// to the sites it hosts: title and description length, one H1, heading order,
// body length, canonical, structured data, alt text, orphan risk, and the
// machine-readable files an AI answer engine reads (sitemap, robots, llms.txt,
// per-page .md).
//
//   node qa/audit-seo.cjs                (defaults to production)
//   BASE=http://127.0.0.1:8788 node qa/audit-seo.cjs
const BASE = process.env.BASE || 'https://xmascardmaker.com';
const PAGES = ['/', '/interactive-christmas-card/', '/christmas-card-messages/', '/christmas-surprise-link/', '/privacy/', '/terms/'];

const strip = html => html
  .replace(/<script[\s\S]*?<\/script>/gi, ' ')
  .replace(/<style[\s\S]*?<\/style>/gi, ' ')
  .replace(/<[^>]+>/g, ' ')
  .replace(/&nbsp;/g, ' ')
  .replace(/&amp;/g, '&')
  .replace(/&#\d+;/g, ' ')
  .replace(/\s+/g, ' ')
  .trim();

const words = text => (text.match(/[A-Za-z0-9’'\-]+/g) || []).length;
const head = (html, re) => (html.match(re) || [])[1] || '';

async function get(path) {
  const response = await fetch(BASE + path, {headers: {'cache-control': 'no-cache'}});
  return {status: response.status, html: await response.text(), headers: response.headers};
}

async function main() {
  const rows = [];
  for (const path of PAGES) {
    const {status, html} = await get(path);
    const title = head(html, /<title[^>]*>([\s\S]*?)<\/title>/i).replace(/\s+/g, ' ').trim();
    const description = head(html, /<meta name="description" content="([^"]*)"/i);
    const canonical = head(html, /<link rel="canonical" href="([^"]*)"/i);
    const ogImage = head(html, /<meta property="og:image" content="([^"]*)"/i);
    const robots = head(html, /<meta name="robots" content="([^"]*)"/i);
    const lang = head(html, /<html[^>]*lang="([^"]*)"/i);
    const h1s = [...html.matchAll(/<h1[^>]*>([\s\S]*?)<\/h1>/gi)].map(m => strip(m[1]));
    const hs = [...html.matchAll(/<h([1-3])[^>]*>([\s\S]*?)<\/h\1>/gi)].map(m => Number(m[1]));
    const main = head(html, /<main[\s\S]*?<\/main>/i);
    const body = strip(main || html);
    const ld = [...html.matchAll(/<script type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/gi)].map(m => {
      try { return JSON.parse(m[1]); } catch { return null; }
    }).filter(Boolean);
    const types = ld.flatMap(node => {
      const list = Array.isArray(node) ? node : [node];
      return list.flatMap(n => Array.isArray(n['@graph']) ? n['@graph'].map(g => g['@type']) : [n['@type']]).filter(Boolean);
    });
    const imgs = [...html.matchAll(/<img\b[^>]*>/gi)].map(m => m[0]);
    const missingAlt = imgs.filter(tag => !/\balt="[^"]+"/i.test(tag)).length;
    const internal = [...html.matchAll(/<a\b[^>]*href="(\/[^"#?]*)/gi)].map(m => m[1]);
    const skip = hs.slice(1).find((level, i) => level - hs[i] > 1);
    rows.push({
      path, status,
      title, titleLen: title.length,
      descLen: description.length,
      h1: h1s.length, h1Text: h1s[0] || '',
      wordCount: words(body),
      canonical: canonical.replace('https://xmascardmaker.com', ''),
      ogImage: Boolean(ogImage),
      robots, lang,
      jsonld: [...new Set(types.map(String))].join(','),
      imgs: imgs.length, missingAlt,
      internalLinks: internal.length,
      headingSkip: skip || 0
    });
  }
  console.table(rows.map(r => ({
    path: r.path, status: r.status, title: r.titleLen, desc: r.descLen, h1: r.h1,
    words: r.wordCount, canon: r.canonical, og: r.ogImage, ld: r.jsonld,
    altMissing: r.missingAlt, links: r.internalLinks, skip: r.headingSkip, robots: r.robots
  })));

  console.log('\n--- titles ---');
  for (const r of rows) console.log(`${r.path}  [${r.titleLen}] ${r.title}`);

  console.log('\n--- machine files ---');
  for (const path of ['/sitemap.xml', '/robots.txt', '/llms.txt', '/llms-full.txt', '/.well-known/security.txt']) {
    const response = await fetch(BASE + path, {headers: {'cache-control': 'no-cache'}});
    const body = await response.text();
    const type = response.headers.get('content-type') || '';
    console.log(`${path}  ${response.status}  ${type}  ${body.length} bytes`);
    if (path === '/sitemap.xml') {
      const lastmods = [...body.matchAll(/<lastmod>([^<]*)<\/lastmod>/g)].map(m => m[1]);
      console.log('  lastmod samples:', lastmods.slice(0, 3).join(' | '), '| valid date:', lastmods.every(v => /^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2}:\d{2}(\.\d+)?(Z|[+-]\d{2}:\d{2}))?$/.test(v)));
    }
    if (path === '/llms.txt') console.log(body.split('\n').slice(0, 12).map(line => '  ' + line).join('\n'));
  }

  console.log('\n--- .md twin of each page ---');
  for (const path of PAGES) {
    const mdPath = path === '/' ? '/index.md' : path.replace(/\/$/, '.md');
    const response = await fetch(BASE + mdPath, {headers: {'cache-control': 'no-cache'}});
    const body = await response.text();
    console.log(`${mdPath}  ${response.status}  ${response.headers.get('content-type') || ''}  ${body.length} bytes`);
  }

  console.log('\n--- response headers (home) ---');
  const home = await fetch(BASE + '/', {headers: {'cache-control': 'no-cache'}});
  for (const key of ['strict-transport-security', 'x-content-type-options', 'referrer-policy', 'permissions-policy', 'content-security-policy', 'x-frame-options']) {
    console.log(`  ${key}: ${home.headers.get(key) || '(missing)'}`);
  }
}

main().catch(error => { console.error(error); process.exit(1); });
