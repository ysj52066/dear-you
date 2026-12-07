-- Dear You — D1 schema. Applied by `npm run setup` (or manually with
-- npx wrangler d1 execute dear-you --remote --file=schema.sql).

CREATE TABLE IF NOT EXISTS users (
  id            TEXT PRIMARY KEY,
  provider      TEXT NOT NULL,          -- google | apple | email | demo
  provider_sub  TEXT NOT NULL,          -- stable id from the provider, never the email
  email         TEXT,
  name          TEXT,
  created_at    INTEGER NOT NULL,
  UNIQUE (provider, provider_sub)
);

CREATE TABLE IF NOT EXISTS cards (
  id          TEXT PRIMARY KEY,
  owner_id    TEXT NOT NULL,
  slug        TEXT NOT NULL UNIQUE,
  state_json  TEXT NOT NULL,            -- everything except the photos
  created_at  INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS cards_owner ON cards (owner_id, created_at DESC);

-- One row per photo keeps every row small, which is what D1 cares about.
CREATE TABLE IF NOT EXISTS card_photos (
  card_id  TEXT NOT NULL,
  idx      INTEGER NOT NULL,
  data     TEXT NOT NULL,               -- data:image/jpeg;base64,...
  caption  TEXT,
  PRIMARY KEY (card_id, idx)
);

CREATE TABLE IF NOT EXISTS magic_links (
  token_hash  TEXT PRIMARY KEY,
  email       TEXT NOT NULL,
  expires_at  INTEGER NOT NULL,
  used        INTEGER NOT NULL DEFAULT 0
);

CREATE INDEX IF NOT EXISTS magic_links_email ON magic_links (email);
