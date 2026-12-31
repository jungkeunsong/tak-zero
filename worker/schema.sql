-- TAK! 0.XX (탁! 0.초) Cloudflare D1 (SQLite) Schema
-- Automatically applied by worker/db.ts on first request, or manually via:
-- npx wrangler d1 execute tak-zero-db --remote --file=./worker/schema.sql

CREATE TABLE IF NOT EXISTS players (
  nickname_lower TEXT PRIMARY KEY,
  nickname TEXT NOT NULL,
  pin_hash TEXT NOT NULL,
  player_token_hash TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS run_sessions (
  id TEXT PRIMARY KEY,
  mode TEXT NOT NULL CHECK (mode IN ('daily_time_attack', 'weekly_relay')),
  challenges_json TEXT NOT NULL,
  period_key TEXT NOT NULL,
  started_at_ms INTEGER NOT NULL,
  expires_at_ms INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'completed', 'expired'))
);

CREATE TABLE IF NOT EXISTS runs (
  id TEXT PRIMARY KEY,
  session_id TEXT NOT NULL,
  player_token_hash TEXT NOT NULL,
  nickname TEXT NOT NULL,
  mode TEXT NOT NULL CHECK (mode IN ('daily_time_attack', 'weekly_relay')),
  period_key TEXT NOT NULL,
  challenge_id TEXT,
  clear_time_ms INTEGER NOT NULL,
  score INTEGER NOT NULL,
  ceremony_shape TEXT NOT NULL,
  ceremony_tier TEXT NOT NULL,
  ceremony_symbol TEXT NOT NULL,
  ceremony_title TEXT NOT NULL,
  ceremony_quote TEXT NOT NULL,
  ceremony_bonus INTEGER NOT NULL,
  stage_times_json TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS leaderboard_entries (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  player_token_hash TEXT NOT NULL,
  nickname TEXT NOT NULL,
  nickname_lower TEXT NOT NULL,
  mode TEXT NOT NULL CHECK (mode IN ('daily_time_attack', 'weekly_relay')),
  period_key TEXT NOT NULL,
  challenge_id TEXT,
  clear_time_ms INTEGER NOT NULL,
  score INTEGER NOT NULL,
  ceremony_shape TEXT NOT NULL,
  ceremony_tier TEXT NOT NULL,
  ceremony_symbol TEXT NOT NULL,
  ceremony_title TEXT NOT NULL,
  ceremony_quote TEXT NOT NULL,
  ceremony_bonus INTEGER NOT NULL,
  run_id TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE(player_token_hash, mode, period_key),
  UNIQUE(nickname_lower, mode, period_key)
);

CREATE INDEX IF NOT EXISTS idx_lb_daily
  ON leaderboard_entries (mode, period_key, clear_time_ms ASC, ceremony_bonus DESC, updated_at ASC);

CREATE INDEX IF NOT EXISTS idx_lb_weekly
  ON leaderboard_entries (mode, period_key, score DESC, clear_time_ms ASC, updated_at ASC);
