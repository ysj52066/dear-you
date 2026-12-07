// Dear You — one Worker for the whole product.
//
// Static files (index.html, tree.html, art, fonts) are served by the assets
// binding. This module only answers the paths that need state: /g/<slug>,
// /auth/* and /api/*.
//
// Bindings: ASSETS, DB (D1)
// Vars:     PUBLIC_ORIGIN, SESSION_SECRET, DEMO_LOGIN
// Secrets:  GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET
//           APPLE_CLIENT_ID, APPLE_TEAM_ID, APPLE_KEY_ID, APPLE_PRIVATE_KEY
//           RESEND_API_KEY, FROM_EMAIL
const DAY = 86400;
const SESSION_COOKIE = 'dy_session';
const STATE_COOKIE = 'dy_state';
const MAGIC_TTL = 20 * 60;
const SESSION_TTL = 30 * DAY;

// ── small helpers ────────────────────────────────────────────────────────────
const json = (data, status = 200, headers = {}) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...headers },
  });

const fail = (message, status = 400) => json({ error: message }, status);

const b64url = bytes => btoa(String.fromCharCode(...new Uint8Array(bytes)))
  .replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const b64urlDecode = text => Uint8Array.from(atob(text.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
const encoder = new TextEncoder();

const escapeHTML = value => String(value ?? '').replace(/[&<>"']/g, c => (
  { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
));

const safeJSON = value => JSON.stringify(value)
  .replace(/</g, '\\u003c').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');

const randomId = (bytes = 16) => b64url(crypto.getRandomValues(new Uint8Array(bytes)));
const SLUG_ALPHABET = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const randomSlug = (length = 8) => {
  const raw = crypto.getRandomValues(new Uint8Array(length));
  return Array.from(raw, byte => SLUG_ALPHABET[byte % SLUG_ALPHABET.length]).join('');
};

const readCookie = (request, name) => {
  const raw = request.headers.get('cookie') || '';
  for (const part of raw.split(';')) {
    const index = part.indexOf('=');
    if (index < 0) continue;
    if (part.slice(0, index).trim() === name) return decodeURIComponent(part.slice(index + 1).trim());
  }
  return null;
};

const cookieHeader = (name, value, { maxAge = SESSION_TTL, sameSite = 'Lax', secure = true } = {}) =>
  `${name}=${encodeURIComponent(value)}; Path=/; HttpOnly; ${secure ? 'Secure; ' : ''}SameSite=${sameSite}; Max-Age=${maxAge}`;

const clearCookie = name =>
  `${name}=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0`;

async function hmac(secret, data) {
  if (!secret) throw new Error('SESSION_SECRET is not configured for this deployment.');
  const key = await crypto.subtle.importKey('raw', encoder.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return b64url(await crypto.subtle.sign('HMAC', key, encoder.encode(data)));
}

async function sha256Hex(text) {
  const digest = await crypto.subtle.digest('SHA-256', encoder.encode(text));
  return [...new Uint8Array(digest)].map(b => b.toString(16).padStart(2, '0')).join('');
}

async function createSession(env, userId) {
  const payload = b64url(encoder.encode(JSON.stringify({ u: userId, exp: Math.floor(Date.now() / 1000) + SESSION_TTL })));
  return `${payload}.${await hmac(env.SESSION_SECRET, payload)}`;
}

async function readSession(env, request) {
  const token = readCookie(request, SESSION_COOKIE);
  if (!token || !token.includes('.')) return null;
  const [payload, signature] = token.split('.');
  const expected = await hmac(env.SESSION_SECRET, payload);
  if (expected !== signature) return null;
  try {
    const data = JSON.parse(new TextDecoder().decode(b64urlDecode(payload)));
    if (!data?.u || !data.exp || data.exp * 1000 < Date.now()) return null;
    return data;
  } catch {
    return null;
  }
}

const originOf = (request, env) => (env.PUBLIC_ORIGIN || new URL(request.url).origin).replace(/\/+$/, '');

// ── the card payload is a small, fixed shape ─────────────────────────────────
const COVERS = ['winter-moonlight', 'forest-letter', 'gift-atelier', 'snow-town', 'stars', 'letter', 'photo'];
const THEMES = ['forest', 'moon', 'berry', 'rose'];
const SHAPES = ['classic', 'spiral', 'fir'];
const TOPPERS = ['heart', 'star', 'none'];
const PHOTO_LIMIT = 6;
const PHOTO_BYTES = 420_000;

const clampNumber = (value, min, max, fallback) => {
  const number = Number(value);
  return Number.isFinite(number) ? Math.min(max, Math.max(min, number)) : fallback;
};
const hex = (value, fallback) => (/^#[\da-f]{6}$/i.test(value || '') ? value : fallback);
const text = (value, limit, fallback = '') =>
  typeof value === 'string' ? Array.from(value).slice(0, limit).join('').replace(/\r/g, '') : fallback;

function sanitizeState(raw) {
  const input = raw && typeof raw === 'object' ? raw : {};
  const out = {};
  out.recipient = text(input.recipient, 30);
  out.sender = text(input.sender, 30);
  out.title = text(input.title, 36, 'Merry Christmas');
  out.message = text(input.message, 400, 'I would love to spend\nthis winter with you.');
  out.date = /^\d{4}-\d{2}-\d{2}$/.test(input.date || '') ? input.date : '2026-12-25';
  out.theme = THEMES.includes(input.theme) ? input.theme : 'rose';
  out.shape = SHAPES.includes(input.shape) ? input.shape : 'classic';
  out.cover = COVERS.includes(input.cover) ? input.cover : 'forest-letter';
  out.topper = TOPPERS.includes(input.topper) ? input.topper : 'star';
  out.bodyColor = hex(input.bodyColor, '#f5e8f3');
  out.light = hex(input.light, '#e8b6d3');
  out.ribbonColor = hex(input.ribbonColor, '#eeb9d5');
  out.topperColor = hex(input.topperColor, '#ffe7a5');
  out.particleColor = hex(input.particleColor, '#eef4f8');
  out.sceneBackground = hex(input.sceneBackground, '#040306');
  out.sceneHazeColor = hex(input.sceneHazeColor, '#6d7988');
  out.galaxyColor = hex(input.galaxyColor, '#dce8ef');
  for (const [key, min, max, fallback] of [
    ['paperDepth', 0, 100, 60], ['ornaments', 0, 80, 44], ['snow', 0, 100, 100],
    ['pointSize', 20, 180, 72], ['brightness', 15, 140, 100], ['glow', 0, 100, 48],
    ['ribbonWidth', 15, 180, 70], ['ribbonLoops', 2, 7, 4.85], ['ribbonGlow', 10, 150, 75],
    ['topperSize', 40, 160, 75], ['topperGlow', 0, 150, 65], ['speed', 50, 160, 100],
    ['treeScale', 40, 180, 100], ['sceneHaze', 0, 200, 100], ['sceneZoom', 65, 150, 100],
    ['sceneTilt', 0, 85, 43], ['galaxyDensity', 0, 100, 100], ['galaxySpeed', 0, 200, 100],
    ['particleSize', 20, 240, 100], ['particleSpeed', 0, 200, 100], ['particleOpacity', 0, 100, 85],
    ['particleWind', -100, 100, 0], ['particleDepth', 0, 100, 100],
  ]) out[key] = clampNumber(input[key], min, max, fallback);
  out.particleMode = ['snow', 'motes'].includes(input.particleMode) ? input.particleMode : 'snow';
  out.groundMode = ['snow', 'motes'].includes(input.groundMode) ? input.groundMode : 'snow';
  out.ribbon = typeof input.ribbon === 'boolean' ? input.ribbon : true;
  out.rotate = typeof input.rotate === 'boolean' ? input.rotate : true;
  out.music = typeof input.music === 'boolean' ? input.music : true;
  out.galaxyVisible = typeof input.galaxyVisible === 'boolean' ? input.galaxyVisible : true;
  out.treeModel = 'spruce';
  out.photos = (Array.isArray(input.photos) ? input.photos : [])
    .slice(0, PHOTO_LIMIT)
    .filter(photo => typeof photo?.data === 'string'
      && /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(photo.data)
      && photo.data.length <= PHOTO_BYTES)
    .map(photo => ({ data: photo.data, caption: text(photo.caption, 24) }));
  if (input.treeLooks && typeof input.treeLooks === 'object') out.treeLooks = input.treeLooks;
  return out;
}

// ── database ─────────────────────────────────────────────────────────────────
async function upsertUser(env, { provider, sub, email, name }) {
  const existing = await env.DB.prepare('SELECT * FROM users WHERE provider = ? AND provider_sub = ?')
    .bind(provider, sub).first();
  if (existing) {
    if ((email && email !== existing.email) || (name && name !== existing.name)) {
      await env.DB.prepare('UPDATE users SET email = ?, name = ? WHERE id = ?')
        .bind(email || existing.email, name || existing.name, existing.id).run();
      return { ...existing, email: email || existing.email, name: name || existing.name };
    }
    return existing;
  }
  const id = randomId(12);
  await env.DB.prepare('INSERT INTO users (id, provider, provider_sub, email, name, created_at) VALUES (?, ?, ?, ?, ?, ?)')
    .bind(id, provider, sub, email || null, name || null, Math.floor(Date.now() / 1000)).run();
  return { id, provider, provider_sub: sub, email, name };
}

async function loadCard(env, slug) {
  const row = await env.DB.prepare('SELECT * FROM cards WHERE slug = ?').bind(slug).first();
  if (!row) return null;
  const photos = await env.DB.prepare('SELECT idx, data, caption FROM card_photos WHERE card_id = ? ORDER BY idx')
    .bind(row.id).all();
  const state = JSON.parse(row.state_json);
  state.photos = (photos.results || []).map(photo => ({ data: photo.data, caption: photo.caption || '' }));
  return { ...row, state };
}

async function saveCard(env, userId, state) {
  const id = randomId(12);
  const now = Math.floor(Date.now() / 1000);
  const photos = state.photos || [];
  const payload = { ...state };
  delete payload.photos;

  for (let attempt = 0; attempt < 6; attempt++) {
    const slug = randomSlug();
    const taken = await env.DB.prepare('SELECT 1 FROM cards WHERE slug = ?').bind(slug).first();
    if (taken) continue;
    await env.DB.prepare('INSERT INTO cards (id, owner_id, slug, state_json, created_at) VALUES (?, ?, ?, ?, ?)')
      .bind(id, userId, slug, JSON.stringify(payload), now).run();
    for (const [index, photo] of photos.entries()) {
      await env.DB.prepare('INSERT INTO card_photos (card_id, idx, data, caption) VALUES (?, ?, ?, ?)')
        .bind(id, index, photo.data, photo.caption || '').run();
    }
    return { id, slug };
  }
  throw new Error('Could not allocate a link, try again.');
}

// ── Apple client secret (ES256 JWT) ──────────────────────────────────────────
async function appleClientSecret(env) {
  const pem = (env.APPLE_PRIVATE_KEY || '').replace(/\\n/g, '\n');
  const body = pem.replace(/-----[^-]+-----/g, '').replace(/\s+/g, '');
  const der = Uint8Array.from(atob(body), c => c.charCodeAt(0));
  const key = await crypto.subtle.importKey('pkcs8', der, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
  const now = Math.floor(Date.now() / 1000);
  const header = b64url(encoder.encode(JSON.stringify({ alg: 'ES256', kid: env.APPLE_KEY_ID })));
  const claims = b64url(encoder.encode(JSON.stringify({
    iss: env.APPLE_TEAM_ID, iat: now, exp: now + 3600,
    aud: 'https://appleid.apple.com', sub: env.APPLE_CLIENT_ID,
  })));
  const signature = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, encoder.encode(`${header}.${claims}`));
  return `${header}.${claims}.${b64url(signature)}`;
}

// ── routes ───────────────────────────────────────────────────────────────────
async function handleMe(request, env) {
  const session = await readSession(env, request);
  const demo = env.DEMO_LOGIN === 'true';
  if (!session) return json({ user: null, demo });
  const user = await env.DB.prepare('SELECT id, email, name FROM users WHERE id = ?').bind(session.u).first();
  if (!user) return json({ user: null, demo }, 200, { 'set-cookie': clearCookie(SESSION_COOKIE) });
  return json({ user: { id: user.id, email: user.email, name: user.name }, demo });
}

async function handleCreateCard(request, env) {
  const session = await readSession(env, request);
  if (!session) return fail('Sign in to send a card.', 401);
  let body;
  try { body = await request.json(); } catch { return fail('That request was not valid JSON.'); }
  const size = Number(request.headers.get('content-length') || 0);
  if (size > 6_000_000) return fail('That card is too large.', 413);
  const state = sanitizeState(body?.state);
  const { slug } = await saveCard(env, session.u, state);
  return json({ slug, url: `${originOf(request, env)}/g/${slug}` });
}

async function handleListCards(request, env) {
  const session = await readSession(env, request);
  if (!session) return fail('Sign in first.', 401);
  const rows = await env.DB.prepare(
    'SELECT slug, state_json, created_at FROM cards WHERE owner_id = ? ORDER BY created_at DESC LIMIT 60',
  ).bind(session.u).all();
  const cards = (rows.results || []).map(row => {
    const state = JSON.parse(row.state_json);
    return { slug: row.slug, title: state.title, recipient: state.recipient, cover: state.cover, createdAt: row.created_at };
  });
  return json({ cards });
}

async function handleDeleteCard(request, env, slug) {
  const session = await readSession(env, request);
  if (!session) return fail('Sign in first.', 401);
  const card = await env.DB.prepare('SELECT id, owner_id FROM cards WHERE slug = ?').bind(slug).first();
  if (!card || card.owner_id !== session.u) return fail('Not found.', 404);
  await env.DB.prepare('DELETE FROM card_photos WHERE card_id = ?').bind(card.id).run();
  await env.DB.prepare('DELETE FROM cards WHERE id = ?').bind(card.id).run();
  return json({ ok: true });
}

async function giftPage(request, env, slug) {
  const card = await loadCard(env, slug);
  if (!card) {
    const asset = await env.ASSETS.fetch(new URL('/404.html', request.url));
    return new Response(await asset.text(), { status: 404, headers: { 'content-type': 'text/html; charset=utf-8' } });
  }
  const asset = await env.ASSETS.fetch(new URL('/gift.html', request.url));
  let html = await asset.text();

  const seed = { version: 2, mode: 'gift', draftId: `gift-${slug}`, musicPreference: card.state.music, state: card.state };
  html = html.replace(/(<script\b[^>]*\bid="card-data"[^>]*>)([\s\S]*?)(<\/script>)/, (_, start, _old, end) => start + safeJSON(seed) + end);

  const title = card.state.title || 'A letter for you';
  const recipient = card.state.recipient ? ` for ${card.state.recipient}` : '';
  const origin = originOf(request, env);
  const coverName = COVERS.includes(card.state.cover) ? card.state.cover : 'forest-letter';
  html = html.replace(/<title>[\s\S]*?<\/title>/, `<title>${escapeHTML(title + recipient)} — Dear You</title>`);
  html = html.replace('<!--OG_META-->', [
    '<meta property="og:type" content="website">',
    '<meta property="og:site_name" content="Dear You">',
    `<meta property="og:title" content="${escapeHTML(title + recipient)}">`,
    `<meta property="og:description" content="${escapeHTML((card.state.sender ? `From ${card.state.sender}. ` : '') + (card.state.message || '').slice(0, 120).replace(/\s+/g, ' '))}">`,
    `<meta property="og:image" content="${origin}/og/${coverName}.jpg">`,
    '<meta property="og:image:width" content="1200">',
    '<meta property="og:image:height" content="630">',
    `<meta property="og:url" content="${origin}/g/${slug}">`,
    '<meta name="twitter:card" content="summary_large_image">',
    '<meta name="robots" content="noindex, nofollow">',
  ].join(''));

  return new Response(html, {
    headers: {
      'content-type': 'text/html; charset=utf-8',
      'cache-control': 'public, max-age=60, s-maxage=300',
      'x-robots-tag': 'noindex',
    },
  });
}

async function startOAuth(request, env, provider) {
  const origin = originOf(request, env);
  const state = randomId(12);
  const secureCookie = cookieHeader(STATE_COOKIE, state, { maxAge: 600, sameSite: 'None' });
  if (provider === 'google') {
    if (!env.GOOGLE_CLIENT_ID) return fail('Google sign-in is not configured.', 501);
    const url = new URL('https://accounts.google.com/o/oauth2/v2/auth');
    url.searchParams.set('client_id', env.GOOGLE_CLIENT_ID);
    url.searchParams.set('redirect_uri', `${origin}/auth/google/callback`);
    url.searchParams.set('response_type', 'code');
    url.searchParams.set('scope', 'openid email profile');
    url.searchParams.set('state', state);
    url.searchParams.set('prompt', 'select_account');
    return new Response(null, { status: 302, headers: { location: url.toString(), 'set-cookie': secureCookie } });
  }
  if (provider === 'apple') {
    if (!env.APPLE_CLIENT_ID) return fail('Apple sign-in is not configured.', 501);
    const url = new URL('https://appleid.apple.com/auth/authorize');
    url.searchParams.set('client_id', env.APPLE_CLIENT_ID);
    url.searchParams.set('redirect_uri', `${origin}/auth/apple/callback`);
    url.searchParams.set('response_type', 'code');
    url.searchParams.set('scope', 'name email');
    url.searchParams.set('response_mode', 'form_post');
    url.searchParams.set('state', state);
    return new Response(null, { status: 302, headers: { location: url.toString(), 'set-cookie': secureCookie } });
  }
  return fail('Unknown provider.', 404);
}

async function finishSignIn(env, identity) {
  const user = await upsertUser(env, identity);
  const token = await createSession(env, user.id);
  return new Response(null, {
    status: 302,
    headers: { location: '/make?welcome=1', 'set-cookie': cookieHeader(SESSION_COOKIE, token) },
  });
}

async function googleCallback(request, env) {
  const url = new URL(request.url);
  const code = url.searchParams.get('code');
  const state = url.searchParams.get('state');
  if (!code) return fail('Google did not return a code.', 400);
  if (state !== readCookie(request, STATE_COOKIE)) return fail('That sign-in link expired. Please try again.', 400);

  const tokenResponse = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      code,
      client_id: env.GOOGLE_CLIENT_ID,
      client_secret: env.GOOGLE_CLIENT_SECRET,
      redirect_uri: `${originOf(request, env)}/auth/google/callback`,
      grant_type: 'authorization_code',
    }),
  });
  if (!tokenResponse.ok) return fail('Google rejected the sign-in.', 401);
  const tokens = await tokenResponse.json();

  const profileResponse = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
    headers: { authorization: `Bearer ${tokens.access_token}` },
  });
  if (!profileResponse.ok) return fail('Could not read your Google profile.', 401);
  const profile = await profileResponse.json();
  if (!profile?.sub) return fail('Google did not return an account id.', 401);
  return finishSignIn(env, { provider: 'google', sub: profile.sub, email: profile.email, name: profile.name || profile.given_name });
}

async function appleCallback(request, env) {
  const form = await request.formData();
  const code = form.get('code');
  const state = form.get('state');
  if (!code) return fail('Apple did not return a code.', 400);
  if (state !== readCookie(request, STATE_COOKIE)) return fail('That sign-in link expired. Please try again.', 400);

  const tokenResponse = await fetch('https://appleid.apple.com/auth/token', {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      code,
      client_id: env.APPLE_CLIENT_ID,
      client_secret: await appleClientSecret(env),
      grant_type: 'authorization_code',
      redirect_uri: `${originOf(request, env)}/auth/apple/callback`,
    }),
  });
  if (!tokenResponse.ok) return fail('Apple rejected the sign-in.', 401);
  const tokens = await tokenResponse.json();
  const claims = JSON.parse(new TextDecoder().decode(b64urlDecode(tokens.id_token.split('.')[1])));
  if (!claims?.sub) return fail('Apple did not return an account id.', 401);

  let name = null;
  try {
    const user = JSON.parse(form.get('user') || 'null');
    if (user?.name) name = [user.name.firstName, user.name.lastName].filter(Boolean).join(' ');
  } catch { /* Apple only sends the name on the first consent */ }
  return finishSignIn(env, { provider: 'apple', sub: claims.sub, email: claims.email, name });
}

async function sendMagicLink(request, env) {
  let body;
  try { body = await request.json(); } catch { return fail('That request was not valid JSON.'); }
  const email = String(body?.email || '').trim().toLowerCase();
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]{2,}$/.test(email)) return fail('That email address does not look right.');
  if (!env.RESEND_API_KEY || !env.FROM_EMAIL) {
    return fail('Email sign-in is not configured on this deployment. Use Google or Apple instead.', 501);
  }

  const token = randomId(24);
  const now = Math.floor(Date.now() / 1000);
  await env.DB.prepare('DELETE FROM magic_links WHERE email = ? OR expires_at < ?').bind(email, now).run();
  await env.DB.prepare('INSERT INTO magic_links (token_hash, email, expires_at, used) VALUES (?, ?, ?, 0)')
    .bind(await sha256Hex(token), email, now + MAGIC_TTL).run();

  const link = `${originOf(request, env)}/auth/verify?token=${token}`;
  const sent = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { authorization: `Bearer ${env.RESEND_API_KEY}`, 'content-type': 'application/json' },
    body: JSON.stringify({
      from: env.FROM_EMAIL,
      to: email,
      subject: 'Your Dear You sign-in link',
      html: `<p>Tap to sign in to Dear You:</p><p><a href="${link}">${link}</a></p><p>This link works once and expires in 20 minutes. If you did not ask for it, ignore this email.</p>`,
    }),
  });
  if (!sent.ok) return fail('The email could not be sent. Try Google or Apple instead.', 502);
  return json({ ok: true });
}

async function verifyMagicLink(request, env) {
  const url = new URL(request.url);
  const token = url.searchParams.get('token');
  if (!token) return fail('That link is missing its token.', 400);
  const hash = await sha256Hex(token);
  const row = await env.DB.prepare('SELECT * FROM magic_links WHERE token_hash = ?').bind(hash).first();
  if (!row || row.used || row.expires_at * 1000 < Date.now()) {
    return fail('That link has expired. Ask for a new one.', 400);
  }
  await env.DB.prepare('UPDATE magic_links SET used = 1 WHERE token_hash = ?').bind(hash).run();
  return finishSignIn(env, { provider: 'email', sub: row.email, email: row.email, name: null });
}

async function demoSignIn(request, env) {
  if (env.DEMO_LOGIN !== 'true') return fail('Demo sign-in is turned off.', 403);
  return finishSignIn(env, { provider: 'demo', sub: randomId(9), email: null, name: 'Guest' });
}

// ── entry ────────────────────────────────────────────────────────────────────
export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const path = url.pathname;
    const method = request.method;

    // One canonical host. www carries the same pages, so send it to the apex
    // instead of letting Google index two copies of everything.
    if (url.hostname.startsWith('www.')) {
      url.hostname = url.hostname.slice(4);
      return Response.redirect(url.toString(), 301);
    }

    const needsDatabase = path.startsWith('/api/') || path.startsWith('/auth/') || path.startsWith('/g/');
    if (needsDatabase && !env.DB) {
      return fail('This deployment has no database bound. See doc/07-Cloudflare-deploy.md.', 503);
    }

    try {
      if (path === '/api/me' && method === 'GET') return await handleMe(request, env);
      if (path === '/api/cards' && method === 'POST') return await handleCreateCard(request, env);
      if (path === '/api/cards' && method === 'GET') return await handleListCards(request, env);
      if (path.startsWith('/api/cards/') && method === 'DELETE') return await handleDeleteCard(request, env, path.slice('/api/cards/'.length));

      if (path === '/auth/google') return await startOAuth(request, env, 'google');
      if (path === '/auth/google/callback') return await googleCallback(request, env);
      if (path === '/auth/apple') return await startOAuth(request, env, 'apple');
      if (path === '/auth/apple/callback' && method === 'POST') return await appleCallback(request, env);
      if (path === '/auth/email' && method === 'POST') return await sendMagicLink(request, env);
      if (path === '/auth/verify') return await verifyMagicLink(request, env);
      if (path === '/auth/demo') return await demoSignIn(request, env);
      if (path === '/auth/logout') {
        return new Response(null, { status: 302, headers: { location: '/make', 'set-cookie': clearCookie(SESSION_COOKIE) } });
      }

      if (path.startsWith('/g/')) {
        const slug = path.slice(3).replace(/\/+$/, '');
        if (!/^[A-Za-z0-9]{4,32}$/.test(slug)) return await giftPage(request, env, 'missing');
        return await giftPage(request, env, slug);
      }

      if (path.startsWith('/api/') || path.startsWith('/auth/')) return fail('No such endpoint.', 404);

      // The editor is /make; / is the marketing page. Both are static assets,
      // but the editor has no extension, so map it here.
      if (path === '/make' || path === '/make/') {
        const editor = await env.ASSETS.fetch(new URL('/make.html', request.url));
        const headers = new Headers(editor.headers);
        headers.set('content-type', 'text/html; charset=utf-8');
        return new Response(editor.body, { status: editor.status, headers });
      }

      const asset = await env.ASSETS.fetch(request);
      if (asset.status !== 404) return asset;
      const fallback = await env.ASSETS.fetch(new URL('/404.html', request.url));
      return new Response(await fallback.text(), {
        status: 404,
        headers: { 'content-type': 'text/html; charset=utf-8' },
      });
    } catch (error) {
      console.error('worker error', path, error?.stack || error);
      // DEBUG_ERRORS is only ever set by `npm run dev`; on a real deployment the
      // visitor sees the generic message and the stack stays in `wrangler tail`.
      const detail = env.DEBUG_ERRORS === 'true' ? String(error?.stack || error) : null;
      return json({ error: 'Something broke on our side. Please try again.', detail }, 500);
    }
  },
};
