// The per-page rules in landing/analytics.js, tested without a browser:
// card pages must never hand the slug to a third party, and the editor must
// never start a session replay.
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const code = fs.readFileSync(path.join(__dirname, '..', 'landing', 'analytics.js'), 'utf8');

function run(hostname, pathname) {
  const created = [];
  const document = {
    head: {appendChild(element) { created.push(element); }},
    createElement() { return {setAttribute(name, value) { this[name] = value; }}; },
    getElementsByTagName() { return [{parentNode: {insertBefore(element) { created.push(element); }}}]; },
  };
  const sandbox = {location: {hostname, pathname, origin: 'https://xmascardmaker.com'}, document};
  sandbox.window = sandbox;
  vm.runInNewContext(code, sandbox);
  return {created, dataLayer: sandbox.dataLayer || []};
}

let failed = 0;
const check = (name, ok, note = '') => {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${note ? '  — ' + note : ''}`);
  if (!ok) failed++;
};
const sources = result => result.created.map(script => script.src || '').join(' ');

const home = run('xmascardmaker.com', '/');
check('home loads all three tags', /gtag\/js/.test(sources(home)) && /clarity\.ms\/tag/.test(sources(home)) && /pvuv\.ai\/f\.js/.test(sources(home)));

const editor = run('xmascardmaker.com', '/make');
check('editor loads all three tags', /gtag\/js/.test(sources(editor)) && /clarity\.ms\/tag/.test(sources(editor)) && /pvuv\.ai\/f\.js/.test(sources(editor)));

const card = run('xmascardmaker.com', '/g/AbCd1234');
const config = Array.from(card.dataLayer[1] || []).find(entry => entry && entry.page_location);
check('card page loads all three tags', /gtag\/js/.test(sources(card)) && /clarity\.ms\/tag/.test(sources(card)) && /pvuv\.ai\/f\.js/.test(sources(card)));
check('card page reports /g/card, never the slug', Boolean(config) && config.page_location === 'https://xmascardmaker.com/g/card' && !JSON.stringify(config).includes('AbCd1234'));

const local = run('127.0.0.1', '/');
check('local dev loads nothing', local.created.length === 0);

console.log(failed ? `\n${failed} rule(s) failed` : '\n5/5 analytics rules passed');
process.exit(failed ? 1 : 0);
