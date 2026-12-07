// One-time Cloudflare setup: creates the D1 database, applies the schema,
// stores the session secret and writes the database id into wrangler.jsonc.
// Safe to re-run; it reuses anything that already exists.
const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const here = path.join(__dirname, '..');
const configPath = path.join(here, 'wrangler.jsonc');
const DB_NAME = 'dear-you';
const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i;

const run = (command, input) => spawnSync(command, {
  cwd: here, shell: true, encoding: 'utf8', input,
  stdio: [input == null ? 'ignore' : 'pipe', 'pipe', 'pipe'],
});

const say = message => console.log(message);
const die = (message, extra) => {
  console.error('\n' + message);
  if (extra) console.error(String(extra).trim().slice(0, 1200));
  process.exit(1);
};

say('1/4  Checking that wrangler is signed in…');
const who = run('npx wrangler whoami');
if (who.status !== 0 || /not (logged in|authenticated)|You are not/i.test(who.stdout + who.stderr)) {
  die('Wrangler is not signed in. Run this first, finish the browser prompt, then run `npm run setup` again:\n\n    npx wrangler login\n');
}

say('2/4  Looking for the D1 database "' + DB_NAME + '"…');
let databaseId = null;
const list = run('npx wrangler d1 list --json');
if (list.status === 0) {
  try {
    const rows = JSON.parse(list.stdout.slice(list.stdout.indexOf('[')));
    const match = rows.find(row => (row.name || '') === DB_NAME);
    if (match) databaseId = match.uuid || match.database_id || match.id;
  } catch { /* fall through to creation */ }
}
if (!databaseId) {
  say('     Creating it now…');
  const created = run('npx wrangler d1 create ' + DB_NAME);
  const found = created.stdout.match(UUID) || created.stderr.match(UUID);
  if (!found) die('Could not create the database. Run `npx wrangler d1 create ' + DB_NAME + '` yourself and paste the id into wrangler.jsonc.', created.stdout + created.stderr);
  databaseId = found[0];
}
say('     database_id = ' + databaseId);

let config = fs.readFileSync(configPath, 'utf8');
config = config.replace(/("database_id"\s*:\s*")[^"]*(")/, '$1' + databaseId + '$2');
fs.writeFileSync(configPath, config, 'utf8');

say('3/4  Applying schema.sql to the remote database…');
const schema = run('npx wrangler d1 execute ' + DB_NAME + ' --remote --file=schema.sql --yes');
if (schema.status !== 0) die('Schema failed. You can retry with:\n\n    npx wrangler d1 execute ' + DB_NAME + ' --remote --file=schema.sql\n', schema.stdout + schema.stderr);
say('     Tables ready.');

say('4/4  Storing SESSION_SECRET…');
const secret = crypto.randomBytes(32).toString('hex');
const put = run('npx wrangler secret put SESSION_SECRET', secret + '\n');
if (put.status !== 0) {
  console.error('     Could not store the secret automatically. Run:\n\n    npx wrangler secret put SESSION_SECRET\n\nand paste this value:\n' + secret + '\n');
}

say('\nDone. Next:\n\n    npm run deploy\n\nThen open the URL wrangler prints and try sending a card (demo sign-in is on by default).');
