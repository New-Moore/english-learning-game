-- Initial schema for a fresh install (empty state: no player progress,
-- no lessons, no vocabulary — everything is created by playing).
-- Squashed from the app's migration history; table definitions match
-- server/src/schema.ts exactly.

CREATE TABLE lessons (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  date TEXT NOT NULL UNIQUE,
  theme_en TEXT NOT NULL,
  theme_zh TEXT NOT NULL,
  payload_json TEXT NOT NULL,
  completed_at INTEGER,
  quiz_score INTEGER,
  quiz_total INTEGER,
  created_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE vocab (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  word TEXT NOT NULL,
  phonetic TEXT NOT NULL DEFAULT '',
  part_of_speech TEXT NOT NULL DEFAULT '',
  meaning_zh TEXT NOT NULL DEFAULT '',
  example_en TEXT NOT NULL DEFAULT '',
  example_zh TEXT NOT NULL DEFAULT '',
  source TEXT NOT NULL DEFAULT 'manual',
  mastery INTEGER NOT NULL DEFAULT 0,
  review_count INTEGER NOT NULL DEFAULT 0,
  next_review_date TEXT,
  created_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE practice_log (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  date TEXT NOT NULL,
  kind TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE player_state (
  id INTEGER PRIMARY KEY,
  xp INTEGER NOT NULL DEFAULT 0,
  gems INTEGER NOT NULL DEFAULT 0,
  placement_tier INTEGER,
  star_gate_stage_id TEXT
);
--> statement-breakpoint
CREATE TABLE xp_events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  event_key TEXT NOT NULL UNIQUE,
  kind TEXT NOT NULL,
  xp INTEGER NOT NULL DEFAULT 0,
  gems INTEGER NOT NULL DEFAULT 0,
  date TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE level_results (
  level_id TEXT PRIMARY KEY,
  stars INTEGER NOT NULL DEFAULT 0,
  best_score INTEGER NOT NULL DEFAULT 0,
  best_total INTEGER NOT NULL DEFAULT 0,
  completions INTEGER NOT NULL DEFAULT 0,
  is_boss INTEGER NOT NULL DEFAULT 0,
  updated_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE achievements (
  id TEXT PRIMARY KEY,
  unlocked_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE mistakes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  dedupe_key TEXT NOT NULL UNIQUE,
  stage_id TEXT NOT NULL DEFAULT '',
  kind TEXT NOT NULL DEFAULT '',
  prompt TEXT NOT NULL,
  correct_answer TEXT NOT NULL,
  wrong_answer TEXT NOT NULL DEFAULT '',
  detail_zh TEXT NOT NULL DEFAULT '',
  options_json TEXT NOT NULL DEFAULT '[]',
  mastered INTEGER NOT NULL DEFAULT 0,
  wrong_count INTEGER NOT NULL DEFAULT 1,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE learned_words (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  word TEXT NOT NULL,
  word_key TEXT NOT NULL UNIQUE,
  meaning_zh TEXT NOT NULL DEFAULT '',
  example_en TEXT NOT NULL DEFAULT '',
  mastered INTEGER NOT NULL DEFAULT 0,
  learned_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
