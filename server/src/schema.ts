import { integer, sqliteTable, text } from "drizzle-orm/sqlite-core";

export const lessons = sqliteTable("lessons", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  date: text("date").notNull().unique(),
  themeEn: text("theme_en").notNull(),
  themeZh: text("theme_zh").notNull(),
  payloadJson: text("payload_json").notNull(),
  completedAt: integer("completed_at", { mode: "timestamp_ms" }),
  quizScore: integer("quiz_score"),
  quizTotal: integer("quiz_total"),
  createdAt: integer("created_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
});

export const vocab = sqliteTable("vocab", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  word: text("word").notNull(),
  phonetic: text("phonetic").notNull().default(""),
  partOfSpeech: text("part_of_speech").notNull().default(""),
  meaningZh: text("meaning_zh").notNull().default(""),
  exampleEn: text("example_en").notNull().default(""),
  exampleZh: text("example_zh").notNull().default(""),
  source: text("source", { enum: ["daily", "manual", "travel", "chat"] })
    .notNull()
    .default("manual"),
  mastery: integer("mastery").notNull().default(0),
  reviewCount: integer("review_count").notNull().default(0),
  nextReviewDate: text("next_review_date"),
  createdAt: integer("created_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
});

export const practiceLog = sqliteTable("practice_log", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  date: text("date").notNull(),
  kind: text("kind").notNull(),
  createdAt: integer("created_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
});

// ---- game state ----

export const playerState = sqliteTable("player_state", {
  id: integer("id").primaryKey(),
  xp: integer("xp").notNull().default(0),
  gems: integer("gems").notNull().default(0),
  // Placement-test tier 0..4; null until the test is taken.
  placementTier: integer("placement_tier"),
  // First stage the three-star unlock rule applies to. Set once, on the
  // first open after the rule shipped, to the stage the player was on;
  // stages before it keep their old unlocks (never relocked). Null until set.
  starGateStageId: text("star_gate_stage_id"),
});

export const xpEvents = sqliteTable("xp_events", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  eventKey: text("event_key").notNull().unique(),
  kind: text("kind").notNull(),
  xp: integer("xp").notNull().default(0),
  gems: integer("gems").notNull().default(0),
  date: text("date").notNull(),
  createdAt: integer("created_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
});

export const levelResults = sqliteTable("level_results", {
  levelId: text("level_id").primaryKey(),
  stars: integer("stars").notNull().default(0),
  bestScore: integer("best_score").notNull().default(0),
  bestTotal: integer("best_total").notNull().default(0),
  completions: integer("completions").notNull().default(0),
  isBoss: integer("is_boss").notNull().default(0),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
});

export const achievements = sqliteTable("achievements", {
  id: text("id").primaryKey(),
  unlockedAt: integer("unlocked_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
});

// ---- mistake book & learned words ----

/** One row per distinct question the player got wrong, for re-practice. */
export const mistakes = sqliteTable("mistakes", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  dedupeKey: text("dedupe_key").notNull().unique(),
  stageId: text("stage_id").notNull().default(""),
  kind: text("kind").notNull().default(""),
  prompt: text("prompt").notNull(),
  correctAnswer: text("correct_answer").notNull(),
  wrongAnswer: text("wrong_answer").notNull().default(""),
  detailZh: text("detail_zh").notNull().default(""),
  optionsJson: text("options_json").notNull().default("[]"),
  mastered: integer("mastered").notNull().default(0),
  wrongCount: integer("wrong_count").notNull().default(1),
  createdAt: integer("created_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
});

/** Every word the player has been taught, for the word book and total. */
export const learnedWords = sqliteTable("learned_words", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  word: text("word").notNull(),
  wordKey: text("word_key").notNull().unique(),
  meaningZh: text("meaning_zh").notNull().default(""),
  exampleEn: text("example_en").notNull().default(""),
  mastered: integer("mastered").notNull().default(0),
  learnedAt: integer("learned_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
});
