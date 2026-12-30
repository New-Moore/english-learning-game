import {
  defineAction,
  z,
  type ActionsModule,
  type Ctx,
} from "@hatch/space-sdk";
import { asc, desc, eq, lte, or, isNull } from "drizzle-orm";
import type { BatchItem } from "drizzle-orm/batch";
import * as schema from "./schema";

// ---------- helpers ----------

export function taipeiToday(): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Taipei",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

function addDays(dateStr: string, days: number): string {
  const d = new Date(`${dateStr}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

const vocabItemSchema = z.object({
  word: z.string(),
  phonetic: z.string(),
  partOfSpeech: z.string(),
  meaningZh: z.string(),
  exampleEn: z.string(),
  exampleZh: z.string(),
});

const lessonPayloadSchema = z.object({
  themeEn: z.string(),
  themeZh: z.string(),
  introZh: z.string(),
  vocab: z.array(vocabItemSchema).min(4).max(6),
  sentences: z
    .array(z.object({ en: z.string(), zh: z.string() }))
    .min(3)
    .max(4),
  quiz: z
    .array(
      z.object({
        question: z.string(),
        options: z.array(z.string()).length(4),
        answerIndex: z.number().int().min(0).max(3),
        explanationZh: z.string(),
      }),
    )
    .min(3)
    .max(5),
  conversationPromptEn: z.string(),
  conversationPromptZh: z.string(),
  tipZh: z.string(),
});

type LessonPayload = z.infer<typeof lessonPayloadSchema>;

const lessonOutSchema = z.object({
  date: z.string(),
  themeEn: z.string(),
  themeZh: z.string(),
  introZh: z.string(),
  vocab: z.array(vocabItemSchema),
  sentences: z.array(z.object({ en: z.string(), zh: z.string() })),
  quiz: z.array(
    z.object({
      question: z.string(),
      options: z.array(z.string()),
      answerIndex: z.number(),
      explanationZh: z.string(),
    }),
  ),
  conversationPromptEn: z.string(),
  conversationPromptZh: z.string(),
  tipZh: z.string(),
  completed: z.boolean(),
  quizScore: z.number().nullable(),
  quizTotal: z.number().nullable(),
});

function lessonOut(row: typeof schema.lessons.$inferSelect) {
  const payload = JSON.parse(row.payloadJson) as LessonPayload;
  return {
    date: row.date,
    themeEn: payload.themeEn,
    themeZh: payload.themeZh,
    introZh: payload.introZh,
    vocab: payload.vocab,
    sentences: payload.sentences,
    quiz: payload.quiz,
    conversationPromptEn: payload.conversationPromptEn,
    conversationPromptZh: payload.conversationPromptZh,
    tipZh: payload.tipZh,
    completed: row.completedAt != null,
    quizScore: row.quizScore,
    quizTotal: row.quizTotal,
  };
}

const THEMES = [
  "At the Coffee Shop 咖啡店點餐",
  "Traveling by Train 搭火車旅行",
  "At the Hotel 飯店入住",
  "Small Talk with a Friend 朋友閒聊",
  "Shopping for Clothes 買衣服",
  "At the Restaurant 餐廳用餐",
  "Weather and Seasons 天氣與季節",
  "Health and Feeling Sick 健康與身體不適",
  "At the Airport 機場",
  "Making Plans with Friends 和朋友約時間",
  "Work and Meetings 工作與會議",
  "Cooking at Home 在家煮飯",
  "Movies and Music 電影與音樂",
  "Asking for Directions 問路",
  "Money and Paying 金錢與付款",
  "Hobbies and Weekends 興趣與週末",
  "Technology in Daily Life 日常科技",
  "Family and Home 家人與家庭",
  "Exercise and Sports 運動",
  "Feelings and Opinions 感受與意見",
  "Amazing Animals 驚奇的動物",
  "Our Solar System 太陽系",
  "Food Around the World 世界各地的食物",
  "Great Inventions 改變生活的發明",
  "The Human Body 人體的奧祕",
  "Oceans and Islands 海洋與島嶼",
  "Festivals Around the World 世界節慶",
  "Taiwan for Visitors 向外國朋友介紹台灣",
  "Famous Buildings 有名的建築",
  "Caring for the Earth 愛護地球",
  "Where Words Come From 英文單字的由來",
  "Sports Stories 運動的故事",
];

async function logPractice(ctx: Ctx, kind: string) {
  const db = ctx.db<typeof schema>();
  await db.insert(schema.practiceLog).values({ date: taipeiToday(), kind });
}

async function computeStreak(ctx: Ctx): Promise<number> {
  const db = ctx.db<typeof schema>();
  const rows = await db
    .select({ date: schema.practiceLog.date })
    .from(schema.practiceLog)
    .orderBy(desc(schema.practiceLog.date));
  const days = new Set(rows.map((r) => r.date));
  const today = taipeiToday();
  let cursor = days.has(today) ? today : addDays(today, -1);
  let streak = 0;
  while (days.has(cursor)) {
    streak += 1;
    cursor = addDays(cursor, -1);
  }
  return streak;
}

const vocabOutSchema = z.object({
  id: z.number(),
  word: z.string(),
  phonetic: z.string(),
  partOfSpeech: z.string(),
  meaningZh: z.string(),
  exampleEn: z.string(),
  exampleZh: z.string(),
  source: z.string(),
  mastery: z.number(),
  reviewCount: z.number(),
  nextReviewDate: z.string().nullable(),
  due: z.boolean(),
});

function vocabOut(row: typeof schema.vocab.$inferSelect, today: string) {
  return {
    id: row.id,
    word: row.word,
    phonetic: row.phonetic,
    partOfSpeech: row.partOfSpeech,
    meaningZh: row.meaningZh,
    exampleEn: row.exampleEn,
    exampleZh: row.exampleZh,
    source: row.source,
    mastery: row.mastery,
    reviewCount: row.reviewCount,
    nextReviewDate: row.nextReviewDate,
    due: row.nextReviewDate == null || row.nextReviewDate <= today,
  };
}

// ---------- game ----------

const XP_PER_LEVEL = 100;

async function ensurePlayer(ctx: Ctx) {
  const db = ctx.db<typeof schema>();
  const [row] = await db
    .select()
    .from(schema.playerState)
    .where(eq(schema.playerState.id, 1))
    .limit(1);
  if (row) return row;
  const [inserted] = await db
    .insert(schema.playerState)
    .values({ id: 1, xp: 0 })
    .returning();
  return inserted ?? { id: 1, xp: 0, gems: 0, placementTier: null, starGateStageId: null };
}

/** Daily XP caps per repeatable kind, so replaying one screen can't farm. */
const DAILY_CAPS: Record<string, number> = {
  chat: 30,
  vocab_review: 20,
  listening: 30,
  travel: 15,
  level_replay: 20,
  wordgame: 30,
  reading: 15,
};

/**
 * Awards XP once per eventKey. Returns what was actually granted
 * (0 when the event already happened or the daily cap for the kind is hit).
 * This is the raw grant; `award` below wraps it with automatic quest rewards.
 * (Gems were removed at the player's request; rewards are XP/stars/streak.)
 */
async function awardOnce(
  ctx: Ctx,
  eventKey: string,
  kind: string,
  xp: number,
): Promise<{ xp: number }> {
  const db = ctx.db<typeof schema>();
  const today = taipeiToday();
  const [dup] = await db
    .select({ id: schema.xpEvents.id })
    .from(schema.xpEvents)
    .where(eq(schema.xpEvents.eventKey, eventKey))
    .limit(1);
  if (dup) return { xp: 0 };

  let grantXp = xp;
  const cap = DAILY_CAPS[kind];
  if (cap != null && grantXp > 0) {
    const kindRows = await db
      .select({ xp: schema.xpEvents.xp, kind: schema.xpEvents.kind })
      .from(schema.xpEvents)
      .where(eq(schema.xpEvents.date, today));
    const earned = kindRows
      .filter((r) => r.kind === kind)
      .reduce((sum, r) => sum + r.xp, 0);
    grantXp = Math.max(0, Math.min(grantXp, cap - earned));
  }

  await db.insert(schema.xpEvents).values({
    eventKey,
    kind,
    xp: grantXp,
    date: today,
  });
  const player = await ensurePlayer(ctx);
  await db
    .update(schema.playerState)
    .set({ xp: player.xp + grantXp })
    .where(eq(schema.playerState.id, 1));
  await checkAchievements(ctx);
  return { xp: grantXp };
}

/**
 * Awards XP, then immediately auto-grants any daily quest this completed —
 * the player never has to tap a claim button. The returned total includes
 * the quest bonus, so result screens/toasts show everything just credited.
 */
async function award(
  ctx: Ctx,
  eventKey: string,
  kind: string,
  xp: number,
): Promise<{ xp: number }> {
  const granted = await awardOnce(ctx, eventKey, kind, xp);
  if (kind === "quest") return granted;
  const questBonus = await autoGrantQuests(ctx);
  return { xp: granted.xp + questBonus.xp };
}

const ACHIEVEMENT_IDS = [
  "first_clear",
  "five_levels",
  "ten_levels",
  "three_star",
  "boss_slayer",
  "perfect",
  "xp_100",
  "xp_500",
  "xp_1000",
  "vocab_10",
  "streak_3",
  "streak_7",
  "levels_30",
  "levels_60",
  "levels_100",
  "words_50",
  "words_150",
  "words_300",
  "streak_30",
  "streak_100",
  "xp_5000",
] as const;

async function checkAchievements(ctx: Ctx): Promise<string[]> {
  const db = ctx.db<typeof schema>();
  const player = await ensurePlayer(ctx);
  const levels = await db.select().from(schema.levelResults);
  // Only stages actually played to the end count (not old placement skips).
  const cleared = levels.filter(
    (l) =>
      l.stars >= 1 && l.completions >= 1 && l.levelId !== "practice-review",
  );
  const vocabRows = await db.select({ id: schema.vocab.id }).from(schema.vocab);
  const learnedRows = await db
    .select({ id: schema.learnedWords.id })
    .from(schema.learnedWords);
  const streak = await computeStreak(ctx);
  const earned: Record<string, boolean> = {
    first_clear: cleared.length >= 1,
    five_levels: cleared.length >= 5,
    ten_levels: cleared.length >= 10,
    three_star: levels.some((l) => l.stars >= 3),
    boss_slayer: levels.some(
      (l) => l.isBoss === 1 && l.stars >= 1 && l.completions >= 1,
    ),
    perfect: levels.some(
      (l) => l.bestTotal >= 5 && l.bestScore >= l.bestTotal,
    ),
    xp_100: player.xp >= 100,
    xp_500: player.xp >= 500,
    xp_1000: player.xp >= 1000,
    vocab_10: vocabRows.length >= 10,
    streak_3: streak >= 3,
    streak_7: streak >= 7,
    levels_30: cleared.length >= 30,
    levels_60: cleared.length >= 60,
    levels_100: cleared.length >= 100,
    words_50: learnedRows.length >= 50,
    words_150: learnedRows.length >= 150,
    words_300: learnedRows.length >= 300,
    streak_30: streak >= 30,
    streak_100: streak >= 100,
    xp_5000: player.xp >= 5000,
  };
  const existing = await db.select().from(schema.achievements);
  const have = new Set(existing.map((a) => a.id));
  const newly: string[] = [];
  for (const id of ACHIEVEMENT_IDS) {
    if (earned[id] && !have.has(id)) {
      await db.insert(schema.achievements).values({ id });
      newly.push(id);
    }
  }
  return newly;
}

interface QuestDef {
  id: string;
  progress: number;
  target: number;
  rewardXp: number;
}

async function questStates(ctx: Ctx): Promise<QuestDef[]> {
  const db = ctx.db<typeof schema>();
  const today = taipeiToday();
  const events = await db
    .select()
    .from(schema.xpEvents)
    .where(eq(schema.xpEvents.date, today));
  const countKind = (kind: string) =>
    events.filter((e) => e.kind === kind).length;
  const stagesCleared =
    countKind("level") + countKind("level_improved") + countKind("level_replay");
  // Only offer quests the player can actually do today: a quest whose stage
  // type is still locked (the first travel stage is number 18) can't be done.
  const results = await db.select().from(schema.levelResults);
  const reached = (stageId: string, previousId: string) =>
    results.some(
      (r) =>
        r.completions >= 1 &&
        (r.levelId === stageId || (r.levelId === previousId && r.stars >= 3)),
    );
  const available: Record<string, boolean> = {
    listening: reached("listen-basic", "want"),
    chat: reached("chat-coffee", "listen-basic"),
    travel: reached("travel-emergency", "health"),
  };
  const quests: QuestDef[] = [
    {
      id: "level",
      progress: Math.min(1, stagesCleared),
      target: 1,
      rewardXp: 20,
    },
    {
      id: "level3",
      progress: Math.min(3, stagesCleared),
      target: 3,
      rewardXp: 25,
    },
    {
      id: "chat",
      progress: Math.min(1, countKind("chat")),
      target: 1,
      rewardXp: 18,
    },
    {
      id: "listening",
      progress: Math.min(3, countKind("listening")),
      target: 3,
      rewardXp: 18,
    },
    {
      id: "travel",
      progress: Math.min(3, countKind("travel")),
      target: 3,
      rewardXp: 18,
    },
    {
      id: "reading",
      progress: Math.min(1, countKind("reading")),
      target: 1,
      rewardXp: 10,
    },
    {
      id: "xp",
      progress: Math.min(
        60,
        events.reduce((sum, e) => sum + e.xp, 0),
      ),
      target: 60,
      rewardXp: 25,
    },
  ];
  return quests.filter((q) => available[q.id] !== false);
}

/**
 * Credits every completed-but-uncredited daily quest right away
 * (the quest's bonus XP, once per quest per day).
 * Loops because a quest's bonus XP can itself complete the XP quest.
 * Also catches quests completed before auto-granting existed.
 */
async function autoGrantQuests(
  ctx: Ctx,
): Promise<{ xp: number; questIds: string[] }> {
  const db = ctx.db<typeof schema>();
  const today = taipeiToday();
  let xp = 0;
  const questIds: string[] = [];
  for (let round = 0; round < 10; round++) {
    const quests = await questStates(ctx);
    const events = await db
      .select({ eventKey: schema.xpEvents.eventKey })
      .from(schema.xpEvents)
      .where(eq(schema.xpEvents.date, today));
    const credited = new Set(events.map((e) => e.eventKey));
    const ready = quests.filter(
      (q) => q.progress >= q.target && !credited.has(`quest:${today}:${q.id}`),
    );
    if (ready.length === 0) break;
    for (const quest of ready) {
      const granted = await awardOnce(
        ctx,
        `quest:${today}:${quest.id}`,
        "quest",
        quest.rewardXp,
      );
      if (granted.xp > 0) {
        xp += granted.xp;
        questIds.push(quest.id);
      }
    }
  }
  return { xp, questIds };
}

const gameOutSchema = z.object({
  xp: z.number(),
  level: z.number(),
  xpIntoLevel: z.number(),
  xpForNextLevel: z.number(),
  placementTier: z.number().nullable(),
  starGateStageId: z.string().nullable(),
  streak: z.number(),
  levels: z.array(
    z.object({
      levelId: z.string(),
      stars: z.number(),
      bestScore: z.number(),
      bestTotal: z.number(),
      completions: z.number(),
    }),
  ),
  achievements: z.array(z.object({ id: z.string(), unlockedAt: z.number() })),
  quests: z.array(
    z.object({
      id: z.string(),
      progress: z.number(),
      target: z.number(),
      rewardXp: z.number(),
      claimed: z.boolean(),
    }),
  ),
});

async function gameOut(ctx: Ctx): Promise<z.infer<typeof gameOutSchema>> {
  const db = ctx.db<typeof schema>();
  // Opening the page settles any finished quest automatically — no claiming.
  await autoGrantQuests(ctx);
  const player = await ensurePlayer(ctx);
  await checkAchievements(ctx);
  const levels = await db.select().from(schema.levelResults);
  const unlocked = await db.select().from(schema.achievements);
  const quests = await questStates(ctx);
  const today = taipeiToday();
  const claims = await db
    .select()
    .from(schema.xpEvents)
    .where(eq(schema.xpEvents.date, today));
  const claimedKeys = new Set(claims.map((c) => c.eventKey));
  return {
    xp: player.xp,
    level: Math.floor(player.xp / XP_PER_LEVEL) + 1,
    xpIntoLevel: player.xp % XP_PER_LEVEL,
    xpForNextLevel: XP_PER_LEVEL,
    placementTier: player.placementTier,
    starGateStageId: player.starGateStageId ?? null,
    streak: await computeStreak(ctx),
    levels: levels.map((l) => ({
      levelId: l.levelId,
      stars: l.stars,
      bestScore: l.bestScore,
      bestTotal: l.bestTotal,
      completions: l.completions,
    })),
    achievements: unlocked.map((a) => ({
      id: a.id,
      unlockedAt: a.unlockedAt.getTime(),
    })),
    quests: quests.map((q) => ({
      ...q,
      claimed: claimedKeys.has(`quest:${today}:${q.id}`),
    })),
  };
}

// ---------- actions ----------

export const Actions = {
  getHome: defineAction({
    description:
      "Returns today's lesson (if generated), the practice streak, vocabulary counts, and recent past lessons.",
    request: z.object({}),
    response: z.object({
      today: z.string(),
      lesson: lessonOutSchema.nullable(),
      streak: z.number(),
      vocabTotal: z.number(),
      vocabDue: z.number(),
      practicedToday: z.boolean(),
      recentLessons: z.array(
        z.object({
          date: z.string(),
          themeEn: z.string(),
          themeZh: z.string(),
          completed: z.boolean(),
          quizScore: z.number().nullable(),
          quizTotal: z.number().nullable(),
        }),
      ),
    }),
    async handler(ctx) {
      const db = ctx.db<typeof schema>();
      const today = taipeiToday();
      const [todayRow] = await db
        .select()
        .from(schema.lessons)
        .where(eq(schema.lessons.date, today))
        .limit(1);
      const recent = await db
        .select()
        .from(schema.lessons)
        .orderBy(desc(schema.lessons.date))
        .limit(14);
      const allVocab = await db.select().from(schema.vocab);
      const logs = await db
        .select()
        .from(schema.practiceLog)
        .where(eq(schema.practiceLog.date, today))
        .limit(1);
      return {
        today,
        lesson: todayRow ? lessonOut(todayRow) : null,
        streak: await computeStreak(ctx),
        vocabTotal: allVocab.length,
        vocabDue: allVocab.filter(
          (v) => v.nextReviewDate == null || v.nextReviewDate <= today,
        ).length,
        practicedToday: logs.length > 0,
        recentLessons: recent
          .filter((r) => r.date !== today)
          .map((r) => ({
            date: r.date,
            themeEn: r.themeEn,
            themeZh: r.themeZh,
            completed: r.completedAt != null,
            quizScore: r.quizScore,
            quizTotal: r.quizTotal,
          })),
      };
    },
  }),

  generateDailyLesson: defineAction({
    description:
      "Generates today's English lesson (vocabulary, shadowing sentences, quiz, conversation prompt) if it does not exist yet; safe to call repeatedly and on a daily schedule.",
    request: z.object({}),
    response: z.object({
      lesson: lessonOutSchema,
      created: z.boolean(),
    }),
    async handler(ctx) {
      const db = ctx.db<typeof schema>();
      const today = taipeiToday();
      const [existing] = await db
        .select()
        .from(schema.lessons)
        .where(eq(schema.lessons.date, today))
        .limit(1);
      if (existing) {
        return { lesson: lessonOut(existing), created: false };
      }
      const dayIndex =
        Math.floor(new Date(`${today}T00:00:00Z`).getTime() / 86400000) %
        THEMES.length;
      const theme = THEMES[dayIndex] ?? THEMES[0] ?? "Daily Life";
      const recent = await db
        .select({ themeEn: schema.lessons.themeEn })
        .from(schema.lessons)
        .orderBy(desc(schema.lessons.date))
        .limit(7);
      const avoid = recent.map((r) => r.themeEn).join(", ");
      // Spaced review: words due today (including past mistakes) come back
      // inside today's lesson so they are not forgotten.
      const dueWords = await db
        .select({ word: schema.vocab.word, meaningZh: schema.vocab.meaningZh })
        .from(schema.vocab)
        .where(
          or(
            isNull(schema.vocab.nextReviewDate),
            lte(schema.vocab.nextReviewDate, today),
          ),
        )
        .orderBy(asc(schema.vocab.mastery), asc(schema.vocab.id))
        .limit(3);
      const reviewList = dueWords
        .map((v) => `"${v.word}" (${v.meaningZh})`)
        .join(", ");
      const payload = await ctx.inference.complete(
        `Create today's English lesson for a Taiwanese learner at CEFR A1 moving toward A2: short practical sentences, everyday and travel English, verb tenses introduced gently inside whole sentences, never grammar lectures. Suggested theme: ${theme}. Avoid repeating these recent themes: ${avoid || "none"}. ` +
          (reviewList
            ? `Spaced review: these previously learned words are due today: ${reviewList}. Reuse at least two of them naturally in the sentences, and make at least one quiz question test one of them. `
            : "") +
          `Requirements: themeEn is a short English title, themeZh its Traditional Chinese translation. introZh: 1-2 sentences in Traditional Chinese introducing today's focus. ` +
          `vocab: exactly 5 useful words or short phrases for this theme, each with IPA phonetic, part of speech, Traditional Chinese meaning, a natural example sentence and its Traditional Chinese translation. ` +
          `sentences: exactly 4 short sentences that read in order as one mini article teaching the learner one interesting, specific thing about this theme. Only use widely known, well-established facts; never invent numbers, names, quotes or recent news. Each has a Traditional Chinese translation. ` +
          `quiz: exactly 4 multiple-choice questions testing today's vocab and sentences; each has 4 options, the correct answerIndex, and a brief Traditional Chinese explanation. ` +
          `conversationPromptEn: an opening line a conversation partner would say to start a role-play on this theme; conversationPromptZh: Traditional Chinese hint telling the learner what to try to say. ` +
          `tipZh: one practical Traditional Chinese tip about pronunciation, usage, or a common mistake Taiwanese learners make on this theme.`,
        { schema: lessonPayloadSchema, timeout_secs: 120 },
      );
      const [inserted] = await db
        .insert(schema.lessons)
        .values({
          date: today,
          themeEn: payload.themeEn,
          themeZh: payload.themeZh,
          payloadJson: JSON.stringify(payload),
        })
        .returning();
      if (!inserted) throw new Error("產生今日課程失敗，請再試一次");
      ctx.invalidateQueries();
      return { lesson: lessonOut(inserted), created: true };
    },
  }),

  getLesson: defineAction({
    description: "Returns a past daily lesson by date (YYYY-MM-DD).",
    request: z.object({ date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/) }),
    response: z.object({ lesson: lessonOutSchema.nullable() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const [row] = await db
        .select()
        .from(schema.lessons)
        .where(eq(schema.lessons.date, args.date))
        .limit(1);
      return { lesson: row ? lessonOut(row) : null };
    },
  }),

  completeLesson: defineAction({
    description:
      "Marks a daily lesson completed with the quiz score and records today's practice for the streak.",
    request: z.object({
      date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
      quizScore: z.number().int().min(0).max(20),
      quizTotal: z.number().int().min(0).max(20),
    }),
    response: z.object({
      ok: z.boolean(),
      streak: z.number(),
      xpAwarded: z.number(),
    }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      await db
        .update(schema.lessons)
        .set({
          completedAt: new Date(),
          quizScore: args.quizScore,
          quizTotal: args.quizTotal,
        })
        .where(eq(schema.lessons.date, args.date));
      await logPractice(ctx, "lesson");
      const perfect = args.quizTotal > 0 && args.quizScore >= args.quizTotal;
      const granted = await award(
        ctx,
        `lesson:${args.date}`,
        "lesson",
        30 + args.quizScore * 5 + (perfect ? 10 : 0),
      );
      ctx.invalidateQueries();
      return {
        ok: true,
        streak: await computeStreak(ctx),
        xpAwarded: granted.xp,
      };
    },
  }),

  logPractice: defineAction({
    description:
      "Records a practice session (shadowing, conversation, travel phrases, vocabulary review) for today's streak.",
    request: z.object({
      kind: z.enum(["shadowing", "conversation", "travel", "vocab"]),
    }),
    response: z.object({ ok: z.boolean(), streak: z.number() }),
    async handler(ctx, args) {
      await logPractice(ctx, args.kind);
      ctx.invalidateQueries();
      return { ok: true, streak: await computeStreak(ctx) };
    },
  }),

  listVocab: defineAction({
    description:
      "Lists the user's saved vocabulary with mastery and whether each word is due for review today.",
    request: z.object({}),
    response: z.object({ items: z.array(vocabOutSchema) }),
    async handler(ctx) {
      const db = ctx.db<typeof schema>();
      const today = taipeiToday();
      const rows = await db
        .select()
        .from(schema.vocab)
        .orderBy(asc(schema.vocab.mastery), desc(schema.vocab.id));
      return { items: rows.map((r) => vocabOut(r, today)) };
    },
  }),

  addVocab: defineAction({
    description:
      "Adds a word or phrase to the vocabulary book; when meaning/example are not supplied they are filled in automatically with Traditional Chinese explanations.",
    request: z.object({
      word: z.string().trim().min(1).max(80),
      phonetic: z.string().max(80).default(""),
      partOfSpeech: z.string().max(40).default(""),
      meaningZh: z.string().max(200).default(""),
      exampleEn: z.string().max(300).default(""),
      exampleZh: z.string().max(300).default(""),
      source: z.enum(["daily", "manual", "travel", "chat"]).default("manual"),
    }),
    response: z.object({
      item: vocabOutSchema,
      alreadySaved: z.boolean(),
    }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const today = taipeiToday();
      const existing = await db.select().from(schema.vocab);
      const dup = existing.find(
        (v) => v.word.toLowerCase() === args.word.toLowerCase(),
      );
      if (dup) return { item: vocabOut(dup, today), alreadySaved: true };

      let fields = {
        phonetic: args.phonetic,
        partOfSpeech: args.partOfSpeech,
        meaningZh: args.meaningZh,
        exampleEn: args.exampleEn,
        exampleZh: args.exampleZh,
      };
      if (!fields.meaningZh || !fields.exampleEn) {
        const filled = await ctx.inference.complete(
          `For the English word or phrase "${args.word}", give: IPA phonetic (empty string if it is a full sentence), part of speech, Traditional Chinese meaning, one natural example sentence using it, and that example's Traditional Chinese translation.`,
          { schema: vocabItemSchema, timeout_secs: 60 },
        );
        fields = {
          phonetic: fields.phonetic || filled.phonetic,
          partOfSpeech: fields.partOfSpeech || filled.partOfSpeech,
          meaningZh: fields.meaningZh || filled.meaningZh,
          exampleEn: fields.exampleEn || filled.exampleEn,
          exampleZh: fields.exampleZh || filled.exampleZh,
        };
      }
      const [inserted] = await db
        .insert(schema.vocab)
        .values({
          word: args.word,
          ...fields,
          source: args.source,
          nextReviewDate: today,
        })
        .returning();
      if (!inserted) throw new Error("加入單字本失敗，請再試一次");
      ctx.invalidateQueries();
      return { item: vocabOut(inserted, today), alreadySaved: false };
    },
  }),

  reviewVocab: defineAction({
    description:
      "Records a flashcard review result and schedules the next review with simple spaced repetition.",
    request: z.object({
      id: z.number().int().positive(),
      known: z.boolean(),
    }),
    response: z.object({
      item: vocabOutSchema,
      xpAwarded: z.number(),
    }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const today = taipeiToday();
      const [row] = await db
        .select()
        .from(schema.vocab)
        .where(eq(schema.vocab.id, args.id))
        .limit(1);
      if (!row) throw new Error("找不到這個單字");
      const mastery = args.known
        ? Math.min(3, row.mastery + 1)
        : Math.max(0, row.mastery - 1);
      const gapDays = args.known ? [1, 3, 7, 14][mastery] ?? 14 : 0;
      const [updated] = await db
        .update(schema.vocab)
        .set({
          mastery,
          reviewCount: row.reviewCount + 1,
          nextReviewDate: addDays(today, gapDays),
        })
        .where(eq(schema.vocab.id, args.id))
        .returning();
      if (!updated) throw new Error("更新複習狀態失敗");
      const granted = await award(
        ctx,
        `vocab-review:${args.id}:${updated.reviewCount}`,
        "vocab_review",
        args.known ? 4 : 1,
      );
      ctx.invalidateQueries();
      return {
        item: vocabOut(updated, today),
        xpAwarded: granted.xp,
      };
    },
  }),

  deleteVocab: defineAction({
    description: "Removes a word from the vocabulary book.",
    request: z.object({ id: z.number().int().positive() }),
    response: z.object({ ok: z.boolean() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      await db.delete(schema.vocab).where(eq(schema.vocab.id, args.id));
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  chatTurn: defineAction({
    description:
      "One turn of English conversation role-play: replies in character, gently corrects the learner's English in Traditional Chinese, and suggests a useful next sentence.",
    request: z.object({
      scenarioEn: z.string().min(1).max(120),
      scenarioZh: z.string().min(1).max(200),
      history: z
        .array(
          z.object({
            role: z.enum(["partner", "learner"]),
            text: z.string().max(600),
          }),
        )
        .max(30),
      message: z.string().trim().min(1).max(600),
      // One key per send: resending after a timeout/reload reuses the key
      // so the turn's XP is never awarded twice.
      turnKey: z.string().min(1).max(80).optional(),
    }),
    response: z.object({
      replyEn: z.string(),
      replyZh: z.string(),
      correctionEn: z.string(),
      correctionZh: z.string(),
      suggestionEn: z.string(),
      suggestionZh: z.string(),
      // One suitable sentence completes the chat stage automatically:
      // the server judges it, the player never presses a finish button.
      goalMet: z.boolean(),
      quality: z.enum(["perfect", "good", "ok", "retry"]),
      xpAwarded: z.number(),
    }),
    async handler(ctx, args) {
      const transcript = args.history
        .map((h) => `${h.role === "partner" ? "Partner" : "Learner"}: ${h.text}`)
        .join("\n");
      const out = await ctx.inference.complete(
        `You are a friendly English conversation partner role-playing this scenario: ${args.scenarioEn} (${args.scenarioZh}). ` +
          `The learner is a Taiwanese adult at CEFR A1 moving toward A2. Use very common words and short sentences. Stay in character, keep replies natural and short (1-3 sentences), and end with a question or prompt that keeps the conversation going. ` +
          `Conversation so far:\n${transcript || "(just starting)"}\nLearner just said: "${args.message}"\n` +
          `Produce: replyEn (your in-character reply), replyZh (its Traditional Chinese translation), ` +
          `correctionEn (a corrected, more natural version of the learner's sentence; if it was already natural, repeat it unchanged), ` +
          `correctionZh (brief Traditional Chinese note on what was fixed, or praise if it was already good), ` +
          `suggestionEn (one useful sentence the learner could say next), suggestionZh (its Traditional Chinese meaning), ` +
          `goalMet (true when the learner's sentence is understandable English that fits this scenario and moves toward the goal, even with small grammar mistakes; false when it is Chinese, gibberish, off-topic, or too fragmentary to count), ` +
          `quality ("perfect" when natural and correct, "good" when understandable with only minor mistakes, "ok" when understandable but with noticeable mistakes, "retry" when goalMet is false). Be encouraging: a genuine attempt that a real person would understand counts as goalMet.`,
        {
          schema: z.object({
            replyEn: z.string(),
            replyZh: z.string(),
            correctionEn: z.string(),
            correctionZh: z.string(),
            suggestionEn: z.string(),
            suggestionZh: z.string(),
            goalMet: z.boolean(),
            quality: z.enum(["perfect", "good", "ok", "retry"]),
          }),
          timeout_secs: 90,
        },
      );
      // Gibberish or off-topic text earns nothing and doesn't count as a
      // completed conversation for the daily quest.
      const granted = out.goalMet
        ? await award(
            ctx,
            args.turnKey ? `chat:${args.turnKey}` : `chat:${Date.now()}`,
            "chat",
            5,
          )
        : { xp: 0 };
      ctx.invalidateQueries();
      return { ...out, xpAwarded: granted.xp };
    },
  }),

  dueVocab: defineAction({
    description: "Lists vocabulary due for review today, for flashcard practice.",
    request: z.object({}),
    response: z.object({ items: z.array(vocabOutSchema) }),
    async handler(ctx) {
      const db = ctx.db<typeof schema>();
      const today = taipeiToday();
      const rows = await db
        .select()
        .from(schema.vocab)
        .where(
          or(
            isNull(schema.vocab.nextReviewDate),
            lte(schema.vocab.nextReviewDate, today),
          ),
        )
        .orderBy(asc(schema.vocab.mastery), asc(schema.vocab.id));
      return { items: rows.map((r) => vocabOut(r, today)) };
    },
  }),

  getGame: defineAction({
    description:
      "Returns the player's game state: XP, level, streak, level stars, unlocked achievements, and today's quests.",
    request: z.object({}),
    response: gameOutSchema,
    async handler(ctx) {
      return gameOut(ctx);
    },
  }),

  awardXp: defineAction({
    description:
      "Awards XP for a small in-game action (listening answered correctly, travel phrase listened to); each eventKey counts once and daily caps apply.",
    request: z.object({
      kind: z.enum(["listening", "travel", "wordgame", "reading"]),
      eventKey: z.string().min(1).max(160),
    }),
    response: z.object({ xpAwarded: z.number() }),
    async handler(ctx, args) {
      const xp = { listening: 10, wordgame: 15, reading: 5, travel: 3 }[args.kind];
      // Finishing any practice keeps the streak, not only route stages.
      if (args.kind === "reading" || args.kind === "wordgame") {
        await logPractice(ctx, args.kind);
      }
      const granted = await award(
        ctx,
        `${args.kind}:${taipeiToday()}:${args.eventKey}`,
        args.kind,
        xp,
      );
      if (granted.xp > 0) ctx.invalidateQueries();
      return { xpAwarded: granted.xp };
    },
  }),

  setStarGate: defineAction({
    description:
      "Records once which stage the three-star unlock rule starts from (the stage the player is currently on); earlier stages keep their unlocks and are never relocked. Later calls never move the gate.",
    request: z.object({ stageId: z.string().min(1).max(60) }),
    response: z.object({ starGateStageId: z.string() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const player = await ensurePlayer(ctx);
      if (player.starGateStageId) {
        return { starGateStageId: player.starGateStageId };
      }
      await db
        .update(schema.playerState)
        .set({ starGateStageId: args.stageId })
        .where(eq(schema.playerState.id, 1));
      ctx.invalidateQueries();
      return { starGateStageId: args.stageId };
    },
  }),

  completeLevel: defineAction({
    description:
      "Records finishing a game level (map stage, matching, or speed round), computes stars (three stars = at most one first-try miss), keeps the best star count, and awards XP — full reward on first clear, smaller on replays.",
    request: z.object({
      levelId: z.string().min(1).max(60),
      score: z.number().int().min(0).max(200),
      total: z.number().int().min(1).max(200),
      maxCombo: z.number().int().min(0).max(200).default(0),
      isBoss: z.boolean().default(false),
      // One key per run of a stage: if the response is lost (reload during
      // settlement) the client resubmits with the same key and must not be
      // recorded or rewarded twice.
      attemptKey: z.string().min(1).max(80).optional(),
    }),
    response: z.object({
      stars: z.number(),
      bestStars: z.number(),
      xpAwarded: z.number(),
      firstClear: z.boolean(),
      newAchievements: z.array(z.string()),
    }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      // Resubmission of the same run (reload/lost response during
      // settlement): already recorded and rewarded, return the stored
      // stars without counting another completion or paying again.
      if (args.attemptKey) {
        const [already] = await db
          .select({ id: schema.xpEvents.id })
          .from(schema.xpEvents)
          .where(
            eq(schema.xpEvents.eventKey, `level-attempt:${args.attemptKey}`),
          )
          .limit(1);
        if (already) {
          const [row] = await db
            .select()
            .from(schema.levelResults)
            .where(eq(schema.levelResults.levelId, args.levelId))
            .limit(1);
          return {
            stars: row?.stars ?? 1,
            bestStars: row?.stars ?? 1,
            xpAwarded: 0,
            firstClear: false,
            newAchievements: [],
          };
        }
      }
      const score = Math.min(args.score, args.total);
      const ratio = score / args.total;
      // Finishing always clears the stage (at least 1 star): no getting
      // stuck. Three stars unlocks the next stage, so it must be reachable
      // without perfection: at most one first-try miss (and at least 70%
      // correct, so tiny stages can't three-star on a near-blank run).
      // Two stars at 60%+, otherwise one star.
      const misses = args.total - score;
      const stars =
        misses <= 1 && ratio >= 0.7 ? 3 : ratio >= 0.6 ? 2 : 1;
      const [existing] = await db
        .select()
        .from(schema.levelResults)
        .where(eq(schema.levelResults.levelId, args.levelId))
        .limit(1);
      // A leftover placement-skip row (stars but zero completions) is not a
      // real clear: the first actual play still earns the full reward.
      const reallyCleared =
        existing != null && existing.completions >= 1 && existing.stars >= 1;
      const firstClear = !reallyCleared;
      const improved =
        !existing || stars > (reallyCleared ? existing.stars : 0);
      const bestScore =
        existing && existing.bestScore / Math.max(1, existing.bestTotal) >= ratio
          ? existing.bestScore
          : score;
      const bestTotal =
        existing && existing.bestScore / Math.max(1, existing.bestTotal) >= ratio
          ? existing.bestTotal
          : args.total;
      const completions = (existing?.completions ?? 0) + 1;
      if (existing) {
        await db
          .update(schema.levelResults)
          .set({
            stars: Math.max(reallyCleared ? existing.stars : 0, stars),
            bestScore,
            bestTotal,
            completions,
            isBoss: args.isBoss ? 1 : existing.isBoss,
            updatedAt: new Date(),
          })
          .where(eq(schema.levelResults.levelId, args.levelId));
      } else {
        await db.insert(schema.levelResults).values({
          levelId: args.levelId,
          stars,
          bestScore,
          bestTotal,
          completions,
          isBoss: args.isBoss ? 1 : 0,
        });
      }
      await logPractice(ctx, "level");
      let xp = 0;
      if (stars >= 1 && firstClear) {
        xp =
          score * 10 +
          stars * 10 +
          args.maxCombo * 2 +
          (args.isBoss ? 40 : 0) +
          (stars === 3 ? 15 : 5) +
          (args.isBoss ? 20 : 0);
      } else if (stars >= 1 && improved) {
        xp = 30 + (stars === 3 ? 10 : 0);
      } else if (stars >= 1) {
        xp = 10;
      }
      const beforeAchievements = new Set(
        (await db.select().from(schema.achievements)).map((a) => a.id),
      );
      const granted = await award(
        ctx,
        args.attemptKey
          ? `level-attempt:${args.attemptKey}`
          : `level:${args.levelId}:${completions}:${Date.now()}`,
        // Raising the best stars is rewarded in full; only repeat plays share
        // the daily replay cap.
        firstClear ? "level" : improved ? "level_improved" : "level_replay",
        xp,
      );
      await checkAchievements(ctx);
      const newAchievements = (await db.select().from(schema.achievements))
        .map((a) => a.id)
        .filter((id) => !beforeAchievements.has(id));
      ctx.invalidateQueries();
      return {
        stars,
        // Best ever on this stage: replays only ever raise it, and the
        // three-star gate reads this, never a single weaker run.
        bestStars: Math.max(reallyCleared ? existing.stars : 0, stars),
        xpAwarded: granted.xp,
        firstClear: firstClear && stars >= 1,
        newAchievements,
      };
    },
  }),

  completePlacement: defineAction({
    description:
      "Saves the placement-test tier, which only adjusts question difficulty. Stages are never skipped or unlocked in bulk: the route unlocks strictly one stage at a time as each stage is completed.",
    request: z.object({
      tier: z.number().int().min(0).max(4),
      skipStageIds: z.array(z.string().min(1).max(60)).max(20),
    }),
    response: z.object({
      ok: z.boolean(),
      tier: z.number(),
      skipped: z.number(),
      xpAwarded: z.number(),
    }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const player = await ensurePlayer(ctx);
      const firstTime = player.placementTier == null;
      await db
        .update(schema.playerState)
        .set({ placementTier: args.tier })
        .where(eq(schema.playerState.id, 1));
      // args.skipStageIds is accepted only for older clients and ignored:
      // placement never marks stages cleared or unlocks them in bulk.
      const skipped = 0;
      const granted = firstTime
        ? await award(ctx, "placement:first", "placement", 30)
        : { xp: 0 };
      ctx.invalidateQueries();
      return {
        ok: true,
        tier: args.tier,
        skipped,
        xpAwarded: granted.xp,
      };
    },
  }),

  recordMistake: defineAction({
    description:
      "Records a question the player got wrong into the mistake book (deduplicated per question; repeat misses bump the count and un-master it).",
    request: z.object({
      dedupeKey: z.string().min(1).max(200),
      stageId: z.string().max(60).default(""),
      kind: z.string().max(40).default(""),
      prompt: z.string().min(1).max(400),
      correctAnswer: z.string().min(1).max(300),
      wrongAnswer: z.string().max(300).default(""),
      detailZh: z.string().max(400).default(""),
      options: z.array(z.string().max(300)).max(6).default([]),
    }),
    response: z.object({ ok: z.boolean(), wrongCount: z.number() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const [existing] = await db
        .select()
        .from(schema.mistakes)
        .where(eq(schema.mistakes.dedupeKey, args.dedupeKey))
        .limit(1);
      if (existing) {
        const wrongCount = existing.wrongCount + 1;
        await db
          .update(schema.mistakes)
          .set({
            wrongCount,
            mastered: 0,
            wrongAnswer: args.wrongAnswer || existing.wrongAnswer,
            updatedAt: new Date(),
          })
          .where(eq(schema.mistakes.id, existing.id));
        ctx.invalidateQueries();
        return { ok: true, wrongCount };
      }
      await db.insert(schema.mistakes).values({
        dedupeKey: args.dedupeKey,
        stageId: args.stageId,
        kind: args.kind,
        prompt: args.prompt,
        correctAnswer: args.correctAnswer,
        wrongAnswer: args.wrongAnswer,
        detailZh: args.detailZh,
        optionsJson: JSON.stringify(args.options),
      });
      ctx.invalidateQueries();
      return { ok: true, wrongCount: 1 };
    },
  }),

  listMistakes: defineAction({
    description:
      "Lists the mistake book: unmastered wrong questions first, then mastered ones, newest first.",
    request: z.object({}),
    response: z.object({
      items: z.array(
        z.object({
          id: z.number(),
          dedupeKey: z.string(),
          stageId: z.string(),
          kind: z.string(),
          prompt: z.string(),
          correctAnswer: z.string(),
          wrongAnswer: z.string(),
          detailZh: z.string(),
          options: z.array(z.string()),
          mastered: z.boolean(),
          wrongCount: z.number(),
          updatedAt: z.string(),
        }),
      ),
      pendingCount: z.number(),
      masteredCount: z.number(),
    }),
    async handler(ctx) {
      const db = ctx.db<typeof schema>();
      const rows = await db
        .select()
        .from(schema.mistakes)
        .orderBy(asc(schema.mistakes.mastered), desc(schema.mistakes.updatedAt));
      const items = rows.map((r) => {
        let options: string[] = [];
        try {
          const parsed: unknown = JSON.parse(r.optionsJson);
          if (Array.isArray(parsed)) {
            options = parsed.filter(
              (o): o is string => typeof o === "string",
            );
          }
        } catch {
          options = [];
        }
        return {
          id: r.id,
          dedupeKey: r.dedupeKey,
          stageId: r.stageId,
          kind: r.kind,
          prompt: r.prompt,
          correctAnswer: r.correctAnswer,
          wrongAnswer: r.wrongAnswer,
          detailZh: r.detailZh,
          options,
          mastered: r.mastered === 1,
          wrongCount: r.wrongCount,
          updatedAt: r.updatedAt.toISOString(),
        };
      });
      return {
        items,
        pendingCount: items.filter((i) => !i.mastered).length,
        masteredCount: items.filter((i) => i.mastered).length,
      };
    },
  }),

  resolveMistake: defineAction({
    description:
      "Marks a mistake-book question as mastered (or back to pending).",
    request: z.object({ id: z.number().int().positive(), mastered: z.boolean() }),
    response: z.object({ ok: z.boolean() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      await db
        .update(schema.mistakes)
        .set({ mastered: args.mastered ? 1 : 0, updatedAt: new Date() })
        .where(eq(schema.mistakes.id, args.id));
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  deleteMistake: defineAction({
    description: "Removes a question from the mistake book.",
    request: z.object({ id: z.number().int().positive() }),
    response: z.object({ ok: z.boolean() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      await db.delete(schema.mistakes).where(eq(schema.mistakes.id, args.id));
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  recordLearnedWords: defineAction({
    description:
      "Records words the player has been taught into the word book (insert-or-ignore per word, so backfilling cleared stages is safe).",
    request: z.object({
      words: z
        .array(
          z.object({
            word: z.string().trim().min(1).max(60),
            meaningZh: z.string().max(200).default(""),
            exampleEn: z.string().max(300).default(""),
          }),
        )
        .max(120),
    }),
    response: z.object({ ok: z.boolean(), added: z.number(), total: z.number() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const existing = await db
        .select({
          wordKey: schema.learnedWords.wordKey,
          meaningZh: schema.learnedWords.meaningZh,
        })
        .from(schema.learnedWords);
      const have = new Set(existing.map((r) => r.wordKey));
      // Rows saved with the English word as its own "meaning" (a bug in the
      // generated units) get the real meaning when it is sent again.
      const broken = new Set(
        existing
          .filter((r) => !r.meaningZh || r.meaningZh.toLowerCase() === r.wordKey)
          .map((r) => r.wordKey),
      );
      let added = 0;
      let repaired = 0;
      for (const w of args.words) {
        // Single words only: phrases/sentences are not vocabulary count.
        if (/\s/.test(w.word.trim())) continue;
        const wordKey = w.word.trim().toLowerCase();
        if (
          broken.has(wordKey) &&
          w.meaningZh &&
          w.meaningZh.toLowerCase() !== wordKey
        ) {
          broken.delete(wordKey);
          await db
            .update(schema.learnedWords)
            .set({ meaningZh: w.meaningZh, updatedAt: new Date() })
            .where(eq(schema.learnedWords.wordKey, wordKey));
          repaired++;
          continue;
        }
        if (!wordKey || have.has(wordKey)) continue;
        have.add(wordKey);
        await db.insert(schema.learnedWords).values({
          word: w.word.trim(),
          wordKey,
          meaningZh: w.meaningZh,
          exampleEn: w.exampleEn,
        });
        added++;
      }
      if (added > 0 || repaired > 0) ctx.invalidateQueries();
      return { ok: true, added, total: have.size };
    },
  }),

  getWordBook: defineAction({
    description:
      "Returns the word book: every learned word with Chinese meaning and example, plus the cumulative vocabulary total.",
    request: z.object({}),
    response: z.object({
      words: z.array(
        z.object({
          id: z.number(),
          word: z.string(),
          meaningZh: z.string(),
          exampleEn: z.string(),
          mastered: z.boolean(),
          learnedAt: z.string(),
        }),
      ),
      total: z.number(),
      masteredCount: z.number(),
    }),
    async handler(ctx) {
      const db = ctx.db<typeof schema>();
      const rows = await db
        .select()
        .from(schema.learnedWords)
        .orderBy(asc(schema.learnedWords.mastered), desc(schema.learnedWords.learnedAt));
      return {
        words: rows.map((r) => ({
          id: r.id,
          word: r.word,
          meaningZh: r.meaningZh,
          exampleEn: r.exampleEn,
          mastered: r.mastered === 1,
          learnedAt: r.learnedAt.toISOString(),
        })),
        total: rows.length,
        masteredCount: rows.filter((r) => r.mastered === 1).length,
      };
    },
  }),

  setWordMastered: defineAction({
    description: "Marks a learned word as mastered or back to reviewing.",
    request: z.object({ id: z.number().int().positive(), mastered: z.boolean() }),
    response: z.object({ ok: z.boolean() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      await db
        .update(schema.learnedWords)
        .set({ mastered: args.mastered ? 1 : 0, updatedAt: new Date() })
        .where(eq(schema.learnedWords.id, args.id));
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  resetProgress: defineAction({
    description:
      "Fully resets the player at their explicit request: clears stage results/stars, XP, streak, daily-quest progress, achievements, the mistake book, learned words and the vocab book, and marks today's lesson incomplete, so only stage 1 is unlocked and the three-star rule applies from stage 1. The placement tier (difficulty) is kept.",
    request: z.object({
      // First stage of the route, recorded as the three-star gate so the
      // rule applies from stage 1 after the reset.
      firstStageId: z.string().trim().min(1).max(60),
    }),
    response: z.object({ ok: z.boolean() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      await ensurePlayer(ctx);
      const statements: BatchItem<"sqlite">[] = [
        db.delete(schema.levelResults),
        db.delete(schema.achievements),
        db.delete(schema.xpEvents),
        db.delete(schema.practiceLog),
        db.delete(schema.vocab),
        db.delete(schema.mistakes),
        db.delete(schema.learnedWords),
        db.update(schema.lessons).set({
          completedAt: null,
          quizScore: null,
          quizTotal: null,
        }),
        db
          .update(schema.playerState)
          .set({ xp: 0, gems: 0, starGateStageId: args.firstStageId })
          .where(eq(schema.playerState.id, 1)),
      ];
      const [first, ...rest] = statements;
      if (first) await db.batch([first, ...rest]);
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  claimQuest: defineAction({
    description:
      "Daily quest rewards are credited automatically when a quest completes; this remains only as a no-op fallback for older clients and never double-pays.",
    request: z.object({
      questId: z.enum([
        "level",
        "level3",
        "chat",
        "listening",
        "travel",
        "reading",
        "xp",
      ]),
    }),
    response: z.object({
      ok: z.boolean(),
      xpAwarded: z.number(),
    }),
    async handler(ctx, args) {
      const quests = await questStates(ctx);
      const quest = quests.find((q) => q.id === args.questId);
      if (!quest || quest.progress < quest.target) {
        return { ok: false, xpAwarded: 0 };
      }
      const granted = await award(
        ctx,
        `quest:${taipeiToday()}:${args.questId}`,
        "quest",
        quest.rewardXp,
      );
      ctx.invalidateQueries();
      return {
        ok: granted.xp > 0,
        xpAwarded: granted.xp,
      };
    },
  }),
} satisfies ActionsModule;
