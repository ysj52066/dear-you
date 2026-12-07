// Loads the live pages in a real Chrome and checks that the three measurement
// tags actually leave the browser: the script URLs, the globals they create,
// and any CSP violation the console reports.
const {launch} = require('./browser.cjs');

const ORIGIN = process.env.BASE || 'https://xmascardmaker.com';

(async () => {
  const browser = await launch();
  let failed = 0;
  const seen = page => page.events
    .filter(event => event.method === 'Network.requestWillBeSent')
    .map(event => event.params.request.url);
  const consoleErrors = page => page.events
    .filter(event => event.method === 'Log.entryAdded' || event.method === 'Runtime.consoleAPICalled')
    .map(event => JSON.stringify(event.params))
    .filter(text => /Content Security Policy|Refused to|blocked/i.test(text));

  for (const [path, expectClarity] of [['/', true], ['/make', false]]) {
    const page = await browser.newPage('about:blank', 1440, 900);
    await page.send('Log.enable');
    await page.send('Page.navigate', {url: ORIGIN + path});
    await new Promise(resolve => setTimeout(resolve, 8000));
    const urls = seen(page);
    const state = await page.eval(`({
      ready: document.readyState,
      dataLayer: Array.isArray(window.dataLayer) ? window.dataLayer.length : -1,
      clarity: typeof window.clarity,
      scripts: Array.from(document.scripts).map(s => s.src).filter(Boolean)
    })`);
    const ga = urls.some(url => url.includes('googletagmanager.com/gtag/js'));
    const clarity = urls.some(url => url.includes('clarity.ms/tag/'));
    const pvuv = urls.some(url => url.includes('pvuv.ai/f.js'));
    const hits = urls.filter(url => /\/g\/collect|clarity\.ms\/collect|in\.pvuv\.ai/.test(url));
    console.log(`\n${path}`);
    console.log(`  ga4 request      ${ga ? 'yes' : 'NO'}`);
    console.log(`  clarity request  ${clarity ? 'yes' : 'NO'} (expected ${expectClarity ? 'yes' : 'no'})`);
    console.log(`  pvuv request     ${pvuv ? 'yes' : 'NO'}`);
    console.log(`  collect hits     ${hits.length}`);
    for (const hit of hits.slice(0, 3)) console.log(`    ${hit.slice(0, 120)}`);
    console.log(`  dataLayer        ${state.dataLayer}`);
    console.log(`  clarity global   ${state.clarity}`);
    const csp = consoleErrors(page);
    if (csp.length) console.log('  CSP/console     ', csp.slice(0, 3).join(' | '));
    if (!ga || !pvuv || clarity !== expectClarity || !hits.length || csp.length) failed++;
    page.close();
  }
  await browser.close();
  console.log(failed ? `\n${failed} page(s) failed` : '\nanalytics checks passed');
  process.exit(failed ? 1 : 0);
})().catch(error => { console.error(error); process.exit(1); });
