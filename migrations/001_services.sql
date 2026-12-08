BEGIN;
CREATE TABLE IF NOT EXISTS fp_sessions (
  token_hash text PRIMARY KEY,
  role text NOT NULL CHECK (role IN ('admin', 'recipient')),
  expires_at timestamptz NOT NULL,
  credential_version text
);
CREATE INDEX IF NOT EXISTS fp_sessions_expiry ON fp_sessions (expires_at);
CREATE TABLE IF NOT EXISTS fp_invites (
  token_hash text PRIMARY KEY,
  expires_at timestamptz NOT NULL
);
CREATE TABLE IF NOT EXISTS fp_content (
  id text PRIMARY KEY,
  version integer NOT NULL DEFAULT 1 CHECK (version > 0),
  state text NOT NULL DEFAULT 'draft' CHECK (state IN ('draft', 'published', 'withdrawn')),
  draft_revision integer NOT NULL DEFAULT 1,
  published_revision integer,
  published_visibility text CHECK (published_visibility IN ('public', 'recipient')),
  published_at timestamptz,
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK ((state = 'published') = (published_revision IS NOT NULL AND published_visibility IS NOT NULL AND published_at IS NOT NULL))
);
CREATE TABLE IF NOT EXISTS fp_revisions (
  content_id text NOT NULL REFERENCES fp_content (id) ON DELETE CASCADE,
  version integer NOT NULL,
  payload jsonb NOT NULL,
  action text NOT NULL CHECK (action IN ('created', 'saved', 'published', 'rollback', 'imported')),
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (content_id, version)
);
CREATE INDEX IF NOT EXISTS fp_content_publication ON fp_content (published_visibility, published_at DESC, id) WHERE state = 'published';
CREATE TABLE IF NOT EXISTS fp_creator_audit (
  sequence bigserial PRIMARY KEY,
  action text NOT NULL,
  content_id text NOT NULL,
  version integer NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS fp_vaults (
  id text PRIMARY KEY,
  capability_hash text UNIQUE NOT NULL,
  envelope jsonb,
  revision integer NOT NULL DEFAULT 0 CHECK (revision BETWEEN 0 AND 10000),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS fp_vault_ivs (
  vault_id text NOT NULL REFERENCES fp_vaults (id) ON DELETE CASCADE,
  iv text NOT NULL,
  PRIMARY KEY (vault_id, iv)
);
CREATE TABLE IF NOT EXISTS fp_rate_limits (
  key text PRIMARY KEY,
  count integer NOT NULL CHECK (count > 0),
  expires_at timestamptz NOT NULL
);
CREATE INDEX IF NOT EXISTS fp_rate_expiry ON fp_rate_limits (expires_at);
CREATE TABLE IF NOT EXISTS fp_push_subscriptions (
  endpoint text PRIMARY KEY,
  scope text NOT NULL CHECK (scope IN ('public', 'recipient')),
  p256dh text NOT NULL,
  auth text NOT NULL,
  capability_hash text NOT NULL,
  session_hash text REFERENCES fp_sessions (token_hash) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL
);
CREATE TABLE IF NOT EXISTS fp_push_sends (
  content_id text NOT NULL REFERENCES fp_content (id) ON DELETE CASCADE,
  revision integer NOT NULL,
  sent_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (content_id, revision)
);
COMMIT;
