# Dear You

Write a Christmas letter, choose a paper-cut card, light up a tree of particles,
and send it as a link. The person who receives it needs no account — they open
the link, break a wax seal, and the letter opens into a card.

Live product, one deployment: **Cloudflare Worker + D1 + static assets**.

## What it does

- **The editor** (`/`) — letter fields, four paper-cut covers, a photo strip, and
  a full scene editor for the tree: colours, glow, ribbon, snow, camera.
- **The tree** (`/tree.html`) — the particle tree on its own, for a big screen or
  a background loop.
- **The link** (`/g/<slug>`) — a saved card. It renders the envelope, the card and
  the tree, with an Open Graph preview built from the sender's own words.
- **Sign-in** — Google, Apple, or an email magic link. Sending requires an
  account; receiving never does.

## How sending works

1. Write the card in the editor and press **Send & save → Send as a link**.
2. Not signed in yet? The sign-in dialog opens first. Nothing is sent before that.
3. The Worker stores the card in D1 and returns `/g/<slug>`.
4. Share that link. The recipient opens it with no account, no app, no download.

The plain `Save image (PNG)`, `Save card (HTML)` and tree-style JSON actions keep
working offline — the editor never needs the server to be useful.

## Stack

| Piece | What it is |
| --- | --- |
| `dist/` | Three static pages plus external art, fonts and Open Graph images, built by `build.cjs` |
| `worker/index.js` | The only server code: `/api/*`, `/auth/*`, `/g/<slug>`, everything else falls through to assets |
| `schema.sql` | D1 tables: `users`, `cards`, `card_photos`, `magic_links` |
| `cloud.js` | The app's only network code; if it fails, the editor still runs |

Cards store a sanitised copy of the editor state (server-side whitelist), so a
crafted request cannot inject markup or break the renderer. Photos live one row
each to stay well inside D1 row limits.

## Local development

```bash
npm ci
npm run build          # writes dist/
npm run dev            # wrangler dev on http://127.0.0.1:8788
```

`npm run dev` passes a throwaway `SESSION_SECRET` and turns on `DEBUG_ERRORS`, so
local 500s come back with a stack trace. It is not used in production.

First run only — create the local database and apply the schema:

```bash
npx wrangler d1 execute dear-you --local --file=schema.sql
```

No Cloudflare account? `npm start` builds and serves `dist/` with a tiny Node
server. The editor works; sending does not.

## Deploying to Cloudflare

```bash
npx wrangler login          # opens a browser, one time
npm run setup               # creates the D1 database, applies schema.sql,
                            # writes database_id into wrangler.jsonc and
                            # stores SESSION_SECRET as a Worker secret
npm run deploy
```

Then, to go past demo sign-in:

| What | Where to get it | Set with |
| --- | --- | --- |
| Google sign-in | Google Cloud Console → OAuth client (Web) → redirect `https://your.domain/auth/google/callback` | `wrangler secret put GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` |
| Apple sign-in | Apple Developer → Services ID + Key → redirect `https://your.domain/auth/apple/callback` | `APPLE_CLIENT_ID`, `APPLE_TEAM_ID`, `APPLE_KEY_ID`, `APPLE_PRIVATE_KEY` |
| Email sign-in | resend.com API key and a verified sending domain | `RESEND_API_KEY`, `FROM_EMAIL` |
| Site origin | your custom domain | `PUBLIC_ORIGIN` in `wrangler.jsonc` |

Finally set `DEMO_LOGIN` to `"false"` in `wrangler.jsonc` and deploy again — that
removes the one-click test login.

## Checks

```bash
node qa/verify-en.cjs            # 14 checks: English, art, tree, mobile, no errors
node qa/verify-worker.cjs        # 19 checks: API, sessions, storage, XSS, deletion
node qa/verify-gift-browser.cjs  # 10 checks: a sent card in a real browser
node qa/verify-send-flow.cjs     #  7 checks: sign-in gate → link → seal → card
```

The last three need `wrangler dev` running on port 8788. Screenshots land in
`qa/shots/`.

## Credits and licenses

This is a mixed-license repository — see `LICENSE` and `THIRD_PARTY_NOTICES.txt`.

- The paper-cut card engine, its shaders and the four cover artworks are
  **PolyForm Noncommercial 1.0.0**, © 2026 dongliang. Dear You is a free site,
  which that license permits; it may not be sold, and the notices stay in place.
- The particle tree renderer and tree geometry came from upstream snapshots that
  shipped without a license; their notices are kept and no extra rights are
  claimed over them.
- Typefaces: Caveat and Pinyon Script, SIL Open Font License (texts in
  `third_party/fonts/`).

Changes from the upstream project: Chinese copy and the Bilibili Toy host are
gone, Google/Apple/email sign-in and link delivery replace them, the 17 MB
single-file build became external assets (~860 KB page + art on demand), and the
whole thing now runs as one Cloudflare Worker.
