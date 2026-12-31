import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ChevronDown,
  Check,
  Flame,
  Mic,
  Star,
  Timer,
  Volume2,
  VolumeX,
  X,
  Zap
} from "lucide-react";
import { api, type ApiResponse } from "./api";
import {
  ALL_WORDS,
  FIRST_GENERATED_UNIT,
  GAME_WORLDS,
  STAGES_PER_UNIT,
  generatedUnit,
  PLACEMENT_QUESTIONS,
  SENTENCE_SETS,
  SHORT_LISTEN,
  type SentenceItem,
  wordMeaning,
  STAGES,
  STAGE_KIND_LABEL,
  tierForCorrect,
  TRAVEL,
  type GameLevel,
  type GameWord,
  type Stage
} from "./data";
import {
  SpeakButtons,
  SpeakingPractice,
  closeMicSession,
  isQuietMode,
  speak,
  useMicStatus,
  useQuietMode,
} from "./speech";
import { StickyFooter } from "./footer";
import {
  clearSnapshot,
  isRecentResult,
  newAttemptKey,
  readSnapshot,
  useWriteSnapshot,
} from "./persist";

/**
 * A restored stage snapshot is usable unless it is an old result screen:
 * reload during settlement returns to the result, but re-entering a stage
 * long after finishing starts a fresh replay.
 */
function usableSnapshot<T extends { phase: string; finishedAt?: number }>(
  snap: T | null,
  resultPhase = "result",
): T | null {
  if (!snap) return null;
  if (snap.phase === resultPhase && !isRecentResult(snap.finishedAt)) {
    return null;
  }
  return snap;
}

export type Game = ApiResponse<typeof api, "getGame">;

export function useGame() {
  return useQuery({ queryKey: ["game"], queryFn: () => api.getGame({}) });
}

/** Just long enough to see the green check before the next question. */
const AUTO_NEXT_MS = 700;
/** After passing a speaking check: time to see which words were heard. */
const AUTO_NEXT_SPOKEN_MS = 1400;

/**
 * 答對就直接下一題：第一次就選對，亮出綠勾後馬上換題，不用再點任何按鈕。
 * Only after a wrong first pick do screens stop on an explanation with a
 * continue button. The advance callback is read through a ref so re-renders
 * (combo, reward toasts) never restart the timer, and leaving the screen
 * cancels it.
 */
export function useAutoAdvance(
  active: boolean,
  advance: () => void,
  delayMs = AUTO_NEXT_MS,
) {
  const advanceRef = useRef(advance);
  advanceRef.current = advance;
  useEffect(() => {
    if (!active) return;
    const timer = setTimeout(() => advanceRef.current(), delayMs);
    return () => clearTimeout(timer);
  }, [active, delayMs]);
}

// ---------------- sound effects ----------------

let audioCtx: AudioContext | null = null;

export function isMuted(): boolean {
  try {
    return localStorage.getItem("game-muted") === "1";
  } catch {
    return false;
  }
}

export function playSound(kind: "correct" | "wrong" | "win" | "click" | "coin") {
  if (isMuted() || isQuietMode()) return;
  try {
    audioCtx ??= new AudioContext();
    const ctx = audioCtx;
    if (ctx.state === "suspended") void ctx.resume();
    const notes: Record<typeof kind, [number, number][]> = {
      correct: [
        [659, 0],
        [880, 0.09],
      ],
      wrong: [[196, 0]],
      win: [
        [523, 0],
        [659, 0.12],
        [784, 0.24],
        [1047, 0.36],
      ],
      click: [[440, 0]],
      coin: [
        [988, 0],
        [1319, 0.08],
      ],
    };
    for (const [freq, delay] of notes[kind]) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = kind === "wrong" ? "sawtooth" : "sine";
      osc.frequency.value = freq;
      const start = ctx.currentTime + delay;
      gain.gain.setValueAtTime(0.12, start);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.22);
      osc.connect(gain).connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 0.25);
    }
  } catch {
    // sound is decorative; ignore failures
  }
}

export function buzz(pattern: number | number[] = 30) {
  try {
    navigator.vibrate?.(pattern);
  } catch {
    // ignore
  }
}

// ---------------- reward toast ----------------

export function showReward(xp: number, label?: string) {
  if (xp <= 0 && !label) return;
  window.dispatchEvent(
    new CustomEvent("game-reward", { detail: { xp, label } }),
  );
}

export function RewardToast() {
  const [toast, setToast] = useState<{
    xp: number;
    label?: string;
    key: number;
  } | null>(null);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const handler = (e: Event) => {
      const detail = (e as CustomEvent).detail as {
        xp: number;
        label?: string;
      };
      setToast({ ...detail, key: Date.now() });
      clearTimeout(timer);
      timer = setTimeout(() => setToast(null), 1650);
    };
    window.addEventListener("game-reward", handler);
    return () => {
      window.removeEventListener("game-reward", handler);
      clearTimeout(timer);
    };
  }, []);

  if (!toast) return null;
  return (
    <div
      key={toast.key}
      role="status"
      className="anim-xp-rise pointer-events-none fixed left-1/2 top-20 z-30 -translate-x-1/2"
    >
      <div className="flex items-center gap-2 rounded-full bg-[var(--ink)] px-4 py-2 font-bold text-[var(--on-ink)] shadow-lg">
        {toast.xp > 0 && (
          <span className="flex items-center gap-1 text-[var(--gold)]">
            <Zap size={16} /> +{toast.xp} XP
          </span>
        )}
        {toast.label && <span>{toast.label}</span>}
      </div>
    </div>
  );
}

// ---------------- HUD ----------------

const LEVEL_TITLES: [number, string, string][] = [
  [1, "新手冒險者", "🌱"],
  [3, "英文學徒", "📗"],
  [5, "單字獵人", "🏹"],
  [8, "對話騎士", "⚔️"],
  [12, "旅遊勇者", "🧭"],
  [16, "英文大師", "🧙"],
  [22, "傳說冒險王", "👑"],
];

export function levelTitle(level: number): { title: string; emoji: string } {
  let current = LEVEL_TITLES[0] ?? [1, "新手冒險者", "🌱"];
  for (const entry of LEVEL_TITLES) {
    if (level >= entry[0]) current = entry;
  }
  return { title: current[1], emoji: current[2] };
}

export function Hud({ game }: { game: Game | undefined }) {
  const [quiet, setQuiet] = useQuietMode();
  const mic = useMicStatus();
  const level = game?.level ?? 1;
  const { title, emoji } = levelTitle(level);
  const pct = game ? (game.xpIntoLevel / game.xpForNextLevel) * 100 : 0;

  return (
    <div className="sticky top-0 z-20 border-b border-[var(--border)] bg-[var(--bg)]/92 backdrop-blur">
      <div className="mx-auto flex max-w-2xl items-center gap-1.5 px-3 py-2.5">
        <div className="relative shrink-0">
          <div className="flex h-11 w-11 items-center justify-center rounded-full bg-[var(--gold)] text-[22px] shadow-[0_3px_0_rgba(0,0,0,0.2)]">
            {emoji}
          </div>
          <span className="absolute -bottom-1.5 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full bg-[var(--ink)] px-1.5 text-[10px] font-bold leading-4 text-[var(--on-ink)]">
            Lv.{level}
          </span>
        </div>
        <div className="min-w-0 flex-1 pt-0.5">
          <div className="flex items-baseline justify-between gap-2">
            <p className="truncate text-sm font-bold">{title}</p>
            <p className="shrink-0 text-[11px] font-semibold text-[var(--dim)]">
              {game ? `${game.xpIntoLevel} XP` : "…"}
            </p>
          </div>
          <div
            className="mt-1 h-3 overflow-hidden rounded-full bg-[var(--surface-alt)]"
            role="progressbar"
            aria-label="經驗值進度"
            aria-valuenow={Math.round(pct)}
            aria-valuemin={0}
            aria-valuemax={100}
          >
            <div
              className="h-full rounded-full bg-[var(--green)] transition-all duration-700"
              style={{ width: `${Math.max(pct, 3)}%` }}
            />
          </div>
        </div>
        <div
          className="flex shrink-0 items-center gap-0.5 rounded-full bg-[var(--surface)] px-2 py-1.5 text-sm font-bold shadow-sm"
          aria-label={`連續練習 ${game?.streak ?? 0} 天`}
        >
          <Flame
            size={16}
            className={(game?.streak ?? 0) > 0 ? "text-[var(--accent)]" : "text-[var(--dim)]"}
          />
          {game?.streak ?? 0}
        </div>
        <button
          type="button"
          aria-label={
            quiet
              ? "安靜模式已開啟，點一下切回一般模式（恢復播放和跟讀）"
              : "開啟安靜模式：不播放聲音、不用開口，聽力改看文字"
          }
          aria-pressed={quiet}
          onClick={() => {
            const next = !quiet;
            setQuiet(next);
            if (!next) {
              // Back to normal mode: sound and shadowing return.
              try {
                localStorage.setItem("game-muted", "0");
              } catch {
                // ignore
              }
              playSound("click");
            } else {
              buzz(25);
            }
          }}
          className={`flex h-9 shrink-0 items-center gap-1 rounded-full px-2.5 text-[13px] font-black shadow-sm ${
            quiet
              ? "bg-[var(--teal)] text-white"
              : "bg-[var(--surface)] text-[var(--dim)]"
          }`}
        >
          {quiet ? <VolumeX size={16} /> : <Volume2 size={16} />}
          安靜{quiet ? "中" : "模式"}
        </button>
      </div>
      {mic.phase === "warm" && (
        <div className="mx-auto max-w-2xl px-3 pb-2">
          <button
            type="button"
            onClick={closeMicSession}
            aria-label="麥克風保持開啟中，點一下關閉麥克風"
            className="flex w-full items-center justify-center gap-1.5 rounded-full bg-[#ffe3e3] px-3 py-1.5 text-xs font-black text-[#c92a2a]"
          >
            <Mic size={14} />
            麥克風保持開啟中，下一題不用再授權 · 點此關閉
          </button>
        </div>
      )}
    </div>
  );
}

// ---------------- shared bits ----------------

export function Stars({ count, size = 18 }: { count: number; size?: number }) {
  return (
    <span className="flex gap-0.5" aria-label={`${count} 顆星`}>
      {[0, 1, 2].map((i) => (
        <Star
          key={i}
          size={size}
          className={
            i < count
              ? "fill-[var(--gold)] text-[var(--gold-dark)]"
              : "fill-[var(--surface-alt)] text-[var(--border)]"
          }
        />
      ))}
    </span>
  );
}

export function Confetti() {
  const pieces = useMemo(
    () =>
      Array.from({ length: 40 }, (_, i) => ({
        id: i,
        left: Math.random() * 100,
        delay: Math.random() * 0.7,
        duration: 2.2 + Math.random() * 1.4,
        size: 7 + Math.random() * 7,
        color: ["#58cc02", "#ffc800", "#1cb0f6", "#ce82ff", "#ff4b4b"][i % 5],
        round: i % 3 === 0,
      })),
    [],
  );
  return (
    <div className="pointer-events-none fixed inset-0 z-30 overflow-hidden" aria-hidden>
      {pieces.map((p) => (
        <span
          key={p.id}
          className="confetti-piece absolute top-0"
          style={{
            left: `${p.left}%`,
            width: p.size,
            height: p.size * (p.round ? 1 : 0.45),
            backgroundColor: p.color,
            borderRadius: p.round ? "50%" : 2,
            animation: `confetti-fall ${p.duration}s ease-in ${p.delay}s both`,
          }}
        />
      ))}
    </div>
  );
}

function shuffle<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const tmp = copy[i] as T;
    copy[i] = copy[j] as T;
    copy[j] = tmp;
  }
  return copy;
}

function sample<T>(arr: T[], n: number): T[] {
  return shuffle(arr).slice(0, n);
}

/**
 * Replay variation: draw n items preferring ones the previous run did not
 * use, so replaying a stage for three stars is never the identical set.
 * Only when the pool is too small do previous items fill the rest.
 */
function sampleAvoiding<T>(
  pool: T[],
  n: number,
  avoidKeys: ReadonlySet<string>,
  keyOf: (item: T) => string,
): T[] {
  const fresh = shuffle(pool.filter((item) => !avoidKeys.has(keyOf(item))));
  const reused = shuffle(pool.filter((item) => avoidKeys.has(keyOf(item))));
  return shuffle([...fresh, ...reused].slice(0, n));
}

/** Shuffle options so the answer is not in the same position as last run. */
function shuffleOptions(options: string[], prevOptions?: string[]): string[] {
  let next = shuffle(options);
  for (
    let tries = 0;
    prevOptions &&
    next.length > 1 &&
    next.every((opt, i) => opt === prevOptions[i]) &&
    tries < 6;
    tries++
  ) {
    next = shuffle(options);
  }
  return next;
}

/** Distractors for one question, preferring ones not used last run. */
function pickDistractors(
  pool: string[],
  answer: string,
  n: number,
  prevOptions?: string[],
): string[] {
  const unique = [...new Set(pool)].filter((opt) => opt !== answer);
  const prev = new Set((prevOptions ?? []).filter((opt) => opt !== answer));
  return sampleAvoiding(unique, n, prev, (opt) => opt);
}

// ---------------- mascot: 芽芽 the sprout (original character) ----------------

export type MascotMood = "cheer" | "think" | "quiet" | "proud";

export function Mascot({
  mood = "cheer",
  size = 72,
}: {
  mood?: MascotMood;
  size?: number;
}) {
  const closedEyes = mood === "quiet" || mood === "proud";
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 120 120"
      role="img"
      aria-label="吉祥物芽芽"
      className={mood === "cheer" || mood === "proud" ? "anim-float" : ""}
    >
      {/* sprout leaves */}
      <path d="M60 34 C58 24 52 16 42 13 C44 24 50 31 60 34 Z" fill="#46a302" />
      <path d="M60 34 C62 22 70 14 81 12 C80 24 72 32 60 34 Z" fill="#58cc02" />
      <path d="M60 38 L60 30" stroke="#46a302" strokeWidth="4" strokeLinecap="round" />
      {/* arms */}
      {mood === "cheer" || mood === "proud" ? (
        <>
          <path d="M28 74 C18 66 14 56 15 47" stroke="#46a302" strokeWidth="8" strokeLinecap="round" fill="none" />
          <path d="M92 74 C102 66 106 56 105 47" stroke="#46a302" strokeWidth="8" strokeLinecap="round" fill="none" />
        </>
      ) : (
        <>
          <path d="M28 76 C20 80 16 86 15 92" stroke="#46a302" strokeWidth="8" strokeLinecap="round" fill="none" />
          <path d="M92 76 C100 80 104 86 105 92" stroke="#46a302" strokeWidth="8" strokeLinecap="round" fill="none" />
        </>
      )}
      {/* body */}
      <ellipse cx="60" cy="74" rx="37" ry="35" fill="#58cc02" />
      <ellipse cx="60" cy="86" rx="23" ry="19" fill="#eaffd6" />
      {/* feet */}
      <ellipse cx="44" cy="108" rx="10" ry="5" fill="#46a302" />
      <ellipse cx="76" cy="108" rx="10" ry="5" fill="#46a302" />
      {/* blush */}
      <circle cx="38" cy="76" r="6" fill="#ffb3c1" opacity="0.85" />
      <circle cx="82" cy="76" r="6" fill="#ffb3c1" opacity="0.85" />
      {/* eyes */}
      {closedEyes ? (
        <>
          <path d="M40 66 Q47 60 54 66" stroke="#243b0a" strokeWidth="4" strokeLinecap="round" fill="none" />
          <path d="M66 66 Q73 60 80 66" stroke="#243b0a" strokeWidth="4" strokeLinecap="round" fill="none" />
        </>
      ) : (
        <>
          <circle cx="47" cy="65" r="7.5" fill="#ffffff" />
          <circle cx="73" cy="65" r="7.5" fill="#ffffff" />
          <circle cx={mood === "think" ? 50 : 47} cy="66" r="3.8" fill="#243b0a" />
          <circle cx={mood === "think" ? 76 : 73} cy="66" r="3.8" fill="#243b0a" />
          <circle cx="48.5" cy="63.5" r="1.3" fill="#ffffff" />
          <circle cx="74.5" cy="63.5" r="1.3" fill="#ffffff" />
        </>
      )}
      {/* mouth */}
      {mood === "cheer" || mood === "proud" ? (
        <path d="M50 78 Q60 90 70 78 Q60 83 50 78 Z" fill="#243b0a" />
      ) : mood === "think" ? (
        <circle cx="60" cy="81" r="3.4" fill="#243b0a" />
      ) : (
        <path d="M52 79 Q60 85 68 79" stroke="#243b0a" strokeWidth="3.5" strokeLinecap="round" fill="none" />
      )}
    </svg>
  );
}

const CHEER_LINES = [
  "太棒了，就是這樣！",
  "答對了，你越來越厲害了！",
  "沒錯！芽芽給你拍拍手 👏",
  "很好，這句記住了！",
];
const THINK_LINES = [
  "沒關係，慢慢想，芽芽陪你。",
  "差一點點，再試一次就好。",
  "想想剛才學過的，你可以的。",
];

export function cheerLine(seed: number): string {
  return CHEER_LINES[Math.abs(seed) % CHEER_LINES.length] ?? CHEER_LINES[0]!;
}
export function thinkLine(seed: number): string {
  return THINK_LINES[Math.abs(seed) % THINK_LINES.length] ?? THINK_LINES[0]!;
}

/** Mascot with a speech bubble, Duolingo-style encouragement (original art). */
export function MascotSay({
  text,
  mood = "cheer",
  size = 64,
  dark = false,
}: {
  text: string;
  mood?: MascotMood;
  size?: number;
  dark?: boolean;
}) {
  return (
    <div className="flex items-center gap-2.5">
      <span className="shrink-0">
        <Mascot mood={mood} size={size} />
      </span>
      <p
        className={`relative rounded-2xl px-3.5 py-2.5 text-sm font-bold leading-snug shadow-sm ${
          dark
            ? "bg-white text-[#16283f]"
            : "bg-[var(--surface)] text-[var(--text)]"
        }`}
      >
        {text}
      </p>
    </div>
  );
}

// ---------------- daily quests & achievements ----------------

const QUEST_META: Record<string, { emoji: string; label: string }> = {
  level: { emoji: "🗺️", label: "通過 1 個關卡" },
  level3: { emoji: "🚀", label: "通過 3 個關卡" },
  chat: { emoji: "💬", label: "完成 1 次英文對話" },
  listening: { emoji: "🎧", label: "聽力答對 3 句" },
  travel: { emoji: "✈️", label: "收集 3 句旅遊英文" },
  reading: { emoji: "🧭", label: "讀 1 則新知" },
  xp: { emoji: "⚡", label: "今天賺到 60 XP" },
};

export function QuestsPanel({ game }: { game: Game }) {
  const [quiet] = useQuietMode();
  return (
    <section className="rounded-3xl bg-[var(--surface)] p-4 shadow-sm" aria-label="每日任務">
      <h2 className="flex items-center gap-2 text-lg font-bold">
        🎯 每日任務
        <span className="text-xs font-semibold text-[var(--dim)]">
          完成自動入帳，午夜重置
        </span>
      </h2>
      <ul className="mt-3 space-y-2.5">
        {game.quests.map((q) => {
          const base = QUEST_META[q.id] ?? { emoji: "⭐", label: q.id };
          // In quiet mode these quests complete by reading/typing instead,
          // and count exactly the same.
          const meta =
            quiet && q.id === "listening"
              ? { emoji: "👀", label: "看懂 3 句英文（安靜模式）" }
              : quiet && q.id === "chat"
                ? { emoji: "⌨️", label: "打字完成 1 次對話（安靜模式）" }
                : base;
          const done = q.progress >= q.target;
          return (
            <li key={q.id} className="flex items-center gap-3">
              <span
                className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl text-xl ${
                  q.claimed ? "bg-[var(--surface-alt)] opacity-50" : "bg-[var(--surface-alt)]"
                }`}
                aria-hidden
              >
                {meta.emoji}
              </span>
              <div className="min-w-0 flex-1">
                <p
                  className={`text-sm font-semibold ${
                    q.claimed ? "text-[var(--dim)] line-through" : ""
                  }`}
                >
                  {meta.label}
                  <span className="ml-2 text-xs font-bold text-[var(--dim)]">
                    {q.progress}/{q.target}
                  </span>
                </p>
                <div className="mt-1 h-2 overflow-hidden rounded-full bg-[var(--surface-alt)]">
                  <div
                    className={`h-full rounded-full transition-all duration-500 ${
                      done ? "bg-[var(--gold)]" : "bg-[var(--blue)]"
                    }`}
                    style={{ width: `${(q.progress / q.target) * 100}%` }}
                  />
                </div>
              </div>
              {q.claimed ? (
                <span className="flex shrink-0 items-center gap-1 whitespace-nowrap text-sm font-bold text-[var(--teal)]">
                  <Check size={16} /> 已自動入帳
                </span>
              ) : done ? (
                <span className="flex shrink-0 items-center gap-1 whitespace-nowrap text-sm font-bold text-[var(--teal)]">
                  <Zap size={15} className="text-[var(--gold-dark)]" /> 自動入帳中…
                </span>
              ) : (
                <span className="flex shrink-0 items-center gap-1 whitespace-nowrap text-sm font-semibold text-[var(--dim)]">
                  <Zap size={15} className="text-[var(--gold-dark)]" /> +{q.rewardXp} XP
                </span>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

const ACHIEVEMENT_META: Record<string, { emoji: string; label: string; desc: string }> = {
  first_clear: { emoji: "🚩", label: "初次通關", desc: "通過第 1 個關卡" },
  five_levels: { emoji: "🗺️", label: "探險家", desc: "通過 5 個關卡" },
  ten_levels: { emoji: "🏔️", label: "征服者", desc: "通過 10 個關卡" },
  three_star: { emoji: "⭐", label: "完美演出", desc: "任一關拿到 3 顆星" },
  boss_slayer: { emoji: "🐲", label: "屠龍者", desc: "打敗 1 個 Boss" },
  perfect: { emoji: "💯", label: "全對高手", desc: "一關全部答對" },
  xp_100: { emoji: "⚡", label: "小有成就", desc: "累積 100 XP" },
  xp_500: { emoji: "🔥", label: "火力全開", desc: "累積 500 XP" },
  xp_1000: { emoji: "👑", label: "傳說誕生", desc: "累積 1000 XP" },
  vocab_10: { emoji: "📚", label: "收藏家", desc: "單字本收集 10 個單字" },
  streak_3: { emoji: "🌱", label: "養成習慣", desc: "連續練習 3 天" },
  streak_7: { emoji: "🏆", label: "一週不間斷", desc: "連續練習 7 天" },
  levels_30: { emoji: "🧗", label: "登山家", desc: "通過 30 個關卡" },
  levels_60: { emoji: "🚀", label: "遠征隊長", desc: "通過 60 個關卡" },
  levels_100: { emoji: "🌌", label: "星際旅人", desc: "通過 100 個關卡" },
  words_50: { emoji: "📗", label: "詞彙新芽", desc: "學會 50 個單詞" },
  words_150: { emoji: "📘", label: "詞彙大樹", desc: "學會 150 個單詞" },
  words_300: { emoji: "📙", label: "詞彙森林", desc: "學會 300 個單詞" },
  streak_30: { emoji: "📅", label: "一個月的堅持", desc: "連續練習 30 天" },
  streak_100: { emoji: "💎", label: "百日達人", desc: "連續練習 100 天" },
  xp_5000: { emoji: "🏰", label: "英文城主", desc: "累積 5000 XP" },
};

export function AchievementsPanel({ game }: { game: Game }) {
  const unlocked = new Set(game.achievements.map((a) => a.id));
  const entries = Object.entries(ACHIEVEMENT_META);
  return (
    <section className="rounded-3xl bg-[var(--surface)] p-4 shadow-sm" aria-label="成就徽章">
      <h2 className="text-lg font-bold">
        🏅 成就徽章
        <span className="ml-2 text-xs font-semibold text-[var(--dim)]">
          {unlocked.size} / {entries.length} 已解鎖
        </span>
      </h2>
      <ul className="mt-3 grid grid-cols-3 gap-2.5 sm:grid-cols-4">
        {entries.map(([id, meta]) => {
          const has = unlocked.has(id);
          return (
            <li
              key={id}
              className={`rounded-2xl p-3 text-center ${
                has ? "bg-[var(--surface-alt)]" : "bg-[var(--bg)] opacity-55"
              }`}
              title={meta.desc}
            >
              <span className={`block text-3xl ${has ? "" : "grayscale"}`} aria-hidden>
                {has ? meta.emoji : "🔒"}
              </span>
              <span className="mt-1 block text-xs font-bold">{meta.label}</span>
              <span className="block text-[10px] leading-tight text-[var(--dim)]">
                {meta.desc}
              </span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

// ---------------- adventure map (single sequential route) ----------------

const NODE_X = [50, 66, 77, 66, 50, 34, 23, 34];
const ROW_H = 132;

export function stageStars(game: Game): Map<string, number> {
  return new Map(game.levels.map((l) => [l.levelId, l.stars]));
}

/**
 * A stage counts as cleared only when it was actually played to the end
 * (completions >= 1). Rows left by the old placement skip (stars but zero
 * completions) never count as cleared and never unlock anything.
 */
/** The endless route: first 20 stages, then generated units forever.
 * Always shows one unit ahead (locked) so the path visibly continues. */
export function routeUnits(game: Game) {
  const clearedGen = game.levels.filter(
    (l) => l.levelId.startsWith("gen-") && l.completions >= 1,
  ).length;
  const unitCount = Math.floor(clearedGen / STAGES_PER_UNIT) + 1;
  return Array.from({ length: unitCount }, (_, i) =>
    generatedUnit(FIRST_GENERATED_UNIT + i),
  );
}

export function routeStages(game: Game): Stage[] {
  return [...STAGES, ...routeUnits(game).flatMap((u) => u.stages)];
}

export function isStageCleared(game: Game, stages: Stage[], idx: number): boolean {
  const stage = stages[idx];
  if (!stage) return false;
  const row = game.levels.find((l) => l.levelId === stage.id);
  return row != null && row.completions >= 1 && row.stars >= 1;
}

/** Best stars ever earned on a stage (0 when never cleared). */
export function stageBestStars(game: Game, stages: Stage[], idx: number): number {
  const stage = stages[idx];
  if (!stage || !isStageCleared(game, stages, idx)) return 0;
  return game.levels.find((l) => l.levelId === stage.id)?.stars ?? 0;
}

/**
 * Three-star gate: from the stage the player was on when the rule shipped
 * (starGateStageId, recorded once server-side), a stage only unlocks the
 * next one at three stars. Stages before the gate keep their old unlocks
 * forever — progress and XP never roll back. Before the gate is
 * recorded (first open), it is treated as the first uncleared stage, which
 * is exactly where it is about to be recorded.
 */
export function gateIndex(game: Game, stages: Stage[]): number {
  if (game.starGateStageId) {
    const idx = stages.findIndex((st) => st.id === game.starGateStageId);
    if (idx >= 0) return idx;
  }
  for (let i = 0; i < stages.length; i++) {
    if (!isStageCleared(game, stages, i)) return i;
  }
  return stages.length;
}

/**
 * A stage "passes" (unlocks the next one) when it is cleared and either it
 * predates the three-star gate or its best result is three stars.
 */
export function isStagePassed(game: Game, stages: Stage[], idx: number): boolean {
  if (!isStageCleared(game, stages, idx)) return false;
  return idx < gateIndex(game, stages) || stageBestStars(game, stages, idx) >= 3;
}

/**
 * Index of the stage to play next: the first stage not yet passed. When the
 * frontier stage was cleared with one or two stars, this stays on it — the
 * player replays it for three stars before the next stage unlocks.
 */
export function frontierIndex(game: Game, stages: Stage[]): number {
  for (let i = 0; i < stages.length; i++) {
    if (!isStagePassed(game, stages, i)) return i;
  }
  return stages.length;
}

/**
 * Strictly sequential unlocking: only the frontier stage and already-cleared
 * stages (replayable for review) can be played. The stage after a one- or
 * two-star clear stays locked until that clear reaches three stars.
 */
export function isStageUnlocked(game: Game, stages: Stage[], idx: number): boolean {
  if (idx < 0 || idx >= stages.length) return false;
  return idx <= frontierIndex(game, stages) || isStageCleared(game, stages, idx);
}

/** The next stage to play: the frontier (may be a replay for three stars). */
export function nextStage(
  game: Game,
  stages: Stage[],
): { stage: Stage; index: number } | null {
  const idx = frontierIndex(game, stages);
  const stage = stages[idx];
  return stage ? { stage, index: idx } : null;
}

export function AdventureMap({
  game,
  onPlay,
}: {
  game: Game;
  onPlay: (stage: Stage) => void;
}) {
  const [notice, setNotice] = useState("");
  // Only the current unit is open: after months the route is hundreds of
  // stages long and the next one must not be buried under finished units.
  const [toggled, setToggled] = useState<Record<string, boolean>>({});
  const starsOf = stageStars(game);
  const units = routeUnits(game);
  const route = [...STAGES, ...units.flatMap((u) => u.stages)];
  const worlds = [...GAME_WORLDS, ...units.map((u) => u.world)];
  const current = nextStage(game, route);
  const clearedCount = route.filter((_, i) =>
    isStageCleared(game, route, i),
  ).length;
  const totalStars = route.reduce(
    (sum, st, i) =>
      sum + (isStageCleared(game, route, i) ? (starsOf.get(st.id) ?? 0) : 0),
    0,
  );

  return (
    <section aria-label="冒險路線">
      <div className="flex items-end justify-between gap-3">
        <h2 className="text-xl font-black">冒險路線</h2>
        <p className="flex items-center gap-2 text-sm font-bold text-[var(--dim)]">
          <span>
            已通關 {clearedCount} 關
          </span>
          <span className="flex items-center gap-0.5 text-[var(--gold-dark)]">
            <Star size={15} className="fill-[var(--gold)]" /> {totalStars}
          </span>
        </p>
      </div>
      <p className="mt-1 text-sm text-[var(--dim)]">
        拿到三星就解鎖下一關。點單元標題可以展開，重玩以前的關卡。
      </p>

      {notice && (
        <p className="anim-pop mt-3 text-center text-sm font-semibold text-[var(--accent)]" role="status">
          {notice}
        </p>
      )}

      {worlds.map((world) => {
        const stages = route.filter((st) => st.worldId === world.id);
        const height = stages.length * ROW_H;
        const open =
          toggled[world.id] ??
          (current == null || current.stage.worldId === world.id);
        const points = stages.map((st, i) => {
          const idx = route.findIndex((x) => x.id === st.id);
          return {
            x: NODE_X[idx % NODE_X.length] ?? 50,
            y: ROW_H / 2 + i * ROW_H,
          };
        });
        const path = points
          .map((pt, i) => `${i === 0 ? "M" : "L"} ${pt.x} ${pt.y}`)
          .join(" ");
        return (
          <div key={world.id} className="mt-3">
            <button
              type="button"
              aria-expanded={open}
              onClick={() =>
                setToggled((prev) => ({ ...prev, [world.id]: !open }))
              }
              className="flex w-full items-center gap-3 rounded-2xl px-4 py-3 text-left text-white"
              style={{ backgroundColor: world.color }}
            >
              <span className="text-3xl" aria-hidden>{world.emoji}</span>
              <div className="min-w-0 flex-1">
                <p className="font-en text-xs font-bold uppercase tracking-widest opacity-85">
                  {world.titleEn}
                </p>
                <p className="text-xl font-bold leading-tight">{world.titleZh}</p>
              </div>
              <span className="shrink-0 rounded-full bg-white/25 px-3 py-1 text-xs font-bold">
                {
                  stages.filter((st) =>
                    isStageCleared(game, route, route.findIndex((x) => x.id === st.id)),
                  ).length
                }
                /{stages.length} 通關
              </span>
              <ChevronDown
                size={20}
                aria-hidden
                className={`shrink-0 transition-transform ${open ? "rotate-180" : ""}`}
              />
            </button>

            {open && <div className="relative" style={{ height }}>
              <svg
                className="absolute inset-0 h-full w-full"
                viewBox={`0 0 100 ${height}`}
                preserveAspectRatio="none"
                aria-hidden
              >
                <path
                  d={path}
                  fill="none"
                  stroke="var(--border)"
                  strokeWidth={5}
                  strokeDasharray="1.5 7"
                  strokeLinecap="round"
                  vectorEffect="non-scaling-stroke"
                />
              </svg>
              {stages.map((stage, i) => {
                const idx = route.findIndex((x) => x.id === stage.id);
                const unlocked = isStageUnlocked(game, route, idx);
                const cleared = isStageCleared(game, route, idx);
                const stars = cleared ? (starsOf.get(stage.id) ?? 0) : 0;
                const isCurrent = current?.index === idx;
                // The locked stage right after a one/two-star frontier:
                // locked by the three-star gate, not by distance.
                const currentStars = current
                  ? stageBestStars(game, route, current.index)
                  : 0;
                const starLocked =
                  !unlocked &&
                  current != null &&
                  idx === current.index + 1 &&
                  currentStars >= 1 &&
                  currentStars < 3;
                const x = NODE_X[idx % NODE_X.length] ?? 50;
                const size = isCurrent
                  ? stage.kind === "boss"
                    ? 98
                    : 90
                  : stage.kind === "boss"
                    ? 86
                    : 74;
                return (
                  <div
                    key={stage.id}
                    className="absolute flex -translate-x-1/2 flex-col items-center"
                    style={{ left: `${x}%`, top: i * ROW_H + 6, width: 140 }}
                  >
                    {isCurrent && (
                      <span className="anim-float mb-1 rounded-full bg-[var(--surface)] px-3 py-1 text-xs font-black tracking-wide text-[var(--green-dark)] shadow-md">
                        {stars >= 1 && stars < 3
                          ? `第 ${idx + 1} 關還差 ${3 - stars} 星 ▶`
                          : "你在這裡 ▶"}
                      </span>
                    )}
                    <button
                      type="button"
                      aria-label={
                        unlocked
                          ? `第 ${idx + 1} 關 ${STAGE_KIND_LABEL[stage.kind]}：${stage.titleZh}，${stars} 顆星`
                          : starLocked
                            ? `未解鎖：第 ${idx + 1} 關 ${stage.titleZh}，上一關拿到三星才解鎖`
                            : `未解鎖：第 ${idx + 1} 關 ${stage.titleZh}`
                      }
                      onClick={() => {
                        if (!unlocked) {
                          playSound("wrong");
                          buzz(60);
                          setNotice(
                            current && currentStars >= 1 && currentStars < 3
                              ? `🔒 第 ${current.index + 1} 關「${current.stage.titleZh}」目前 ${currentStars} 星，還差 ${3 - currentStars} 星——拿到三星才解鎖這一關，重玩題目會換一組！`
                              : current
                                ? `🔒 一關一關來，先把第 ${current.index + 1} 關「${current.stage.titleZh}」拿到三星，後面的才會一關一關解鎖！`
                                : "🔒 先把前一關拿到三星，這關就會解鎖！",
                          );
                          return;
                        }
                        setNotice("");
                        playSound("click");
                        onPlay(stage);
                      }}
                      className={`relative flex items-center justify-center rounded-full text-4xl ${
                        isCurrent ? "anim-current-node" : ""
                      } ${unlocked ? "btn-game" : "opacity-70"}`}
                      style={{
                        width: size,
                        height: size,
                        backgroundColor: unlocked
                          ? stars >= 3
                            ? "var(--gold)"
                            : world.color
                          : "var(--surface-alt)",
                        boxShadow: unlocked ? undefined : "0 5px 0 rgba(0,0,0,0.12)",
                      }}
                    >
                      <span className={unlocked ? "" : "grayscale"} aria-hidden>
                        {unlocked ? stage.emoji : "🔒"}
                      </span>
                      {stars >= 1 && (
                        <span className="absolute -right-1 -top-1 flex h-6 w-6 items-center justify-center rounded-full bg-[var(--green)] text-white shadow">
                          <Check size={14} strokeWidth={3.5} />
                        </span>
                      )}
                      {stage.kind === "boss" && unlocked && (
                        <span className="absolute -left-2 -top-2 rounded-full bg-[var(--accent)] px-2 py-0.5 text-[10px] font-black text-white shadow">
                          BOSS
                        </span>
                      )}
                      {starLocked && (
                        <span className="absolute -right-2 -top-2 rounded-full bg-[var(--gold)] px-2 py-0.5 text-[10px] font-black text-[#7a5800] shadow">
                          ⭐×3 解鎖
                        </span>
                      )}
                    </button>
                    <span className="mt-1.5">
                      <Stars count={stars} size={14} />
                    </span>
                    <span
                      className={`mt-0.5 rounded-full px-2.5 py-0.5 text-center text-xs font-bold ${
                        unlocked ? "bg-[var(--surface)] shadow-sm" : "text-[var(--dim)]"
                      }`}
                    >
                      {idx + 1}. {stage.titleZh}
                      <span className="ml-1 font-semibold text-[var(--dim)]">
                        {starLocked
                          ? "上一關三星解鎖"
                          : STAGE_KIND_LABEL[stage.kind]}
                      </span>
                    </span>
                  </div>
                );
              })}
            </div>}
          </div>
        );
      })}
      <div className="mt-6 flex flex-col items-center" aria-hidden>
        <div className="flex flex-col items-center gap-1.5">
          {[0, 1, 2].map((i) => (
            <span
              key={i}
              className="h-2 w-2 rounded-full bg-[var(--border)]"
              style={{ opacity: 1 - i * 0.3 }}
            />
          ))}
        </div>
        <div className="mt-3">
          <MascotSay
            mood="cheer"
            size={60}
            text="路線還很長，會一直往下延伸 🌱 玩到後面會自動長出新單元，永遠有下一關！"
          />
        </div>
      </div>
    </section>
  );
}

// ---------------- question engine ----------------

type QuestionKind = "meaning" | "reverse" | "listen" | "blank";

interface Question {
  kind: QuestionKind;
  word: GameWord;
  options: string[];
  answer: string;
}

function buildQuestion(
  word: GameWord,
  kind: QuestionKind,
  prev?: Question,
): Question {
  // Never offer a second correct answer: skip words sharing a meaning.
  const meanings = new Set(word.zh.split("／"));
  const others = ALL_WORDS.filter(
    (x) =>
      x.en.toLowerCase() !== word.en.toLowerCase() &&
      !x.zh.split("／").some((zh) => meanings.has(zh)),
  );
  if (kind === "reverse" || kind === "blank") {
    const options = shuffleOptions(
      [
        word.en,
        ...pickDistractors(
          others.map((x) => x.en),
          word.en,
          3,
          prev?.options,
        ),
      ],
      prev?.options,
    );
    return { kind, word, options, answer: word.en };
  }
  const options = shuffleOptions(
    [
      word.zh,
      ...pickDistractors(
        others.map((x) => x.zh),
        word.zh,
        3,
        prev?.options,
      ),
    ],
    prev?.options,
  );
  return { kind, word, options, answer: word.zh };
}

/** Words taught at the start of a stage (before any quiz). */
export function teachWords(level: GameLevel): GameWord[] {
  return level.words.slice(0, level.boss ? 6 : 4);
}

/**
 * One attempt at a word/boss stage. The level's word pool stays the same,
 * but each attempt teaches a different subset and asks about it in a
 * different mix of kinds, with fresh distractors and option order — so
 * replaying for three stars never repeats the identical round. Words the
 * previous attempt taught/quizzed are avoided where the pool allows.
 */
function buildLevelAttempt(
  level: GameLevel,
  stageId: string,
  prevTaught: GameWord[] = [],
  prevQuestions: Question[] = [],
): { taught: GameWord[]; questions: Question[] } {
  const teachCount = Math.min(level.boss ? 6 : 4, level.words.length);
  const taught = sampleAvoiding(
    level.words,
    teachCount,
    new Set(prevTaught.map((w) => w.en)),
    (w) => w.en,
  );
  const quizCount = Math.min(level.boss ? 5 : 4, taught.length);
  const quizWords = sampleAvoiding(
    taught,
    quizCount,
    new Set(prevQuestions.map((q) => q.word.en)),
    (w) => w.en,
  );
  const genUnit = /^gen-u(\d+)-/.exec(stageId)?.[1];
  const stageIdx = genUnit
    ? 20 + Number(genUnit)
    : STAGES.findIndex((st) => st.id === stageId);
  // Gentle kinds first (see Chinese -> pick English, listen -> pick Chinese);
  // fill-in-the-blank only appears in the last world. The mix is reshuffled
  // every attempt, and a word asked again gets a different kind than last
  // time where possible.
  const kindPool: QuestionKind[] =
    stageIdx >= 13
      ? ["reverse", "listen", "meaning", "blank", "reverse", "listen"]
      : ["reverse", "listen", "meaning", "reverse", "listen", "meaning"];
  const kinds = shuffle(kindPool).slice(0, quizWords.length);
  const prevByWord = new Map(prevQuestions.map((q) => [q.word.en, q]));
  quizWords.forEach((word, i) => {
    const prevKind = prevByWord.get(word.en)?.kind;
    if (prevKind && kinds[i] === prevKind) {
      const swap = kinds.findIndex(
        (k, j) =>
          j !== i &&
          k !== prevKind &&
          prevByWord.get(quizWords[j]?.en ?? "")?.kind !== kinds[i],
      );
      if (swap >= 0) {
        const tmp = kinds[i] as QuestionKind;
        kinds[i] = kinds[swap] as QuestionKind;
        kinds[swap] = tmp;
      }
    }
  });
  const questions = quizWords.map((word, i) => {
    let kind = kinds[i] ?? "reverse";
    if (
      kind === "blank" &&
      !word.example.toLowerCase().includes(word.en.toLowerCase())
    ) {
      kind = "reverse";
    }
    return buildQuestion(word, kind, prevByWord.get(word.en));
  });
  return { taught, questions };
}

function blankSentence(word: GameWord): string {
  const escaped = word.en.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return word.example.replace(new RegExp(escaped, "i"), "＿＿＿＿");
}

/** Missed words/phrases go into the vocab book for spaced review. */
export function saveMistake(word: string, meaningZh: string, exampleEn = "") {
  api
    .addVocab({
      word,
      meaningZh,
      exampleEn: exampleEn || word,
      exampleZh: meaningZh,
      source: "manual",
    })
    .catch(() => {});
}

/** Learned single words as quiz words; ignores rows without a real meaning. */
function learnedGameWords(
  words: { word: string; meaningZh: string; exampleEn: string }[] | undefined,
): GameWord[] {
  return (words ?? [])
    .filter(
      (w) =>
        w.meaningZh && w.meaningZh.toLowerCase() !== w.word.toLowerCase(),
    )
    .map((w) => ({ en: w.word, zh: w.meaningZh, example: w.exampleEn }));
}

/** Wrong questions go into the mistake book （錯題集） for re-practice. */
export function recordMistake(args: {
  dedupeKey: string;
  stageId: string;
  kind: string;
  prompt: string;
  correctAnswer: string;
  wrongAnswer?: string;
  detailZh?: string;
  options?: string[];
}) {
  api
    .recordMistake({
      dedupeKey: args.dedupeKey,
      stageId: args.stageId,
      kind: args.kind,
      prompt: args.prompt,
      correctAnswer: args.correctAnswer,
      wrongAnswer: args.wrongAnswer ?? "",
      detailZh: args.detailZh ?? "",
      options: args.options ?? [],
    })
    .catch(() => {});
}

/** Taught single words go into the word book （單詞練習本／詞彙累計）. */
export function recordLearnedWord(word: string, meaningZh: string, exampleEn = "") {
  if (/\s/.test(word.trim())) return;
  api
    .recordLearnedWords({ words: [{ word, meaningZh, exampleEn }] })
    .catch(() => {});
}

export function useCompleteLevel() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (args: {
      levelId: string;
      score: number;
      total: number;
      maxCombo: number;
      isBoss: boolean;
      attemptKey?: string;
    }) => api.completeLevel(args),
    // Settlement must not silently fail and leave the player stuck on a
    // result screen with no reward and no next stage. The attemptKey makes
    // retries safe: the server records/rewards each run only once.
    retry: 3,
    retryDelay: (attempt) => Math.min(1000 * 2 ** attempt, 8000),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["game"] });
      queryClient.invalidateQueries({ queryKey: ["home"] });
    },
    onError: () => {},
  });
}

export type LevelResult = ApiResponse<typeof api, "completeLevel">;

export function ResultPanel({
  emoji,
  title,
  subtitle,
  stars,
  result,
  settleFailed = false,
  onRetrySettle,
  detail,
  children,
}: {
  emoji: string;
  title: string;
  subtitle: string;
  stars: number;
  result: LevelResult | null;
  settleFailed?: boolean;
  onRetrySettle?: () => void;
  /**
   * Extra result content (e.g. the chat stage's 你說的／對方回你 cards).
   * Rendered in normal flow, with the buttons flowing after it — never
   * inside the fixed footer: tall content in there grows upward and
   * covers the title/subtitle/stars, and a fixed footer over tall
   * content half-covers its last lines. Children are buttons only.
   */
  detail?: ReactNode;
  children: ReactNode;
}) {
  const compact = detail != null;
  return (
    <div className={`px-4 pb-16 text-center ${compact ? "pt-4" : "pt-8"}`}>
      {stars >= 2 && <Confetti />}
      <div className="anim-pop relative mx-auto w-fit">
        <Mascot mood="proud" size={compact ? 72 : 112} />
        <span
          className="absolute -right-4 bottom-1 flex h-11 w-11 items-center justify-center rounded-full bg-[var(--surface)] text-2xl shadow-md"
          aria-hidden
        >
          {emoji}
        </span>
      </div>
      <p className="mt-1 text-sm font-bold text-[var(--teal)]">
        芽芽：過關了，獎勵已經自動入帳 🎁
      </p>
      <h2 className="mt-2 text-3xl font-black">{title}</h2>
      <p className="mx-auto mt-1 max-w-md text-sm leading-relaxed text-[var(--dim)]">
        {subtitle}
      </p>
      <div
        className={`${compact ? "mt-2" : "mt-4"} flex justify-center gap-1.5`}
        aria-label={`${stars} 顆星`}
      >
        {[0, 1, 2].map((i) => (
          <span
            key={i}
            className="anim-pop"
            style={{ animationDelay: `${0.25 + i * 0.3}s` }}
          >
            <Star
              size={compact ? (i === 1 ? 44 : 36) : i === 1 ? 56 : 44}
              className={
                i < stars
                  ? "fill-[var(--gold)] text-[var(--gold-dark)]"
                  : "fill-[var(--surface-alt)] text-[var(--border)]"
              }
            />
          </span>
        ))}
      </div>
      {result ? (
        <div className={`anim-pop mx-auto ${compact ? "mt-3" : "mt-5"} flex max-w-xs items-center justify-center gap-3`} style={{ animationDelay: "0.9s" }}>
          <span className="flex items-center gap-1.5 rounded-2xl bg-[var(--surface)] px-4 py-2.5 text-lg font-black text-[var(--gold-dark)] shadow-sm">
            <Zap size={20} /> +{result.xpAwarded} XP
          </span>
        </div>
      ) : settleFailed ? (
        <div className="mx-auto mt-5 max-w-xs" role="alert">
          <p className="text-sm font-bold text-[var(--accent)]">
            獎勵結算失敗，進度還沒存好，不用重玩這一關。
          </p>
          {onRetrySettle && (
            <button
              type="button"
              onClick={onRetrySettle}
              className="btn-game mt-2 w-full rounded-full bg-[var(--gold)] py-3 font-black text-[#7a5800]"
            >
              🔁 再結算一次
            </button>
          )}
        </div>
      ) : (
        <p className="mt-5 text-sm text-[var(--dim)]">
          結算獎勵中…稍等一下，不用重玩，獎勵會自動入帳。
        </p>
      )}
      {result && result.newAchievements.length > 0 && (
        <div className="anim-pop mx-auto mt-4 max-w-xs rounded-2xl bg-[var(--gold)]/25 p-3" style={{ animationDelay: "1.1s" }}>
          <p className="text-sm font-black">🏅 解鎖新成就！</p>
          {result.newAchievements.map((id) => (
            <p key={id} className="mt-0.5 text-sm font-semibold">
              {ACHIEVEMENT_META[id]?.emoji} {ACHIEVEMENT_META[id]?.label}
            </p>
          ))}
        </div>
      )}
      {detail != null ? (
        <>
          <div className="mt-4">{detail}</div>
          {/* With detail cards the screen is tall: buttons flow after the
              cards instead of fixing to the bottom, so no fixed element
              can ever cover a line of the cards. */}
          <div className="mx-auto mt-4 flex max-w-xs flex-col gap-3">
            {children}
          </div>
        </>
      ) : (
        <StickyFooter spacerClassName="h-72">
          <div className="mx-auto flex max-w-xs flex-col gap-3">{children}</div>
        </StickyFooter>
      )}
    </div>
  );
}

// ---------------- level player ----------------

export function LevelPlayer({
  level,
  stageId,
  nextLabel,
  onNext,
  onExit,
  nextLockedByStars = false,
}: {
  level: GameLevel;
  stageId: string;
  nextLabel: string | null;
  onNext: (() => void) | null;
  onExit: () => void;
  nextLockedByStars?: boolean;
}) {
  const game = useGame();
  const [quiet] = useQuietMode();
  const tier = game.data?.placementTier ?? 1;
  // Resume exactly where the player left off after idle/reload/leave.
  const snapKey = `stage:${stageId}`;
  interface LevelSnap {
    attemptKey: string;
    phase: "learn" | "play" | "result";
    index: number;
    score: number;
    combo: number;
    maxCombo: number;
    totalWrong: number;
    easyMode: boolean;
    taught?: GameWord[];
    questions: Question[];
    reviewQueue: Question[];
    selected: string | null;
    wrongPicks: string[];
    result: LevelResult | null;
    finishedAt?: number;
  }
  const [restored] = useState<LevelSnap | null>(() => {
    const snap = usableSnapshot(readSnapshot<LevelSnap>(snapKey));
    return snap && snap.questions?.length ? snap : null;
  });
  const [attemptKey, setAttemptKey] = useState(
    () => restored?.attemptKey ?? newAttemptKey(stageId),
  );
  // Each attempt teaches/quizzes a fresh subset (see buildLevelAttempt);
  // a restored snapshot keeps its own subset so resume is exact.
  const [initialAttempt] = useState(() =>
    restored ? null : buildLevelAttempt(level, stageId),
  );
  const [taughtWords, setTaughtWords] = useState<GameWord[]>(
    () => restored?.taught ?? initialAttempt?.taught ?? teachWords(level),
  );
  const [questions, setQuestions] = useState<Question[]>(
    () => restored?.questions ?? initialAttempt?.questions ?? [],
  );
  const [phase, setPhase] = useState<"learn" | "play" | "result">(
    restored?.phase ?? "learn",
  );
  const [index, setIndex] = useState(restored?.index ?? 0);
  const [selected, setSelected] = useState<string | null>(
    restored?.selected ?? null,
  );
  const [wrongPicks, setWrongPicks] = useState<Set<string>>(
    () => new Set(restored?.wrongPicks ?? []),
  );
  const [totalWrong, setTotalWrong] = useState(restored?.totalWrong ?? 0);
  const [easyMode, setEasyMode] = useState(restored?.easyMode ?? tier <= 1);
  const [combo, setCombo] = useState(restored?.combo ?? 0);
  const [maxCombo, setMaxCombo] = useState(restored?.maxCombo ?? 0);
  const [score, setScore] = useState(restored?.score ?? 0);
  const [damage, setDamage] = useState<{ key: number; amount: number } | null>(null);
  const [result, setResult] = useState<LevelResult | null>(
    restored?.result ?? null,
  );
  const [finishedAt, setFinishedAt] = useState<number | undefined>(
    restored?.finishedAt,
  );
  const complete = useCompleteLevel();
  const finishedRef = useRef(false);

  // Wrong-first-try questions come back once at the end for review.
  const [reviewQueue, setReviewQueue] = useState<Question[]>(
    restored?.reviewQueue ?? [],
  );

  useWriteSnapshot(snapKey, {
    attemptKey,
    phase,
    index,
    score,
    combo,
    maxCombo,
    totalWrong,
    easyMode,
    taught: taughtWords,
    questions,
    reviewQueue,
    selected,
    wrongPicks: [...wrongPicks],
    result,
    finishedAt,
  } satisfies LevelSnap);
  const allQuestions = [...questions, ...reviewQueue];
  const question = allQuestions[index];
  const total = questions.length;
  const isReview = index >= total;
  const isBoss = !!level.boss;

  useEffect(() => {
    if (phase === "play" && question?.kind === "listen" && !selected) {
      const t = setTimeout(() => speak(question.word.en, 0.85), 400);
      return () => clearTimeout(t);
    }
  }, [index, phase, question, selected]);

  function restart() {
    setAttemptKey(newAttemptKey(stageId));
    const attempt = buildLevelAttempt(level, stageId, taughtWords, questions);
    setTaughtWords(attempt.taught);
    setQuestions(attempt.questions);
    setPhase("learn");
    setIndex(0);
    setSelected(null);
    setWrongPicks(new Set());
    setReviewQueue([]);
    setTotalWrong(0);
    setEasyMode(tier <= 1);
    setCombo(0);
    setMaxCombo(0);
    setScore(0);
    setResult(null);
    setFinishedAt(undefined);
    finishedRef.current = false;
  }

  function submitCompletion() {
    complete.mutate(
      { levelId: stageId, score, total, maxCombo, isBoss, attemptKey },
      {
        onSuccess: (res) => {
          setResult(res);
          playSound("win");
          buzz([40, 60, 80]);
        },
      },
    );
  }

  // Reloaded onto the result screen before settlement landed: resubmit
  // with the same attemptKey (server dedupes, never double-pays).
  const resubmittedRef = useRef(false);
  useEffect(() => {
    if (phase === "result" && !result && !resubmittedRef.current) {
      resubmittedRef.current = true;
      finishedRef.current = true;
      submitCompletion();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function exit() {
    // Leaving mid-stage keeps the snapshot so re-entering resumes;
    // leaving from the result screen clears it for a fresh replay.
    if (phase === "result") clearSnapshot(snapKey);
    onExit();
  }

  function next() {
    clearSnapshot(snapKey);
    onNext?.();
  }

  function answer(option: string) {
    if (selected || !question || wrongPicks.has(option)) return;
    if (option !== question.answer) {
      // No penalty: gentle hint, try again. Difficulty auto-drops.
      if (wrongPicks.size === 0) {
        saveMistake(question.word.en, question.word.zh, question.word.example);
        recordMistake({
          dedupeKey: `level:${stageId}:${question.word.en}:${question.kind}`,
          stageId,
          kind: question.kind,
          prompt:
            question.kind === "reverse"
              ? `「${question.word.zh}」的英文是哪個？`
              : question.kind === "blank"
                ? blankSentence(question.word)
                : question.kind === "listen"
                  ? `聽到的單字「${question.word.en}」是什麼意思？`
                  : `「${question.word.en}」是什麼意思？`,
          correctAnswer: question.answer,
          wrongAnswer: option,
          detailZh: `${question.word.en} = ${question.word.zh}。${question.word.example}`,
          options: question.options,
        });
      }
      const nextWrong = new Set(wrongPicks).add(option);
      setWrongPicks(nextWrong);
      setTotalWrong((w) => w + 1);
      setCombo(0);
      if (nextWrong.size >= 1) setEasyMode(true);
      playSound("wrong");
      buzz(40);
      return;
    }
    setSelected(option);
    if (wrongPicks.size > 0 && index < total)
      setReviewQueue((prev) => [...prev, question]);
    speak(question.word.en, 0.95);
    const firstTry = wrongPicks.size === 0;
    if (firstTry) {
      const nextCombo = combo + 1;
      setCombo(nextCombo);
      setMaxCombo((m) => Math.max(m, nextCombo));
      if (!isReview) setScore((s) => s + 1);
      if (nextCombo >= 4) setEasyMode(false);
    }
    playSound("correct");
    buzz(25);
    if (isBoss) {
      setDamage({ key: Date.now(), amount: 10 + combo * 5 });
    }
  }

  function continueNext() {
    if (index + 1 >= allQuestions.length) {
      setPhase("result");
      setFinishedAt(Date.now());
      if (!finishedRef.current) {
        finishedRef.current = true;
        submitCompletion();
      }
      return;
    }
    setIndex((i) => i + 1);
    setSelected(null);
    setWrongPicks(new Set());
  }

  // First-try correct: brief feedback, then straight to the next question
  // (or the result screen). A wrong pick first keeps the continue button.
  useAutoAdvance(
    phase === "play" && selected != null && wrongPicks.size === 0,
    continueNext,
  );

  if (phase === "learn") {
    return (
      <LearnCards
        cards={taughtWords.map((w) => ({
          en: w.en,
          zh: w.zh,
          noteZh: w.example,
          exampleEn: w.example,
        }))}
        title={isBoss ? "Boss 戰前先複習單字" : "新單詞登場"}
        onDone={() => setPhase("play")}
        onExit={exit}
        persistKey={`learn:${stageId}`}
      />
    );
  }

  if (phase === "result") {
    const stars = result?.bestStars ?? result?.stars ?? 0;
    return (
      <ResultPanel
        emoji={stars >= 3 ? "🏆" : "🎉"}
        title={isBoss ? "Boss 擊敗！" : "通關成功！"}
        subtitle={`${level.titleZh} · 第一次就答對 ${score}/${total} 題`}
        stars={stars}
        result={result}
        settleFailed={complete.isError && !result}
        onRetrySettle={submitCompletion}
      >
        <NextButtons
          result={result}
          nextLabel={nextLabel}
          onNext={onNext ? next : null}
          onRetry={restart}
          onExit={exit}
          retryLabel={stars < 3 ? "🔁 再玩一次（衝 3 星）" : "🔁 再玩一次"}
          nextLockedByStars={nextLockedByStars}
        />
      </ResultPanel>
    );
  }

  if (!question) return null;
  const bossHp = Math.max(0, total - index - (selected ? 1 : 0));
  const visibleOptions = easyMode
    ? [
        question.answer,
        ...question.options.filter((o) => o !== question.answer).slice(0, 2),
      ].sort((a, b) => question.options.indexOf(a) - question.options.indexOf(b))
    : question.options;
  const showAnswerHint = wrongPicks.size >= 2;

  return (
    <div className="px-4 pb-16 pt-3">
      <div className="flex items-center gap-3">
        <button
          type="button"
          aria-label="離開關卡"
          onClick={exit}
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[var(--surface)] text-[var(--dim)] shadow-sm"
        >
          <X size={20} />
        </button>
        <div
          className="h-4 flex-1 overflow-hidden rounded-full bg-[var(--surface-alt)]"
          role="progressbar"
          aria-label="關卡進度"
          aria-valuenow={index}
          aria-valuemax={total}
        >
          <div
            className="h-full rounded-full bg-[var(--green)] transition-all duration-500"
            style={{ width: `${Math.min(100, (index / Math.max(1, allQuestions.length)) * 100)}%` }}
          />
        </div>
        <span className="flex shrink-0 items-center gap-1 font-bold" aria-label={`答對 ${score} 題`}>
          <Star size={20} className="fill-[var(--gold)] text-[var(--gold-dark)]" />
          {score}
        </span>
      </div>

      <div className="mt-2 flex items-center justify-between text-sm font-bold">
        <span className="text-[var(--dim)]">
          {level.emoji} {level.titleZh} · 第 {index + 1}/{allQuestions.length} 題
          {isReview && <span className="ml-1 text-[var(--teal)]">🔁 複習題</span>}
        </span>
        {combo >= 2 && (
          <span className="anim-pop flex items-center gap-0.5 text-[var(--accent)]" key={combo}>
            <Flame size={18} className="fill-[var(--gold)]" /> {combo} 連對
          </span>
        )}
      </div>

      {isBoss && (
        <div className="relative mt-4 rounded-3xl bg-[var(--hero)] p-4 text-center text-white">
          <span className="anim-float inline-block text-6xl" aria-hidden>
            {level.emoji}
          </span>
          {damage && (
            <span
              key={damage.key}
              className="anim-damage absolute left-1/2 top-6 -translate-x-1/2 text-2xl font-black text-[var(--gold)]"
              aria-hidden
            >
              -{damage.amount}
            </span>
          )}
          <div className="mx-auto mt-2 max-w-xs">
            <div className="flex justify-between text-xs font-bold opacity-85">
              <span>BOSS HP</span>
              <span>
                {bossHp} / {total}
              </span>
            </div>
            <div className="mt-1 h-3.5 overflow-hidden rounded-full bg-white/20">
              <div
                className="h-full rounded-full bg-[#ff4b4b] transition-all duration-500"
                style={{ width: `${(bossHp / total) * 100}%` }}
              />
            </div>
            <p className="mt-1.5 text-xs opacity-75">
              答對就攻擊 Boss，答錯不會受傷，慢慢來就好。
            </p>
          </div>
        </div>
      )}

      <div key={index} className="anim-pop mt-5">
        <p className="text-sm font-bold text-[var(--dim)]">
          {question.kind === "meaning" && "這個單字是什麼意思？"}
          {question.kind === "reverse" && "哪個英文是這個意思？"}
          {question.kind === "listen" &&
            (quiet
              ? "🤫 安靜模式：看這個英文單字，是什麼意思？"
              : "聽聽看，你聽到哪個單字？")}
          {question.kind === "blank" && "選出正確的單字填入空格"}
        </p>

        {question.kind === "meaning" && (
          <div className="mt-2 flex items-center gap-3">
            <p className="font-en text-4xl font-black">{question.word.en}</p>
            <SpeakButtons text={question.word.en} />
          </div>
        )}
        {question.kind === "reverse" && (
          <p className="mt-2 text-4xl font-black">{question.word.zh}</p>
        )}
        {question.kind === "listen" &&
          (quiet ? (
            <p className="font-en mt-2 text-4xl font-black">{question.word.en}</p>
          ) : (
            <div className="mt-3 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => speak(question.word.en, 0.9)}
                className="btn-game flex items-center gap-2 rounded-full bg-[var(--blue)] px-6 py-3.5 text-lg font-black text-white"
              >
                <Volume2 size={22} /> 播放聲音
              </button>
              <button
                type="button"
                onClick={() => speak(question.word.en, 0.6)}
                className="btn-game rounded-full bg-[var(--surface)] px-5 py-3.5 font-bold shadow-sm"
              >
                🐢 慢速
              </button>
            </div>
          ))}
        {question.kind === "blank" && (
          <div className="mt-2">
            <p className="font-en text-2xl font-bold leading-snug">
              {blankSentence(question.word)}
            </p>
            <p className="mt-1 text-sm text-[var(--dim)]">提示：{question.word.zh}</p>
          </div>
        )}

        {wrongPicks.size > 0 && !selected && (
          <p className="anim-pop mt-3 rounded-2xl bg-[var(--surface-alt)] p-3 text-sm font-semibold" role="status">
            💡 沒關係，再試一次！
            {question.kind === "reverse" || question.kind === "blank"
              ? `提示：開頭是「${question.word.en.charAt(0)}」，剛才學過的單字喔。`
              : quiet
                ? `提示：想想剛才學的「${question.word.en}」是什麼意思。`
                : `提示：想想剛才學的「${question.word.en}」，也可以按播放再聽一次。`}
            {showAnswerHint && (
              <span className="mt-1 block font-black text-[var(--green-dark)]">
                答案就是發光的那個，點它就可以繼續 👇
              </span>
            )}
          </p>
        )}

        <div className="mt-5 grid grid-cols-2 gap-2.5">
          {visibleOptions.map((option) => {
            const isWrongPick = wrongPicks.has(option);
            const isAnswer = option === question.answer;
            const state = selected
              ? isAnswer
                ? "bg-[var(--green)] text-white shadow-[0_3px_0_var(--green-dark)]"
                : "bg-[var(--surface)] opacity-45 shadow-[0_3px_0_var(--border)]"
              : isWrongPick
                ? "anim-shake bg-[var(--surface)] opacity-40 shadow-[0_3px_0_var(--border)] line-through"
                : showAnswerHint && isAnswer
                  ? "anim-pulse-ring bg-[var(--surface)] shadow-[0_3px_0_var(--green)] ring-2 ring-[var(--green)]"
                  : "bg-[var(--surface)] shadow-[0_3px_0_var(--border)]";
            return (
              <div
                key={option}
                className={`flex items-center gap-1.5 ${option.length > 20 ? "col-span-2" : ""}`}
              >
              <button
                type="button"
                disabled={selected != null || isWrongPick}
                onClick={() => answer(option)}
                className={`flex min-h-12 flex-1 items-center gap-1.5 rounded-2xl px-3 py-2.5 text-left text-base font-bold transition ${state}`}
              >
                <span
                  className={
                    question.kind === "reverse" || question.kind === "blank"
                      ? "font-en flex-1"
                      : "flex-1"
                  }
                >
                  {option}
                </span>
                {selected != null && isAnswer && <Check size={20} strokeWidth={3} />}
              </button>
              {question.kind === "reverse" && (
                <SpeakButtons text={option} small />
              )}
              </div>
            );
          })}
        </div>
        {totalWrong > 0 && !selected && (
          <p className="mt-3 text-center text-xs font-semibold text-[var(--dim)]">
            題目已經自動變簡單了，慢慢來 🌱
          </p>
        )}
      </div>

      {selected != null && wrongPicks.size > 0 && (
        <>
        <div
          className="anim-pop mt-5 rounded-3xl bg-[#d7ffb8] p-4 text-[#2b5c00]"
          role="status"
        >
          <div className="mb-2">
            <MascotSay mood="cheer" size={46} text={cheerLine(index)} />
          </div>
          <p className="text-lg font-black">
            ✅ 對了！記住它就好。
          </p>
          <p className="mt-1 text-sm font-semibold">
            <span className="font-en font-bold">{question.word.en}</span> ={" "}
            {question.word.zh}
            <span className="font-en mt-0.5 block font-normal opacity-80">
              {question.word.example}
            </span>
          </p>
          <div className="mt-2">
            <SpeakButtons text={question.word.example} small />
          </div>
        </div>
        <StickyFooter scrollIntoView>
          <button
            type="button"
            onClick={continueNext}
            className="btn-game w-full rounded-full bg-[var(--green)] py-3.5 text-lg font-black text-white"
          >
            {index + 1 >= allQuestions.length ? "完成關卡 🎁" : "繼續 →"}
          </button>
        </StickyFooter>
        </>
      )}
    </div>
  );
}

// ---------------- matching game ----------------

interface MatchCard {
  id: string;
  pairId: string;
  text: string;
  isEn: boolean;
}

export function MatchGame({
  onExit,
  nextLabel,
  onNext,
  nextLockedByStars = false,
}: {
  onExit: () => void;
  nextLabel?: string | null;
  onNext?: (() => void) | null;
  nextLockedByStars?: boolean;
}) {
  const snapKey = "stage:match";
  interface MatchSnap {
    attemptKey: string;
    phase: "play" | "result";
    cards: MatchCard[];
    matched: string[];
    mistakes: number;
    elapsed: number;
    result: LevelResult | null;
    finishedAt?: number;
  }
  const [restored] = useState<MatchSnap | null>(() => {
    const snap = usableSnapshot(readSnapshot<MatchSnap>(snapKey));
    return snap && snap.cards?.length ? snap : null;
  });
  const [attemptKey, setAttemptKey] = useState(
    () => restored?.attemptKey ?? newAttemptKey("match"),
  );
  const [cards, setCards] = useState<MatchCard[]>(() => {
    if (restored) return restored.cards;
    const words = sample(ALL_WORDS, 4);
    return shuffle(
      words.flatMap((word) => [
        { id: `${word.en}-en`, pairId: word.en, text: word.en, isEn: true },
        { id: `${word.en}-zh`, pairId: word.en, text: word.zh, isEn: false },
      ]),
    );
  });
  const [picked, setPicked] = useState<string[]>([]);
  const [matched, setMatched] = useState<Set<string>>(
    () => new Set(restored?.matched ?? []),
  );
  const [mistakes, setMistakes] = useState(restored?.mistakes ?? 0);
  const [wrongPair, setWrongPair] = useState<string[]>([]);
  const [elapsed, setElapsed] = useState(restored?.elapsed ?? 0);
  const [result, setResult] = useState<LevelResult | null>(
    restored?.result ?? null,
  );
  const [finishedAt, setFinishedAt] = useState<number | undefined>(
    restored?.finishedAt,
  );
  const complete = useCompleteLevel();
  const finishedRef = useRef(false);
  const done = matched.size >= 4;

  useWriteSnapshot(snapKey, {
    attemptKey,
    phase: done ? "result" : "play",
    cards,
    matched: [...matched],
    mistakes,
    elapsed: Math.floor(elapsed),
    result,
    finishedAt,
  } satisfies MatchSnap);

  // Elapsed time pauses while the page is hidden/idle in the background.
  useEffect(() => {
    if (done) return;
    const timer = setInterval(() => {
      if (document.visibilityState === "visible") {
        setElapsed((e) => e + 0.5);
      }
    }, 500);
    return () => clearInterval(timer);
  }, [done]);

  function submitCompletion() {
    complete.mutate(
      {
        levelId: "match",
        score: Math.max(0, 6 - mistakes),
        total: 6,
        maxCombo: 4,
        isBoss: false,
        attemptKey,
      },
      { onSuccess: setResult },
    );
  }

  useEffect(() => {
    if (done && !result && !finishedRef.current) {
      finishedRef.current = true;
      setFinishedAt((prev) => prev ?? Date.now());
      playSound("win");
      buzz([40, 60, 80]);
      submitCompletion();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [done]);

  function restart() {
    setAttemptKey(newAttemptKey("match"));
    // Fresh words each replay, not the same four pairs again.
    const words = sampleAvoiding(
      ALL_WORDS,
      4,
      new Set(cards.filter((c) => c.isEn).map((c) => c.pairId)),
      (w) => w.en,
    );
    setCards(
      shuffle(
        words.flatMap((word) => [
          { id: `${word.en}-en`, pairId: word.en, text: word.en, isEn: true },
          { id: `${word.en}-zh`, pairId: word.en, text: word.zh, isEn: false },
        ]),
      ),
    );
    setPicked([]);
    setMatched(new Set());
    setMistakes(0);
    setWrongPair([]);
    setElapsed(0);
    setResult(null);
    setFinishedAt(undefined);
    finishedRef.current = false;
  }

  function exit() {
    if (done) clearSnapshot(snapKey);
    onExit();
  }

  function next() {
    clearSnapshot(snapKey);
    onNext?.();
  }

  function pick(card: MatchCard) {
    if (matched.has(card.pairId) || picked.includes(card.id) || wrongPair.length) {
      return;
    }
    playSound("click");
    if (card.isEn) speak(card.text);
    const next = [...picked, card.id];
    if (next.length < 2) {
      setPicked(next);
      return;
    }
    const first = cards.find((c) => c.id === next[0]);
    if (first && first.pairId === card.pairId) {
      setMatched((prev) => new Set(prev).add(card.pairId));
      setPicked([]);
      playSound("correct");
      buzz(25);
    } else {
      setMistakes((m) => m + 1);
      setWrongPair(next);
      setPicked([]);
      playSound("wrong");
      buzz(60);
      setTimeout(() => setWrongPair([]), 650);
    }
  }

  if (done) {
    return (
      <ResultPanel
        emoji="🃏"
        title="全部配對成功！"
        subtitle={`用時 ${Math.floor(elapsed)} 秒 · 失誤 ${mistakes} 次`}
        stars={result?.bestStars ?? result?.stars ?? 0}
        result={result}
        settleFailed={complete.isError && !result}
        onRetrySettle={submitCompletion}
      >
        <NextButtons
          result={result}
          nextLabel={nextLabel ?? null}
          onNext={onNext ? next : null}
          onRetry={restart}
          onExit={exit}
          retryLabel="🔁 再玩一局"
          nextLockedByStars={nextLockedByStars}
        />
      </ResultPanel>
    );
  }

  return (
    <div className="px-4 pb-16 pt-3">
      <div className="flex items-center gap-3">
        <button
          type="button"
          aria-label="離開配對遊戲"
          onClick={exit}
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[var(--surface)] text-[var(--dim)] shadow-sm"
        >
          <X size={20} />
        </button>
        <div className="min-w-0 flex-1">
          <h2 className="text-xl font-black">🃏 配對大作戰</h2>
          <p className="text-xs text-[var(--dim)]">點一張英文卡，再點它的中文意思</p>
        </div>
        <span className="flex shrink-0 items-center gap-1 rounded-full bg-[var(--surface)] px-3 py-1.5 font-bold shadow-sm">
          <Timer size={16} /> {Math.floor(elapsed)}s
        </span>
      </div>
      <p className="mt-3 text-sm font-bold text-[var(--dim)]">
        已配對 {matched.size}/4 · 失誤 {mistakes}
      </p>
      <div className="mt-3 grid grid-cols-2 gap-2.5">
        {cards.map((card) => {
          const isMatched = matched.has(card.pairId);
          const isPicked = picked.includes(card.id);
          const isWrong = wrongPair.includes(card.id);
          return (
            <button
              key={card.id}
              type="button"
              disabled={isMatched}
              aria-label={`卡片：${card.text}`}
              onClick={() => pick(card)}
              className={`flex min-h-24 items-center justify-center rounded-2xl px-2 py-3 text-center font-bold leading-tight transition ${
                isMatched
                  ? "scale-95 bg-[var(--green)] text-white opacity-60"
                  : isWrong
                    ? "anim-shake bg-[#ff4b4b] text-white shadow-[0_3px_0_#c92a2a]"
                    : isPicked
                      ? "scale-105 bg-[var(--gold)] text-[#7a5800] shadow-[0_3px_0_var(--gold-dark)]"
                      : "bg-[var(--surface)] shadow-[0_3px_0_var(--border)] active:scale-95"
              } ${card.isEn ? "font-en text-base" : "text-sm"}`}
            >
              {isMatched ? "✓" : card.text}
            </button>
          );
        })}
      </div>
    </div>
  );
}

// ---------------- speed game ----------------

export function SpeedGame({
  onExit,
  nextLabel,
  onNext,
  nextLockedByStars = false,
}: {
  onExit: () => void;
  nextLabel?: string | null;
  onNext?: (() => void) | null;
  nextLockedByStars?: boolean;
}) {
  const snapKey = "stage:speed";
  const learned = useQuery({
    queryKey: ["wordbook"],
    queryFn: () => api.getWordBook({}),
  });
  interface SpeedSnap {
    attemptKey: string;
    phase: "ready" | "play" | "result";
    question: Question | null;
    flash: "correct" | "wrong" | null;
    pickedOption: string | null;
    correctCount: number;
    attempted: number;
    combo: number;
    maxCombo: number;
    timeLeft: number;
    usedWords?: string[];
    result: LevelResult | null;
    finishedAt?: number;
  }
  const [restored] = useState<SpeedSnap | null>(() =>
    usableSnapshot(readSnapshot<SpeedSnap>(snapKey)),
  );
  const [attemptKey, setAttemptKey] = useState(
    () => restored?.attemptKey ?? newAttemptKey("speed"),
  );
  const [phase, setPhase] = useState<"ready" | "play" | "result">(
    restored?.phase ?? "ready",
  );
  const [question, setQuestion] = useState<Question | null>(
    restored?.question ?? null,
  );
  const [flash, setFlash] = useState<"correct" | "wrong" | null>(
    restored?.flash ?? null,
  );
  const [pickedOption, setPickedOption] = useState<string | null>(
    restored?.pickedOption ?? null,
  );
  const [correctCount, setCorrectCount] = useState(restored?.correctCount ?? 0);
  const [attempted, setAttempted] = useState(restored?.attempted ?? 0);
  const [combo, setCombo] = useState(restored?.combo ?? 0);
  const [maxCombo, setMaxCombo] = useState(restored?.maxCombo ?? 0);
  const [timeLeft, setTimeLeft] = useState(restored?.timeLeft ?? 90);
  const [result, setResult] = useState<LevelResult | null>(
    restored?.result ?? null,
  );
  const [finishedAt, setFinishedAt] = useState<number | undefined>(
    restored?.finishedAt,
  );
  const complete = useCompleteLevel();
  const finishedRef = useRef(false);
  // Words already asked this round (and last round's, avoided first on a
  // replay) so questions don't repeat back to back or round to round.
  const usedWordsRef = useRef<Set<string>>(new Set(restored?.usedWords ?? []));
  const prevRoundWordsRef = useRef<Set<string>>(new Set());
  const stateRef = useRef({ correctCount, maxCombo, attemptKey });
  stateRef.current = { correctCount, maxCombo, attemptKey };

  useWriteSnapshot(snapKey, {
    attemptKey,
    phase,
    question,
    flash,
    pickedOption,
    correctCount,
    attempted,
    combo,
    maxCombo,
    timeLeft,
    usedWords: [...usedWordsRef.current],
    result,
    finishedAt,
  } satisfies SpeedSnap);

  function nextQuestion() {
    const avoid = new Set([
      ...usedWordsRef.current,
      ...prevRoundWordsRef.current,
    ]);
    // Only quiz words the player has been taught (when there are enough).
    const known = learnedGameWords(learned.data?.words);
    const source = known.length >= 10 ? known : ALL_WORDS;
    const pool = source.filter((w) => !avoid.has(w.en));
    const rest = source.filter((w) => w.en !== question?.word.en);
    const word =
      pool[Math.floor(Math.random() * pool.length)] ??
      rest[Math.floor(Math.random() * rest.length)];
    if (!word) return;
    usedWordsRef.current.add(word.en);
    setQuestion(buildQuestion(word, Math.random() < 0.5 ? "meaning" : "reverse"));
    setFlash(null);
    setPickedOption(null);
  }

  function start() {
    prevRoundWordsRef.current = new Set(usedWordsRef.current);
    usedWordsRef.current = new Set();
    setAttemptKey(newAttemptKey("speed"));
    setCorrectCount(0);
    setAttempted(0);
    setCombo(0);
    setMaxCombo(0);
    setTimeLeft(90);
    setResult(null);
    setFinishedAt(undefined);
    finishedRef.current = false;
    setPhase("play");
    nextQuestion();
    playSound("click");
  }

  function submitCompletion() {
    const { correctCount: cc, maxCombo: mc, attemptKey: key } = stateRef.current;
    complete.mutate(
      {
        levelId: "speed",
        score: Math.min(cc, 10),
        total: 10,
        maxCombo: mc,
        isBoss: false,
        attemptKey: key,
      },
      { onSuccess: setResult },
    );
  }

  // Reloaded onto the result screen before settlement landed: resubmit.
  const resubmittedRef = useRef(false);
  useEffect(() => {
    if (phase === "result" && !result && !resubmittedRef.current) {
      resubmittedRef.current = true;
      finishedRef.current = true;
      submitCompletion();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Restored mid-flash (answered, next question pending): move on shortly
  // instead of leaving the answered question stuck on screen.
  useEffect(() => {
    if (phase === "play" && flash) {
      const t = setTimeout(nextQuestion, 600);
      return () => clearTimeout(t);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (phase !== "play") return;
    const timer = setInterval(() => {
      // Idle in the background (screen locked / app switched) pauses the
      // countdown: the round never ends while the player isn't looking.
      if (document.visibilityState !== "visible") return;
      setTimeLeft((t) => {
        const next = Math.round((t - 0.1) * 10) / 10;
        if (next <= 0) {
          clearInterval(timer);
          setPhase("result");
          setFinishedAt(Date.now());
          if (!finishedRef.current) {
            finishedRef.current = true;
            playSound("win");
            submitCompletion();
          }
          return 0;
        }
        return next;
      });
    }, 100);
    return () => clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase]);

  function exit() {
    if (phase === "result") clearSnapshot(snapKey);
    onExit();
  }

  function next() {
    clearSnapshot(snapKey);
    onNext?.();
  }

  function answer(option: string) {
    if (!question || flash) return;
    const correct = option === question.answer;
    setPickedOption(option);
    setAttempted((a) => a + 1);
    if (correct) {
      const nextCombo = combo + 1;
      setCombo(nextCombo);
      setMaxCombo((m) => Math.max(m, nextCombo));
      setCorrectCount((c) => c + 1);
      setFlash("correct");
      playSound("correct");
      buzz(20);
    } else {
      setCombo(0);
      setFlash("wrong");
      recordMistake({
        dedupeKey: `speed:${question.word.en}:${question.kind}`,
        stageId: "speed",
        kind: question.kind,
        prompt:
          question.kind === "reverse"
            ? `「${question.word.zh}」的英文是哪個？`
            : `「${question.word.en}」是什麼意思？`,
        correctAnswer: question.answer,
        wrongAnswer: option,
        detailZh: `${question.word.en} = ${question.word.zh}。${question.word.example}`,
        options: question.options,
      });
      playSound("wrong");
      buzz(60);
    }
    setTimeout(nextQuestion, correct ? 320 : 650);
  }

  if (phase === "ready") {
    return (
      <div className="px-4 pb-16 pt-10 text-center">
        <p className="anim-float text-7xl" aria-hidden>⚡</p>
        <h2 className="mt-3 text-3xl font-black">輕鬆挑戰</h2>
        <p className="mx-auto mt-2 max-w-sm text-sm leading-relaxed text-[var(--dim)]">
          90 秒慢慢答，不用緊張。
          <br />
          答對 9 題拿 3 星 ⭐⭐⭐，答錯不扣時間。
        </p>
        <div className="mx-auto mt-7 flex max-w-xs flex-col gap-3">
          <button
            type="button"
            onClick={start}
            disabled={learned.isPending}
            className="btn-game rounded-full bg-[var(--accent)] py-4 text-xl font-black text-white"
          >
            開始挑戰 ▶
          </button>
          <button
            type="button"
            onClick={exit}
            className="btn-game rounded-full bg-[var(--surface)] py-3.5 font-bold shadow-sm"
          >
            回冒險路線
          </button>
        </div>
      </div>
    );
  }

  if (phase === "result") {
    return (
      <ResultPanel
        emoji="⚡"
        title={`答對 ${correctCount} 題！`}
        subtitle={`共作答 ${attempted} 題 · 最高連擊 ${maxCombo} 🔥`}
        stars={result?.bestStars ?? result?.stars ?? 0}
        result={result}
        settleFailed={complete.isError && !result}
        onRetrySettle={submitCompletion}
      >
        <NextButtons
          result={result}
          nextLabel={nextLabel ?? null}
          onNext={onNext ? next : null}
          onRetry={start}
          onExit={exit}
          retryLabel="🔁 再挑戰一次"
          nextLockedByStars={nextLockedByStars}
        />
      </ResultPanel>
    );
  }

  if (!question) return null;
  return (
    <div className="px-4 pb-16 pt-3">
      <div className="flex items-center gap-3">
        <button
          type="button"
          aria-label="離開限時挑戰"
          onClick={exit}
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[var(--surface)] text-[var(--dim)] shadow-sm"
        >
          <X size={20} />
        </button>
        <div
          className="h-4 flex-1 overflow-hidden rounded-full bg-[var(--surface-alt)]"
          role="progressbar"
          aria-label="剩餘時間"
          aria-valuenow={Math.ceil(timeLeft)}
          aria-valuemax={90}
        >
          <div
            className={`h-full rounded-full transition-all duration-100 ${
              timeLeft <= 10 ? "bg-[#ff4b4b]" : "bg-[var(--accent)]"
            }`}
            style={{ width: `${(timeLeft / 90) * 100}%` }}
          />
        </div>
        <span
          className={`shrink-0 text-xl font-black tabular-nums ${
            timeLeft <= 10 ? "text-[#ff4b4b]" : ""
          }`}
        >
          {Math.ceil(timeLeft)}s
        </span>
      </div>

      <div className="mt-3 flex items-center justify-between font-bold">
        <span>
          ✅ {correctCount} 題
          {combo >= 2 && (
            <span className="anim-pop ml-2 inline-flex items-center gap-0.5 text-[var(--accent)]" key={combo}>
              <Flame size={17} className="fill-[var(--gold)]" /> {combo} 連擊
            </span>
          )}
        </span>
        <span className="text-sm text-[var(--dim)]">目標 9 題 ⭐⭐⭐</span>
      </div>

      <div
        key={`${attempted}-${question.word.en}`}
        className={`anim-pop mt-6 rounded-3xl p-6 text-center shadow-sm ${
          flash === "correct"
            ? "bg-[#d7ffb8]"
            : flash === "wrong"
              ? "anim-shake bg-[#ffdfe0]"
              : "bg-[var(--surface)]"
        }`}
      >
        <p className="text-sm font-bold text-[var(--dim)]">
          {question.kind === "meaning" ? "是什麼意思？" : "哪個英文是這個意思？"}
        </p>
        <p
          className={`mt-2 text-4xl font-black ${
            question.kind === "meaning" ? "font-en" : ""
          }`}
        >
          {question.kind === "meaning" ? question.word.en : question.word.zh}
        </p>
        {flash === "wrong" && (
          <p className="mt-2 font-bold text-[#7a1020]">
            正解：{question.answer}
          </p>
        )}
      </div>

      <div className="mt-4 grid grid-cols-2 gap-2.5">
        {question.options.map((option) => {
          const isPicked = pickedOption === option;
          const isAnswer = option === question.answer;
          const state =
            flash == null
              ? "bg-[var(--surface)] shadow-[0_3px_0_var(--border)]"
              : isAnswer
                ? "bg-[var(--green)] text-white shadow-[0_3px_0_var(--green-dark)]"
                : isPicked
                  ? "bg-[#ff4b4b] text-white shadow-[0_3px_0_#c92a2a]"
                  : "bg-[var(--surface)] opacity-45 shadow-[0_3px_0_var(--border)]";
          return (
            <button
              key={option}
              type="button"
              disabled={flash != null}
              onClick={() => answer(option)}
              className={`min-h-12 rounded-2xl px-3 py-2.5 text-left text-base font-bold transition ${option.length > 20 ? "col-span-2 " : ""}${state} ${
                question.kind === "reverse" ? "font-en" : ""
              }`}
            >
              {option}
            </button>
          );
        })}
      </div>
    </div>
  );
}

// ---------------- listen / travel / review stages ----------------

export interface StagePlayerProps {
  stage: Stage;
  onExit: () => void;
  nextLabel: string | null;
  onNext: (() => void) | null;
  /**
   * The next stage exists but stays locked until this stage's best result
   * reaches three stars. False for stages before the gate and when the
   * next stage was already unlocked earlier (never relocked).
   */
  nextLockedByStars?: boolean;
}

function hashKey(text: string): string {
  let h = 0;
  for (let i = 0; i < text.length; i++) h = (h * 31 + text.charCodeAt(i)) | 0;
  return String(h >>> 0);
}

function StageHeader({
  stage,
  onExit,
  combo,
  progress,
  total,
}: {
  stage: Stage;
  onExit: () => void;
  combo: number;
  progress: number;
  total: number;
}) {
  return (
    <>
      <div className="flex items-center gap-3">
        <button
          type="button"
          aria-label="離開關卡"
          onClick={onExit}
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[var(--surface)] text-[var(--dim)] shadow-sm"
        >
          <X size={20} />
        </button>
        <div
          className="h-4 flex-1 overflow-hidden rounded-full bg-[var(--surface-alt)]"
          role="progressbar"
          aria-label="關卡進度"
          aria-valuenow={progress}
          aria-valuemax={total}
        >
          <div
            className="h-full rounded-full bg-[var(--green)] transition-all duration-500"
            style={{ width: `${total ? (progress / total) * 100 : 0}%` }}
          />
        </div>
        <span className="shrink-0" aria-hidden>
          <Mascot mood="cheer" size={34} />
        </span>
      </div>
      <div className="mt-2 flex items-center justify-between text-sm font-bold">
        <span className="text-[var(--dim)]">
          {stage.emoji} {stage.titleZh} · {STAGE_KIND_LABEL[stage.kind]}
        </span>
        {combo >= 2 && (
          <span className="anim-pop flex items-center gap-0.5 text-[var(--accent)]" key={combo}>
            <Flame size={18} className="fill-[var(--gold)]" /> {combo} 連擊
          </span>
        )}
      </div>
    </>
  );
}

export function NextButtons({
  result,
  nextLabel,
  onNext,
  onRetry,
  onExit,
  retryLabel = "🔁 再玩一次",
  nextLockedByStars = false,
}: {
  result: LevelResult | null;
  nextLabel: string | null;
  onNext: (() => void) | null;
  onRetry: () => void;
  onExit: () => void;
  retryLabel?: string;
  nextLockedByStars?: boolean;
}) {
  // Best stars ever on this stage decide the gate, never one weaker replay.
  const bestStars = result?.bestStars ?? result?.stars ?? 0;
  const gateBlocked = nextLockedByStars && result != null && bestStars < 3;
  const gateCleared = nextLockedByStars && result != null && bestStars >= 3;
  // While settlement is in flight we don't know the stars yet, so the next
  // stage is only offered early when it was already unlocked (no gate).
  const showNext =
    nextLabel != null &&
    onNext != null &&
    (!nextLockedByStars || gateCleared);
  return (
    <>
      {gateBlocked && (
        <p
          className="rounded-2xl bg-[var(--surface)] p-3 text-sm font-bold leading-relaxed shadow-sm"
          role="status"
        >
          🔒 還差 {3 - bestStars} 顆星：這一關拿到 ⭐⭐⭐ 三星，下一關「
          {nextLabel}」才會解鎖。
          <span className="block text-xs font-semibold text-[var(--dim)]">
            最多錯 1 題就是三星。重玩題目會換一組，不會一模一樣。
          </span>
        </p>
      )}
      {gateCleared && (
        <p
          className="rounded-2xl bg-[var(--surface)] p-3 text-sm font-black shadow-sm"
          role="status"
        >
          ⭐⭐⭐ 三星達成，下一關解鎖了！
        </p>
      )}
      {showNext && (
        <button
          type="button"
          onClick={onNext}
          className="btn-game rounded-full bg-[var(--green)] py-3.5 text-lg font-black text-white"
        >
          繼續下一關：{nextLabel} →
        </button>
      )}
      <button
        type="button"
        onClick={onRetry}
        className={
          gateBlocked
            ? "btn-game rounded-full bg-[var(--green)] py-3.5 text-lg font-black text-white"
            : "btn-game rounded-full bg-[var(--surface)] py-3.5 font-bold shadow-sm"
        }
      >
        {gateBlocked ? `🔁 重玩衝三星（還差 ${3 - bestStars} 星）` : retryLabel}
      </button>
      <button
        type="button"
        onClick={onExit}
        className="btn-game rounded-full bg-[var(--surface)] py-3.5 font-bold shadow-sm"
      >
        回冒險路線
      </button>
    </>
  );
}

/** Quiet-mode shadowing: tap the shuffled words back into the sentence. */
function QuietShadow({ en, onDone }: { en: string; onDone?: () => void }) {
  const words = useMemo(() => en.split(/\s+/).filter(Boolean), [en]);
  const persistKey = `quiet-shadow:${en}`;
  const [restored] = useState(() =>
    readSnapshot<{ order: number[]; picked: number[] }>(persistKey),
  );
  const [order] = useState(() =>
    restored?.order?.length === words.length
      ? restored.order
      : shuffle(words.map((_, i) => i)),
  );
  const [picked, setPicked] = useState<number[]>(
    // A finished sentence starts over next time instead of showing as done.
    restored && restored.picked.length < words.length ? restored.picked : [],
  );
  const [wrongTap, setWrongTap] = useState<number | null>(null);
  const done = picked.length === words.length;

  useWriteSnapshot(persistKey, { order, picked });

  // Sentence rebuilt: let the stage move on by itself, no continue tap.
  const onDoneRef = useRef(onDone);
  onDoneRef.current = onDone;
  useEffect(() => {
    if (done) onDoneRef.current?.();
  }, [done]);

  function tap(idx: number) {
    if (done || picked.includes(idx)) return;
    if (words[idx] === words[picked.length]) {
      setPicked((prev) => [...prev, idx]);
      setWrongTap(null);
      buzz(15);
    } else {
      setWrongTap(idx);
      buzz(40);
    }
  }

  return (
    <div className="mt-3 rounded-2xl bg-white/60 p-3">
      <p className="text-sm font-black">
        {done ? "✅ 拼對了！這句你會了" : "🤫 不用開口：點單字，把句子拼回來"}
      </p>
      <p className="font-en mt-1.5 min-h-7 text-lg font-bold" aria-live="polite">
        {picked.map((i) => words[i]).join(" ") || "…"}
      </p>
      {!done && (
        <div className="mt-2 flex flex-wrap gap-1.5">
          {order.map((idx) => (
            <button
              key={idx}
              type="button"
              disabled={picked.includes(idx)}
              onClick={() => tap(idx)}
              className={`font-en rounded-full px-3 py-1.5 font-bold shadow-sm ${
                picked.includes(idx)
                  ? "bg-[var(--surface-alt)] opacity-35"
                  : wrongTap === idx
                    ? "anim-shake bg-[#ffd7d7]"
                    : "bg-white"
              }`}
            >
              {words[idx]}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export function ListenStage({ stage, onExit, nextLabel, onNext, nextLockedByStars = false }: StagePlayerProps) {
  const queryClient = useQueryClient();
  const game = useGame();
  const [quiet] = useQuietMode();
  const tier = game.data?.placementTier ?? 1;
  const phrases =
    stage.listenPhrases ??
    SHORT_LISTEN[stage.travelCategoryId ?? "basic"] ??
    SHORT_LISTEN["basic"] ??
    [];
  type ListenQuestion = {
    phrase: { en: string; zh: string };
    kind: "meaning" | "reverse";
    options: string[];
    answer: string;
  };
  function buildListenQuestions(
    prev: ListenQuestion[] = [],
  ): ListenQuestion[] {
    const allZh = [
      ...phrases.map((p) => p.zh),
      ...Object.values(SHORT_LISTEN).flatMap((list) => list.map((p) => p.zh)),
    ];
    const allEn = [
      ...phrases.map((p) => p.en),
      ...Object.values(SHORT_LISTEN).flatMap((list) => list.map((p) => p.en)),
    ];
    const prevByEn = new Map(prev.map((q) => [q.phrase.en, q]));
    const picked = sampleAvoiding(
      phrases,
      Math.min(4, phrases.length),
      new Set(prev.map((q) => q.phrase.en)),
      (p) => p.en,
    );
    // Alternate ask direction; a phrase heard again is asked the other way.
    const kinds = shuffle(["meaning", "reverse", "meaning", "reverse"] as const);
    return picked.map((phrase, i) => {
      const prevQ = prevByEn.get(phrase.en);
      let kind: "meaning" | "reverse" = kinds[i] ?? "meaning";
      if (prevQ && prevQ.kind === kind) {
        kind = kind === "meaning" ? "reverse" : "meaning";
      }
      const answer = kind === "meaning" ? phrase.zh : phrase.en;
      return {
        phrase,
        kind,
        answer,
        options: shuffleOptions(
          [
            answer,
            ...pickDistractors(
              kind === "meaning" ? allZh : allEn,
              answer,
              3,
              prevQ?.options,
            ),
          ],
          prevQ?.options,
        ),
      };
    });
  }
  const snapKey = `stage:${stage.id}`;
  interface ListenSnap {
    attemptKey: string;
    phase: "learn" | "play" | "result";
    index: number;
    score: number;
    combo: number;
    maxCombo: number;
    easyMode: boolean;
    questions: ListenQuestion[];
    reviewQueue: ListenQuestion[];
    selected: string | null;
    wrongPicks: string[];
    result: LevelResult | null;
    finishedAt?: number;
  }
  const [restored] = useState<ListenSnap | null>(() => {
    const snap = usableSnapshot(readSnapshot<ListenSnap>(snapKey));
    return snap && snap.questions?.length ? snap : null;
  });
  const [attemptKey, setAttemptKey] = useState(
    () => restored?.attemptKey ?? newAttemptKey(stage.id),
  );
  const [questions, setQuestions] = useState<ListenQuestion[]>(() =>
    (restored?.questions ?? buildListenQuestions()).map((q) => ({
      ...q,
      kind: q.kind ?? "meaning",
      answer: q.answer ?? q.phrase.zh,
    })),
  );
  const [phase, setPhase] = useState<"learn" | "play" | "result">(
    restored?.phase ?? "learn",
  );
  const [index, setIndex] = useState(restored?.index ?? 0);
  const [selected, setSelected] = useState<string | null>(
    restored?.selected ?? null,
  );
  const [wrongPicks, setWrongPicks] = useState<Set<string>>(
    () => new Set(restored?.wrongPicks ?? []),
  );
  const [easyMode, setEasyMode] = useState(restored?.easyMode ?? tier <= 1);
  const [combo, setCombo] = useState(restored?.combo ?? 0);
  const [maxCombo, setMaxCombo] = useState(restored?.maxCombo ?? 0);
  const [score, setScore] = useState(restored?.score ?? 0);
  const [result, setResult] = useState<LevelResult | null>(
    restored?.result ?? null,
  );
  const [finishedAt, setFinishedAt] = useState<number | undefined>(
    restored?.finishedAt,
  );
  const complete = useCompleteLevel();
  const finishedRef = useRef(false);
  // Speaking passed / quiet sentence rebuilt: move on without a continue tap.
  const [speakingPassed, setSpeakingPassed] = useState(false);
  const [shadowDone, setShadowDone] = useState(false);
  const [reviewQueue, setReviewQueue] = useState<ListenQuestion[]>(() =>
    (restored?.reviewQueue ?? []).map((q) => ({
      ...q,
      kind: q.kind ?? "meaning",
      answer: q.answer ?? q.phrase.zh,
    })),
  );

  useWriteSnapshot(snapKey, {
    attemptKey,
    phase,
    index,
    score,
    combo,
    maxCombo,
    easyMode,
    questions,
    reviewQueue,
    selected,
    wrongPicks: [...wrongPicks],
    result,
    finishedAt,
  } satisfies ListenSnap);
  const allQuestions = [...questions, ...reviewQueue];
  const question = allQuestions[index];
  const total = questions.length;
  const isReview = index >= total;

  useEffect(() => {
    if (phase === "play" && question && !selected) {
      const t = setTimeout(() => speak(question.phrase.en, 0.85), 400);
      return () => clearTimeout(t);
    }
  }, [index, phase, question, selected]);

  function restart() {
    setAttemptKey(newAttemptKey(stage.id));
    setQuestions(buildListenQuestions(questions));
    setPhase("learn");
    setIndex(0);
    setSelected(null);
    setWrongPicks(new Set());
    setEasyMode(tier <= 1);
    setCombo(0);
    setMaxCombo(0);
    setScore(0);
    setReviewQueue([]);
    setResult(null);
    setFinishedAt(undefined);
    setSpeakingPassed(false);
    setShadowDone(false);
    finishedRef.current = false;
  }

  function submitCompletion() {
    complete.mutate(
      { levelId: stage.id, score, total, maxCombo, isBoss: false, attemptKey },
      {
        onSuccess: (res) => {
          setResult(res);
          playSound("win");
        },
      },
    );
  }

  const resubmittedRef = useRef(false);
  useEffect(() => {
    if (phase === "result" && !result && !resubmittedRef.current) {
      resubmittedRef.current = true;
      finishedRef.current = true;
      submitCompletion();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function exit() {
    if (phase === "result") clearSnapshot(snapKey);
    onExit();
  }

  function next() {
    clearSnapshot(snapKey);
    onNext?.();
  }

  function answer(option: string) {
    if (selected || !question || wrongPicks.has(option)) return;
    if (option !== question.answer) {
      if (wrongPicks.size === 0) {
        saveMistake(question.phrase.en, question.phrase.zh);
        recordMistake({
          dedupeKey: `listen:${stage.id}:${question.phrase.en}:${question.kind}`,
          stageId: stage.id,
          kind: "listen",
          prompt:
            question.kind === "reverse"
              ? `「${question.phrase.zh}」用英文怎麼說？`
              : `「${question.phrase.en}」是什麼意思？`,
          correctAnswer: question.answer,
          wrongAnswer: option,
          detailZh: `${question.phrase.en} = ${question.phrase.zh}`,
          options: question.options,
        });
      }
      setWrongPicks((prev) => new Set(prev).add(option));
      setCombo(0);
      setEasyMode(true);
      playSound("wrong");
      buzz(40);
      return;
    }
    setSelected(option);
    if (wrongPicks.size > 0 && index < total)
      setReviewQueue((prev) => [...prev, question]);
    const firstTry = wrongPicks.size === 0;
    if (firstTry) {
      const nextCombo = combo + 1;
      setCombo(nextCombo);
      setMaxCombo((m) => Math.max(m, nextCombo));
      if (!isReview) setScore((s) => s + 1);
    }
    playSound("correct");
    buzz(25);
    api
      .awardXp({ kind: "listening", eventKey: hashKey(question.phrase.en) })
      .then((data) => {
        queryClient.invalidateQueries({ queryKey: ["game"] });
        if (data.xpAwarded > 0)
          showReward(
            data.xpAwarded,
            isQuietMode() ? "看懂了" : "聽力答對",
          );
      })
      .catch(() => {});
  }

  function continueNext() {
    if (index + 1 >= allQuestions.length) {
      setPhase("result");
      setFinishedAt(Date.now());
      if (!finishedRef.current) {
        finishedRef.current = true;
        submitCompletion();
      }
      return;
    }
    setIndex((i) => i + 1);
    setSelected(null);
    setWrongPicks(new Set());
    setSpeakingPassed(false);
    setShadowDone(false);
  }

  // Right on the first try: straight to the next question. After a wrong
  // pick the player repeats the sentence; passing that moves on too.
  useAutoAdvance(
    phase === "play" &&
      selected != null &&
      (wrongPicks.size === 0 || speakingPassed || shadowDone),
    continueNext,
    speakingPassed ? AUTO_NEXT_SPOKEN_MS : undefined,
  );

  if (phase === "learn") {
    return (
      <LearnCards
        cards={phrases.map((p) => ({ en: p.en, zh: p.zh }))}
        title={quiet ? "先看這幾句" : "先聽聽這幾句"}
        onDone={() => setPhase("play")}
        onExit={exit}
        persistKey={`learn:${stage.id}`}
      />
    );
  }

  if (phase === "result") {
    return (
      <ResultPanel
        emoji={quiet ? "👀" : "🎧"}
        title={quiet ? "看懂了，通過！" : "聽力關通過！"}
        subtitle={`${stage.titleZh} · 第一次就答對 ${score}/${total} 句`}
        stars={result?.bestStars ?? result?.stars ?? 0}
        result={result}
        settleFailed={complete.isError && !result}
        onRetrySettle={submitCompletion}
      >
        <NextButtons result={result} nextLabel={nextLabel} onNext={onNext ? next : null} onRetry={restart} onExit={exit} nextLockedByStars={nextLockedByStars} />
      </ResultPanel>
    );
  }
  if (!question) return null;
  const visibleOptions = easyMode
    ? [
        question.answer,
        ...question.options.filter((o) => o !== question.answer).slice(0, 2),
      ].sort(
        (a, b) => question.options.indexOf(a) - question.options.indexOf(b),
      )
    : question.options;
  const showAnswerHint = wrongPicks.size >= 2;

  return (
    <div className="px-4 pb-16 pt-3">
      <StageHeader stage={stage} onExit={exit} combo={combo} progress={index} total={allQuestions.length} />
      <div key={index} className="anim-pop mt-5">
        <p className="text-sm font-bold text-[var(--dim)]">
          第 {index + 1}/{allQuestions.length} 句{isReview ? " · 🔁 複習題" : ""} ·{" "}
          {question.kind === "reverse"
            ? quiet
              ? "🤫 安靜模式：這句中文用英文怎麼說？"
              : "聽聽看，選出你聽到的英文"
            : quiet
              ? "🤫 安靜模式：看這句英文，是什麼意思？（獎勵和任務一樣算）"
              : "聽聽看，這句話是什麼意思？"}
        </p>
        {question.kind === "reverse" && (
          <p className="mt-2 text-2xl font-black leading-snug">
            {question.phrase.zh}
          </p>
        )}
        {quiet && question.kind === "meaning" ? (
          <div className="mt-3 rounded-3xl bg-[var(--surface)] p-5 shadow-sm">
            <TappableSentence
              text={question.phrase.en}
              className="block text-3xl font-black leading-snug"
            />
            <p className="mt-2 text-xs font-semibold text-[var(--dim)]">
              不懂的單詞點一下看中文，不扣分；想聽讀法點喇叭（安靜模式點了才播放）
            </p>
            <div className="mt-2">
              <SpeakButtons text={question.phrase.en} />
            </div>
          </div>
        ) : quiet ? null : (
          <div className="mt-3 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => speak(question.phrase.en, 0.9, true)}
              className="btn-game flex items-center gap-2 rounded-full bg-[var(--blue)] px-6 py-3.5 text-lg font-black text-white"
            >
              <Volume2 size={22} /> 播放句子
            </button>
            <button
              type="button"
              onClick={() => speak(question.phrase.en, 0.6, true)}
              className="btn-game rounded-full bg-[var(--surface)] px-5 py-3.5 font-bold shadow-sm"
            >
              🐢 慢速
            </button>
          </div>
        )}
        {wrongPicks.size > 0 && !selected && (
          <p className="anim-pop mt-3 rounded-2xl bg-[var(--surface-alt)] p-3 text-sm font-semibold" role="status">
            💡 沒關係，{quiet ? "再看一次" : "再聽一次"}、再試一次！
            {showAnswerHint && (
              <span className="mt-1 block font-black text-[var(--green-dark)]">
                答案就是發光的那個，點它就可以繼續 👇
              </span>
            )}
          </p>
        )}
        <div className="mt-5 grid grid-cols-2 gap-2.5">
          {visibleOptions.map((option) => {
            const isWrongPick = wrongPicks.has(option);
            const isAnswer = option === question.answer;
            const state = selected
              ? isAnswer
                ? "bg-[var(--green)] text-white shadow-[0_3px_0_var(--green-dark)]"
                : "bg-[var(--surface)] opacity-45 shadow-[0_3px_0_var(--border)]"
              : isWrongPick
                ? "anim-shake bg-[var(--surface)] opacity-40 shadow-[0_3px_0_var(--border)] line-through"
                : showAnswerHint && isAnswer
                  ? "anim-pulse-ring bg-[var(--surface)] shadow-[0_3px_0_var(--green)] ring-2 ring-[var(--green)]"
                  : "bg-[var(--surface)] shadow-[0_3px_0_var(--border)]";
            return (
              <div
                key={option}
                className={`flex items-center gap-1.5 ${option.length > 20 ? "col-span-2" : ""}`}
              >
              <button
                type="button"
                disabled={selected != null || isWrongPick}
                onClick={() => answer(option)}
                className={`flex min-h-12 flex-1 items-center gap-1.5 rounded-2xl px-3 py-2.5 text-left text-base font-bold transition ${state}`}
              >
                <span className={question.kind === "reverse" ? "font-en flex-1" : "flex-1"}>{option}</span>
                {selected != null && isAnswer && <Check size={20} strokeWidth={3} />}
              </button>
              {question.kind === "reverse" && (
                <SpeakButtons text={option} small />
              )}
              </div>
            );
          })}
        </div>
      </div>

      {selected != null && wrongPicks.size > 0 && (
        <>
          {quiet ? (
            <div className="mt-5 rounded-3xl bg-[#d7ffb8] p-4 text-[#2b5c00]">
              <QuietShadow
                key={`${index}-${question.phrase.en}`}
                en={question.phrase.en}
                onDone={() => setShadowDone(true)}
              />
            </div>
          ) : (
            <SpeakingPractice
              key={`${index}-${question.phrase.en}`}
              target={question.phrase.en}
              onPass={() => setSpeakingPassed(true)}
              onRetry={() => setSpeakingPassed(false)}
            />
          )}
          <div
            className="anim-pop mt-5 rounded-3xl bg-[#d7ffb8] p-4 text-[#2b5c00]"
            role="status"
          >
            <div className="mb-2">
              <MascotSay mood="cheer" size={46} text={cheerLine(index)} />
            </div>
            <p className="text-lg font-black">
              ✅ 對了！記住它就好。
            </p>
            <p className="font-en mt-1 text-lg font-bold">{question.phrase.en}</p>
            <p className="text-sm font-semibold opacity-85">{question.phrase.zh}</p>
            <div className="mt-2">
              <SpeakButtons text={question.phrase.en} small />
            </div>
          </div>
          <StickyFooter scrollIntoView>
            <button
              type="button"
              onClick={continueNext}
              className="btn-game w-full rounded-full bg-[var(--green)] py-3.5 text-lg font-black text-white"
            >
              {index + 1 >= allQuestions.length ? "完成關卡 🎁" : "繼續 →"}
            </button>
          </StickyFooter>
        </>
      )}
    </div>
  );
}

export function TravelStage({ stage, onExit, nextLabel, onNext, nextLockedByStars = false }: StagePlayerProps) {
  const queryClient = useQueryClient();
  const category =
    TRAVEL.find((c) => c.id === stage.travelCategoryId) ?? TRAVEL[0];
  const phrases = stage.travelPhrases ?? category?.phrases ?? [];
  type TravelQuestion = {
    phrase: { en: string; zh: string };
    kind: "meaning" | "reverse";
    options: string[];
    answer: string;
  };
  function buildTravelQuiz(prev: TravelQuestion[] = []): TravelQuestion[] {
    const allZh = [
      ...phrases.map((p) => p.zh),
      ...TRAVEL.flatMap((c) => c.phrases.map((p) => p.zh)),
    ];
    const allEn = [
      ...phrases.map((p) => p.en),
      ...TRAVEL.flatMap((c) => c.phrases.map((p) => p.en)),
    ];
    const prevByEn = new Map(prev.map((q) => [q.phrase.en, q]));
    const picked = sampleAvoiding(
      phrases,
      Math.min(4, phrases.length),
      new Set(prev.map((q) => q.phrase.en)),
      (p) => p.en,
    );
    const kinds = shuffle(["meaning", "reverse", "meaning", "reverse"] as const);
    return picked.map((phrase, i) => {
      const prevQ = prevByEn.get(phrase.en);
      let kind: "meaning" | "reverse" = kinds[i] ?? "meaning";
      if (prevQ && prevQ.kind === kind) {
        kind = kind === "meaning" ? "reverse" : "meaning";
      }
      const answer = kind === "meaning" ? phrase.zh : phrase.en;
      return {
        phrase,
        kind,
        answer,
        options: shuffleOptions(
          [
            answer,
            ...pickDistractors(
              kind === "meaning" ? allZh : allEn,
              answer,
              3,
              prevQ?.options,
            ),
          ],
          prevQ?.options,
        ),
      };
    });
  }
  const snapKey = `stage:${stage.id}`;
  interface TravelSnap {
    attemptKey: string;
    phase: "learn" | "quiz" | "result";
    index: number;
    score: number;
    combo: number;
    maxCombo: number;
    quiz: TravelQuestion[];
    reviewQueue: TravelQuestion[];
    collected: string[];
    saved: string[];
    selected: string | null;
    wrongPicks: string[];
    result: LevelResult | null;
    finishedAt?: number;
  }
  const [restored] = useState<TravelSnap | null>(() => {
    const snap = usableSnapshot(readSnapshot<TravelSnap>(snapKey));
    return snap && snap.quiz?.length ? snap : null;
  });
  const [attemptKey, setAttemptKey] = useState(
    () => restored?.attemptKey ?? newAttemptKey(stage.id),
  );
  const [collected, setCollected] = useState<Set<string>>(
    () => new Set(restored?.collected ?? []),
  );
  const [saved, setSaved] = useState<Set<string>>(
    () => new Set(restored?.saved ?? []),
  );
  const [phase, setPhase] = useState<"learn" | "quiz" | "result">(
    restored?.phase ?? "learn",
  );
  const [wrongPicks, setWrongPicks] = useState<Set<string>>(
    () => new Set(restored?.wrongPicks ?? []),
  );
  const [quiz, setQuiz] = useState<TravelQuestion[]>(() =>
    (restored?.quiz ?? buildTravelQuiz()).map((q) => ({
      ...q,
      kind: q.kind ?? "meaning",
      answer: q.answer ?? q.phrase.zh,
    })),
  );
  const [index, setIndex] = useState(restored?.index ?? 0);
  const [selected, setSelected] = useState<string | null>(
    restored?.selected ?? null,
  );
  const [combo, setCombo] = useState(restored?.combo ?? 0);
  const [maxCombo, setMaxCombo] = useState(restored?.maxCombo ?? 0);
  const [score, setScore] = useState(restored?.score ?? 0);
  const [result, setResult] = useState<LevelResult | null>(
    restored?.result ?? null,
  );
  const [finishedAt, setFinishedAt] = useState<number | undefined>(
    restored?.finishedAt,
  );
  const complete = useCompleteLevel();
  const finishedRef = useRef(false);
  // Speaking passed: move on without a continue tap.
  const [speakingPassed, setSpeakingPassed] = useState(false);
  const [reviewQueue, setReviewQueue] = useState<TravelQuestion[]>(() =>
    (restored?.reviewQueue ?? []).map((q) => ({
      ...q,
      kind: q.kind ?? "meaning",
      answer: q.answer ?? q.phrase.zh,
    })),
  );

  useWriteSnapshot(snapKey, {
    attemptKey,
    phase,
    index,
    score,
    combo,
    maxCombo,
    quiz,
    reviewQueue,
    collected: [...collected],
    saved: [...saved],
    selected,
    wrongPicks: [...wrongPicks],
    result,
    finishedAt,
  } satisfies TravelSnap);
  const allQuestions = [...quiz, ...reviewQueue];
  const question = allQuestions[index];
  const total = quiz.length;
  const isReview = index >= total;

  function restart() {
    setAttemptKey(newAttemptKey(stage.id));
    setQuiz(buildTravelQuiz(quiz));
    setReviewQueue([]);
    setCollected(new Set());
    setPhase("learn");
    setIndex(0);
    setSelected(null);
    setWrongPicks(new Set());
    setCombo(0);
    setMaxCombo(0);
    setScore(0);
    setResult(null);
    setFinishedAt(undefined);
    setSpeakingPassed(false);
    finishedRef.current = false;
  }

  function submitCompletion() {
    complete.mutate(
      { levelId: stage.id, score, total, maxCombo, isBoss: false, attemptKey },
      {
        onSuccess: (res) => {
          setResult(res);
          if (res.stars >= 1) playSound("win");
        },
      },
    );
  }

  const resubmittedRef = useRef(false);
  useEffect(() => {
    if (phase === "result" && !result && !resubmittedRef.current) {
      resubmittedRef.current = true;
      finishedRef.current = true;
      submitCompletion();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function exit() {
    if (phase === "result") clearSnapshot(snapKey);
    onExit();
  }

  function next() {
    clearSnapshot(snapKey);
    onNext?.();
  }

  function collect(en: string) {
    speak(en, 0.95);
    if (collected.has(en)) return;
    setCollected((prev) => new Set(prev).add(en));
    playSound("coin");
    api
      .awardXp({ kind: "travel", eventKey: hashKey(en) })
      .then((data) => {
        queryClient.invalidateQueries({ queryKey: ["game"] });
        if (data.xpAwarded > 0)
          showReward(data.xpAwarded, "收集句子");
      })
      .catch(() => {});
  }

  function savePhrase(en: string, zh: string) {
    api
      .addVocab({ word: en, meaningZh: zh, exampleEn: en, exampleZh: zh, source: "travel" })
      .then(() => {
        setSaved((prev) => new Set(prev).add(en));
        queryClient.invalidateQueries({ queryKey: ["vocab"] });
        queryClient.invalidateQueries({ queryKey: ["home"] });
        showReward(0, "已收藏到單字本 📖");
      })
      .catch(() => showReward(0, "收藏失敗，再試一次"));
  }

  function answer(option: string) {
    if (selected || !question || wrongPicks.has(option)) return;
    if (option !== question.answer) {
      if (wrongPicks.size === 0) {
        recordMistake({
          dedupeKey: `travel:${stage.id}:${question.phrase.en}:${question.kind}`,
          stageId: stage.id,
          kind: "travel",
          prompt:
            question.kind === "reverse"
              ? `「${question.phrase.zh}」用英文怎麼說？`
              : `「${question.phrase.en}」是什麼意思？`,
          correctAnswer: question.answer,
          wrongAnswer: option,
          detailZh: `${question.phrase.en} = ${question.phrase.zh}`,
          options: question.options,
        });
      }
      setWrongPicks((prev) => new Set(prev).add(option));
      setCombo(0);
      playSound("wrong");
      buzz(40);
      return;
    }
    setSelected(option);
    if (wrongPicks.size > 0 && index < total)
      setReviewQueue((prev) => [...prev, question]);
    speak(question.phrase.en, 0.95);
    if (wrongPicks.size === 0) {
      const nextCombo = combo + 1;
      setCombo(nextCombo);
      setMaxCombo((m) => Math.max(m, nextCombo));
      if (!isReview) setScore((s) => s + 1);
    }
    playSound("correct");
    buzz(25);
  }

  function continueNext() {
    if (index + 1 >= allQuestions.length) {
      setPhase("result");
      setFinishedAt(Date.now());
      if (!finishedRef.current) {
        finishedRef.current = true;
        submitCompletion();
      }
      return;
    }
    setIndex((i) => i + 1);
    setSelected(null);
    setWrongPicks(new Set());
    setSpeakingPassed(false);
  }

  // Right on the first try: straight to the next question. After a wrong
  // pick the player repeats the phrase; passing that moves on too.
  useAutoAdvance(
    phase === "quiz" &&
      selected != null &&
      (wrongPicks.size === 0 || speakingPassed),
    continueNext,
    speakingPassed ? AUTO_NEXT_SPOKEN_MS : undefined,
  );

  if (phase === "learn") {
    return (
      <LearnCards
        cards={phrases.map((p) => ({ en: p.en, zh: p.zh }))}
        title="先認識這幾句旅遊英文"
        onDone={() => setPhase("quiz")}
        onExit={exit}
        onCardSeen={(card) => collect(card.en)}
        persistKey={`learn:${stage.id}`}
      />
    );
  }

  if (phase === "result") {
    return (
      <ResultPanel
        emoji="✈️"
        title="旅遊句關通過！"
        subtitle={`${stage.titleZh} · 測驗答對 ${score}/${total} 題`}
        stars={result?.bestStars ?? result?.stars ?? 0}
        result={result}
        settleFailed={complete.isError && !result}
        onRetrySettle={submitCompletion}
      >
        <NextButtons result={result} nextLabel={nextLabel} onNext={onNext ? next : null} onRetry={restart} onExit={exit} nextLockedByStars={nextLockedByStars} />
      </ResultPanel>
    );
  }

  if (!question) return null;
  return (
    <div className="px-4 pb-16 pt-3">
      <StageHeader stage={stage} onExit={exit} combo={combo} progress={index} total={allQuestions.length} />
      <div key={index} className="anim-pop mt-5">
        <p className="text-sm font-bold text-[var(--dim)]">
          小測驗第 {index + 1}/{allQuestions.length} 題{isReview ? " · 🔁 複習題" : ""} ·{" "}
          {question.kind === "reverse"
            ? "這句中文用英文怎麼說？"
            : "這句話是什麼意思？"}
        </p>
        {question.kind === "reverse" ? (
          <p className="mt-2 text-2xl font-black leading-snug">
            {question.phrase.zh}
          </p>
        ) : (
          <div className="mt-2 flex items-start gap-2">
            <TappableSentence text={question.phrase.en} className="flex-1 text-2xl font-black leading-snug" />
            <SpeakButtons text={question.phrase.en} small />
          </div>
        )}
        {wrongPicks.size > 0 && !selected && (
          <p className="anim-pop mt-3 rounded-2xl bg-[var(--surface-alt)] p-3 text-sm font-semibold" role="status">
            💡 沒關係，剛才收集過這句，再想想看！
            {wrongPicks.size >= 2 && (
              <span className="mt-1 block font-black text-[var(--green-dark)]">
                答案就是發光的那個，點它就可以繼續 👇
              </span>
            )}
          </p>
        )}
        <div className="mt-5 grid grid-cols-2 gap-2.5">
          {question.options.map((option) => {
            const isWrongPick = wrongPicks.has(option);
            const isAnswer = option === question.answer;
            const state = selected
              ? isAnswer
                ? "bg-[var(--green)] text-white shadow-[0_3px_0_var(--green-dark)]"
                : "bg-[var(--surface)] opacity-45 shadow-[0_3px_0_var(--border)]"
              : isWrongPick
                ? "anim-shake bg-[var(--surface)] opacity-40 shadow-[0_3px_0_var(--border)] line-through"
                : wrongPicks.size >= 2 && isAnswer
                  ? "anim-pulse-ring bg-[var(--surface)] shadow-[0_3px_0_var(--green)] ring-2 ring-[var(--green)]"
                  : "bg-[var(--surface)] shadow-[0_3px_0_var(--border)]";
            return (
              <div
                key={option}
                className={`flex items-center gap-1.5 ${option.length > 20 ? "col-span-2" : ""}`}
              >
              <button
                type="button"
                disabled={selected != null || isWrongPick}
                onClick={() => answer(option)}
                className={`flex min-h-12 flex-1 items-center gap-1.5 rounded-2xl px-3 py-2.5 text-left text-base font-bold transition ${state}`}
              >
                <span className="flex-1">{option}</span>
                {selected != null && isAnswer && <Check size={20} strokeWidth={3} />}
              </button>
              {question.kind === "reverse" && (
                <SpeakButtons text={option} small />
              )}
              </div>
            );
          })}
        </div>
      </div>
      {selected != null && wrongPicks.size > 0 && (
        <>
          <SpeakingPractice
            key={`${index}-${question.phrase.en}`}
            target={question.phrase.en}
            onPass={() => setSpeakingPassed(true)}
            onRetry={() => setSpeakingPassed(false)}
          />
          <div
            className="anim-pop mt-5 rounded-3xl bg-[#d7ffb8] p-4 text-[#2b5c00]"
            role="status"
          >
            <div className="mb-2">
              <MascotSay mood="cheer" size={46} text={cheerLine(index)} />
            </div>
            <p className="text-lg font-black">✅ 對了！記住它就好。</p>
            <p className="mt-1 text-sm font-semibold">
              <span className="font-en font-bold">{question.phrase.en}</span> = {question.phrase.zh}
            </p>
            <div className="mt-2">
              <SpeakButtons text={question.phrase.en} small />
            </div>
          <button
            type="button"
            disabled={saved.has(question.phrase.en)}
            onClick={() => savePhrase(question.phrase.en, question.phrase.zh)}
            className="mt-2 rounded-full bg-white/70 px-4 py-2 text-sm font-bold disabled:opacity-60"
          >
            {saved.has(question.phrase.en) ? "✓ 已收藏到單字本" : "📖 收藏到單字本"}
          </button>
        </div>
        <StickyFooter scrollIntoView>
          <button
            type="button"
            onClick={continueNext}
            className="btn-game w-full rounded-full bg-[var(--green)] py-3.5 text-lg font-black text-white"
          >
            {index + 1 >= allQuestions.length ? "完成關卡 🎁" : "繼續 →"}
          </button>
        </StickyFooter>
        </>
      )}
    </div>
  );
}

interface ReviewCard {
  id: number | null;
  word: string;
  meaningZh: string;
  exampleEn: string;
  exampleZh: string;
  /** Ask the other way: Chinese on the front, recall the English. */
  reverse?: boolean;
}

export function ReviewStage({ stage, onExit, nextLabel, onNext, nextLockedByStars = false }: StagePlayerProps) {
  const queryClient = useQueryClient();
    const snapKey = `stage:${stage.id}`;
  interface ReviewSnap {
    attemptKey: string;
    phase: "play" | "result";
    queue: ReviewCard[];
    flipped: boolean;
    firstTryKnown: number;
    seen: string[];
    combo: number;
    totalCards: number;
    result: LevelResult | null;
    finishedAt?: number;
  }
  const [restored] = useState<ReviewSnap | null>(() => {
    const snap = usableSnapshot(readSnapshot<ReviewSnap>(snapKey));
    return snap && snap.totalCards > 0 ? snap : null;
  });
  const [attempt, setAttempt] = useState(0);
  const [attemptKey, setAttemptKey] = useState(
    () => restored?.attemptKey ?? newAttemptKey(stage.id),
  );
  // Keyed by run: a cached list would bring back words reviewed a moment ago.
  const due = useQuery({
    queryKey: ["dueVocab", attemptKey],
    queryFn: () => api.dueVocab({}),
  });
  const learned = useQuery({
    queryKey: ["wordbook"],
    queryFn: () => api.getWordBook({}),
  });
  const [queue, setQueue] = useState<ReviewCard[] | null>(
    restored?.queue ?? null,
  );
  const [flipped, setFlipped] = useState(restored?.flipped ?? false);
  const [firstTryKnown, setFirstTryKnown] = useState(
    restored?.firstTryKnown ?? 0,
  );
  const [seen, setSeen] = useState<Set<string>>(
    () => new Set(restored?.seen ?? []),
  );
  const [combo, setCombo] = useState(restored?.combo ?? 0);
  const [totalCards, setTotalCards] = useState(restored?.totalCards ?? 0);
  const [result, setResult] = useState<LevelResult | null>(
    restored?.result ?? null,
  );
  const [finishedAt, setFinishedAt] = useState<number | undefined>(
    restored?.finishedAt,
  );
  const complete = useCompleteLevel();
  const finishedRef = useRef(false);
  const prevWordsRef = useRef<Set<string>>(new Set());

  useWriteSnapshot(
    snapKey,
    {
      attemptKey,
      phase: queue != null && queue.length === 0 ? "result" : "play",
      queue: queue ?? [],
      flipped,
      firstTryKnown,
      seen: [...seen],
      combo,
      totalCards,
      result,
      finishedAt,
    } satisfies ReviewSnap,
    queue != null && totalCards > 0,
  );

  useEffect(() => {
    if (!due.data || learned.isPending || queue != null) return;
    const dueCards: ReviewCard[] = due.data.items.slice(0, 8).map((item) => ({
      id: item.id,
      word: item.word,
      meaningZh: item.meaningZh,
      exampleEn: item.exampleEn,
      exampleZh: item.exampleZh,
    }));
    // Due words (including past mistakes) always come back — asked the
    // other way round on a replay; fill the rest with words the previous
    // run did not use, so the round is never identical.
    const known = learnedGameWords(learned.data?.words);
    const pool = known.length + dueCards.length >= 4 ? known : ALL_WORDS;
    const fill = sampleAvoiding(
      pool.filter(
        (w) => !dueCards.some((c) => c.word.toLowerCase() === w.en.toLowerCase()),
      ),
      Math.max(0, 6 - dueCards.length),
      prevWordsRef.current,
      (w) => w.en,
    ).map((w) => ({
      id: null,
      word: w.en,
      meaningZh: w.zh,
      exampleEn: w.example,
      exampleZh: "",
    }));
    const directions = shuffle(
      [...dueCards, ...fill].map((_, i) => i % 2 === 0),
    );
    const cards = shuffle([...dueCards, ...fill]).map((card, i) => ({
      ...card,
      reverse: directions[i] ?? false,
    }));
    setQueue(cards);
    setTotalCards(cards.length);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [due.data, learned.isPending, attempt]);

  const current = queue?.[0];
  const done = queue != null && queue.length === 0;

  function submitCompletion() {
    complete.mutate(
      {
        levelId: stage.id,
        score: firstTryKnown,
        total: totalCards,
        maxCombo: combo,
        isBoss: false,
        attemptKey,
      },
      { onSuccess: setResult },
    );
  }

  useEffect(() => {
    if (done && !result && !finishedRef.current && totalCards > 0) {
      finishedRef.current = true;
      setFinishedAt((prev) => prev ?? Date.now());
      playSound("win");
      submitCompletion();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [done]);

  function restart() {
    prevWordsRef.current = new Set(seen);
    setAttempt((a) => a + 1);
    setAttemptKey(newAttemptKey(stage.id));
    setQueue(null);
    setFlipped(false);
    setFirstTryKnown(0);
    setSeen(new Set());
    setCombo(0);
    setTotalCards(0);
    setResult(null);
    setFinishedAt(undefined);
    finishedRef.current = false;
  }

  function exit() {
    if (done) clearSnapshot(snapKey);
    onExit();
  }

  function next() {
    clearSnapshot(snapKey);
    onNext?.();
  }

  function answer(known: boolean) {
    if (!current || !queue) return;
    const isFirstTry = !seen.has(current.word);
    if (isFirstTry) setSeen((prev) => new Set(prev).add(current.word));
    if (current.id != null) {
      api
        .reviewVocab({ id: current.id, known })
        .then((data) => {
          queryClient.invalidateQueries({ queryKey: ["game"] });
          queryClient.invalidateQueries({ queryKey: ["home"] });
          if (data.xpAwarded > 0)
            showReward(data.xpAwarded);
        })
        .catch(() => {});
    }
    setFlipped(false);
    if (known) {
      if (isFirstTry) setFirstTryKnown((c) => c + 1);
      setCombo((c) => c + 1);
      playSound("correct");
      buzz(25);
      setQueue(queue.slice(1));
    } else {
      setCombo(0);
      if (isFirstTry) {
        recordMistake({
          dedupeKey: `review:${current.word.toLowerCase()}`,
          stageId: stage.id,
          kind: "review",
          prompt: `「${current.word}」是什麼意思？`,
          correctAnswer: current.meaningZh,
          detailZh: current.exampleEn
            ? `${current.word} = ${current.meaningZh}。${current.exampleEn}`
            : `${current.word} = ${current.meaningZh}`,
          options: [],
        });
      }
      playSound("wrong");
      buzz(50);
      setQueue([...queue.slice(1), current]);
    }
  }

  if (due.isError && queue == null) {
    return (
      <div className="px-4 pb-16 pt-10 text-center">
        <p className="font-bold" role="alert">複習卡片載入失敗，進度沒有受影響。</p>
        <button
          type="button"
          onClick={() => due.refetch()}
          className="btn-game mt-4 rounded-full bg-[var(--gold)] px-5 py-3 font-black text-[#7a5800]"
        >
          🔁 再試一次
        </button>
        <button
          type="button"
          onClick={exit}
          className="btn-game ml-2 mt-4 rounded-full bg-[var(--surface)] px-5 py-3 font-bold shadow-sm"
        >
          回冒險路線
        </button>
      </div>
    );
  }

  if (queue == null) {
    return (
      <div className="px-4 pb-16 pt-10 text-center">
        <p className="anim-float text-6xl" aria-hidden>📖</p>
        <p className="mt-3 font-bold text-[var(--dim)]">準備複習卡片中…</p>
      </div>
    );
  }

  if (done) {
    return (
      <ResultPanel
        emoji="📖"
        title="複習完成！"
        subtitle={`第一次就記得 ${firstTryKnown}/${totalCards} 個單字`}
        stars={result?.bestStars ?? result?.stars ?? 0}
        result={result}
        settleFailed={complete.isError && !result}
        onRetrySettle={submitCompletion}
      >
        <NextButtons result={result} nextLabel={nextLabel} onNext={onNext ? next : null} onRetry={restart} onExit={exit} nextLockedByStars={nextLockedByStars} />
      </ResultPanel>
    );
  }

  if (!current) return null;
  const remaining = queue.length;
  return (
    <div className="px-4 pb-16 pt-3">
      <StageHeader
        stage={stage}
        onExit={exit}
        combo={combo}
        progress={totalCards - remaining}
        total={totalCards}
      />
      <p className="mt-3 text-sm font-bold text-[var(--dim)]">
        還剩 {remaining} 張卡片 ·{" "}
        {current.reverse ? "看中文想英文，翻面確認" : "看單字想意思，翻面確認"}
        {due.data && due.data.items.length < 3 ? "（到期的單字不多，再加上你學過的單字）" : ""}
      </p>
      <button
        type="button"
        onClick={() => setFlipped((f) => !f)}
        aria-label={flipped ? "翻回正面" : "翻面看意思"}
        className="anim-pop mt-4 flex min-h-48 w-full flex-col items-center justify-center rounded-3xl bg-[var(--surface)] p-6 text-center shadow-sm"
        key={current.word}
      >
        {!flipped ? (
          current.reverse ? (
            <>
              <span className="text-3xl font-black">{current.meaningZh}</span>
              <span className="mt-6 text-sm text-[var(--dim)]">先想想英文怎麼說，點卡片翻面</span>
            </>
          ) : (
            <>
              <span className="font-en text-4xl font-black">{current.word}</span>
              <span className="mt-6 text-sm text-[var(--dim)]">先想想意思，點卡片翻面</span>
            </>
          )
        ) : (
          <>
            <span className="text-2xl font-black">
              {current.reverse ? (
                <span className="font-en">{current.word}</span>
              ) : (
                current.meaningZh
              )}
            </span>
            {current.exampleEn && (
              <span className="mt-4 text-sm">
                <span className="font-en block text-base">{current.exampleEn}</span>
                {current.exampleZh && (
                  <span className="mt-1 block text-[var(--dim)]">{current.exampleZh}</span>
                )}
              </span>
            )}
          </>
        )}
      </button>
      <div className="mt-4 flex flex-wrap items-center justify-center gap-3">
        <span className="flex items-center gap-1.5 text-sm font-bold text-[var(--dim)]">
          <span className="font-en">{current.word}</span>
          <SpeakButtons text={current.word} small />
        </span>
        {flipped && current.exampleEn && (
          <span className="flex items-center gap-1.5 text-sm font-bold text-[var(--dim)]">
            例句
            <SpeakButtons text={current.exampleEn} small />
          </span>
        )}
      </div>
      {flipped ? (
        <StickyFooter>
        <div className="grid grid-cols-2 gap-3">
          <button
            type="button"
            onClick={() => answer(false)}
            className="btn-game flex items-center justify-center gap-1 rounded-full bg-[var(--surface)] py-3.5 font-black text-[#ff4b4b] shadow-sm"
          >
            <X size={18} /> 還不熟
          </button>
          <button
            type="button"
            onClick={() => answer(true)}
            className="btn-game flex items-center justify-center gap-1 rounded-full bg-[var(--green)] py-3.5 font-black text-white"
          >
            <Check size={18} /> 記得了
          </button>
        </div>
        </StickyFooter>
      ) : (
        <p className="mt-5 text-center text-sm text-[var(--dim)]">翻面後再選記得或還不熟</p>
      )}
    </div>
  );
}

// ---------------- placement test ----------------

export function PlacementTest({
  onDone,
  onCancel,
}: {
  onDone: () => void;
  /** Set on a retake: leave without changing the saved level. */
  onCancel?: () => void;
}) {
  const [quiet] = useQuietMode();
  const queryClient = useQueryClient();
  interface PlacementSnap {
    phase: "intro" | "quiz" | "stopped" | "result";
    index: number;
    correct: number;
  }
  const [restored] = useState<PlacementSnap | null>(() =>
    readSnapshot<PlacementSnap>("placement"),
  );
  const [phase, setPhase] = useState<"intro" | "quiz" | "stopped" | "result">(
    restored?.phase ?? "intro",
  );
  const [index, setIndex] = useState(restored?.index ?? 0);
  const [correct, setCorrect] = useState(restored?.correct ?? 0);
  const [picked, setPicked] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useWriteSnapshot("placement", {
    phase,
    index,
    correct,
  } satisfies PlacementSnap);
  const question = PLACEMENT_QUESTIONS[index];
  const tier = tierForCorrect(correct);
  const startStage = STAGES[tier.startIndex];

  useEffect(() => {
    if (phase === "quiz" && question?.audioText && !picked) {
      const t = setTimeout(() => speak(question.audioText ?? "", 0.85), 400);
      return () => clearTimeout(t);
    }
  }, [phase, index, question, picked]);

  function answer(option: string | null) {
    if (!question || picked) return;
    if (option != null && option === question.answer) {
      setPicked(option);
      playSound("correct");
      buzz(25);
      // Count and advance together so a reload in between can't re-ask
      // this question and count it twice.
      setTimeout(() => {
        setPicked(null);
        setCorrect((c) => c + 1);
        if (index + 1 >= PLACEMENT_QUESTIONS.length) {
          setPhase("result");
        } else {
          setIndex((i) => i + 1);
        }
      }, 650);
    } else {
      // Wrong or 不會: stop here, gently. No score, no pressure.
      setPicked(option ?? "不會");
      playSound("click");
      setTimeout(() => setPhase("stopped"), 350);
    }
  }

  async function finish() {
    setSaving(true);
    try {
      const res = await api.completePlacement({
        tier: tier.tier,
        // Placement only sets difficulty; it never skips or unlocks stages.
        skipStageIds: [],
      });
      queryClient.invalidateQueries({ queryKey: ["game"] });
      queryClient.invalidateQueries({ queryKey: ["home"] });
      if (res.xpAwarded > 0)
        showReward(res.xpAwarded, "完成程度測驗");
      playSound("win");
      clearSnapshot("placement");
      onDone();
    } catch {
      setSaving(false);
      showReward(0, "儲存失敗，再按一次");
    }
  }

  const cancelButton = onCancel && (
    <button
      type="button"
      onClick={() => {
        clearSnapshot("placement");
        onCancel();
      }}
      className="mx-auto mt-2 block w-full max-w-xs rounded-full py-3 font-bold text-[var(--dim)]"
    >
      不測了，保留原本的程度
    </button>
  );

  if (phase === "intro") {
    return (
      <div className="px-4 pb-16 pt-10 text-center">
        <p className="anim-float text-7xl" aria-hidden>🧭</p>
        <h2 className="mt-4 text-3xl font-black">先看看你的程度</h2>
        <p className="mx-auto mt-3 max-w-sm text-base leading-relaxed text-[var(--dim)]">
          幾個小問題，從超簡單慢慢變難，約 1 分鐘。
          <br />
          答錯或按「不會」就停下來，不會有分數、不用緊張。
          <br />
          測完我會依你的程度調整難度，路線一關一關慢慢來。
        </p>
        <StickyFooter>
          <button
            type="button"
            onClick={() => {
              playSound("click");
              setPhase("quiz");
            }}
            className="btn-game mx-auto block w-full max-w-xs rounded-full bg-[var(--green)] py-4 text-xl font-black text-white"
          >
            ▶ 開始測驗
          </button>
          {cancelButton}
        </StickyFooter>
      </div>
    );
  }

  if (phase === "stopped" && question) {
    return (
      <div className="px-4 pb-16 pt-10 text-center">
        <p className="anim-pop text-6xl" aria-hidden>🌱</p>
        <h2 className="mt-3 text-2xl font-black">好，測到這裡就好</h2>
        <p className="mx-auto mt-3 max-w-sm leading-relaxed text-[var(--dim)]">
          剛才那題的答案是「{question.answer}」。
          <br />
          {question.explainZh}，先記住它就好。
        </p>
        <StickyFooter>
          <button
            type="button"
            onClick={() => setPhase("result")}
            className="btn-game mx-auto block w-full max-w-xs rounded-full bg-[var(--green)] py-4 text-lg font-black text-white"
          >
            看我的程度 →
          </button>
        </StickyFooter>
      </div>
    );
  }

  if (phase === "result") {
    return (
      <div className="px-4 pb-16 pt-10 text-center">
        <Confetti />
        <p className="anim-pop text-7xl" aria-hidden>{tier.emoji}</p>
        <h2 className="mt-3 text-3xl font-black">你的程度：{tier.titleZh}</h2>
        <p className="mx-auto mt-3 max-w-sm leading-relaxed text-[var(--dim)]">
          {tier.descZh}
        </p>
        <div className="mx-auto mt-5 max-w-sm rounded-3xl bg-[var(--surface)] p-4 text-left shadow-sm">
          <p className="font-bold">接下來會這樣練：</p>
          <ul className="mt-2 space-y-1.5 text-sm leading-relaxed text-[var(--dim)]">
            <li>
              ▶ 從第 1 關「{startStage?.titleZh}」開始，一關一關慢慢來，完成一關才解鎖下一關
            </li>
            <li>🌱 每一關先教再考，答錯給提示、不扣分</li>
            <li>🎚️ 之後會自動調整：太難就變簡單，太簡單就稍微加難</li>
          </ul>
        </div>
        <StickyFooter>
          <button
            type="button"
            disabled={saving}
            onClick={finish}
            className="btn-game mx-auto block w-full max-w-xs rounded-full bg-[var(--green)] py-4 text-xl font-black text-white"
          >
            {saving ? "準備路線中…" : "▶ 開始冒險"}
          </button>
        </StickyFooter>
      </div>
    );
  }

  if (!question) return null;
  return (
    <div className="px-4 pb-16 pt-6">
      <div className="flex items-center justify-center gap-1.5" aria-label="測驗進度">
        {PLACEMENT_QUESTIONS.map((_, i) => (
          <span
            key={i}
            className={`h-2.5 rounded-full transition-all ${
              i < index
                ? "w-6 bg-[var(--green)]"
                : i === index
                  ? "w-6 bg-[var(--gold)]"
                  : "w-2.5 bg-[var(--surface-alt)]"
            }`}
          />
        ))}
      </div>
      <p className="mt-3 text-center text-sm font-bold text-[var(--dim)]">
        第 {index + 1} 題 · 慢慢來，不會就按「不會」
      </p>

      <div key={index} className="anim-pop mt-6">
        <p className="text-center text-xl font-black">{question.promptZh}</p>
        {question.promptEn && (
          <div className="mt-3 flex items-center justify-center gap-2">
            <p className="font-en text-center text-3xl font-black">
              {question.promptEn}
            </p>
            <SpeakButtons text={question.promptEn} small />
          </div>
        )}
        {question.audioText &&
          (quiet ? (
            <div className="mx-auto mt-4 max-w-md rounded-3xl bg-[var(--surface)] p-5 text-center shadow-sm">
              <p className="text-xs font-bold text-[var(--dim)]">
                🤫 安靜模式：看這句英文選答
              </p>
              <p className="font-en mt-1 text-3xl font-black">
                {question.audioText}
              </p>
              <div className="mt-2 flex justify-center">
                <SpeakButtons text={question.audioText} small />
              </div>
            </div>
          ) : (
            <div className="mt-4 flex justify-center gap-2">
              <button
                type="button"
                onClick={() => speak(question.audioText ?? "", 0.9, true)}
                className="btn-game flex items-center gap-2 rounded-full bg-[var(--blue)] px-6 py-3.5 text-lg font-black text-white"
              >
                <Volume2 size={22} /> 播放聲音
              </button>
              <button
                type="button"
                onClick={() => speak(question.audioText ?? "", 0.6, true)}
                className="btn-game rounded-full bg-[var(--surface)] px-5 py-3.5 font-bold shadow-sm"
              >
                🐢 慢速
              </button>
            </div>
          ))}

        <div className="mx-auto mt-5 grid max-w-md grid-cols-2 gap-2.5">
          {question.options.map((option) => {
            const isPicked = picked === option;
            const isAnswer = option === question.answer;
            return (
              <button
                key={option}
                type="button"
                disabled={picked != null}
                onClick={() => answer(option)}
                className={`flex min-h-12 items-center justify-center gap-1.5 rounded-2xl px-3 py-2.5 text-base font-bold transition ${option.length > 20 ? "col-span-2 " : ""}${
                  isPicked && isAnswer
                    ? "bg-[var(--green)] text-white shadow-[0_3px_0_var(--green-dark)]"
                    : "bg-[var(--surface)] shadow-[0_3px_0_var(--border)]"
                }`}
              >
                {option}
                {isPicked && isAnswer && <Check size={20} strokeWidth={3} />}
              </button>
            );
          })}
          <button
            type="button"
            disabled={picked != null}
            onClick={() => answer(null)}
            className="col-span-2 mt-1 rounded-full py-3 font-bold text-[var(--dim)]"
          >
            🤷 不會，跳過測驗
          </button>
        </div>
        {cancelButton}
      </div>
    </div>
  );
}

/** Tap word blocks to build the English sentence (Duolingo-style, original). */
export function BuildSentence({
  words,
  answer,
  disabled,
  onCorrect,
  onWrong,
  persistKey,
}: {
  words: string[];
  answer: string;
  disabled: boolean;
  onCorrect: () => void;
  onWrong: () => void;
  persistKey?: string;
}) {
  const [picked, setPicked] = useState<number[]>(() => {
    if (!persistKey) return [];
    const snap = readSnapshot<{ picked: number[]; words: string[] }>(
      persistKey,
    );
    return snap &&
      snap.words?.join(" ") === words.join(" ") &&
      // Already solved: start over instead of passing without playing.
      snap.picked.map((i) => words[i]).join(" ") !== answer &&
      snap.picked.every((i) => i >= 0 && i < words.length)
      ? snap.picked
      : [];
  });
  const [shake, setShake] = useState(false);
  const built = picked.map((i) => words[i]).join(" ");
  const complete = picked.length === words.length;

  useWriteSnapshot(persistKey ?? "build:none", { picked, words }, !!persistKey);

  // Drag a placed block to reorder it (touch or mouse): the other blocks
  // make way live, releasing drops it in place. A plain tap still removes
  // the block back to the pool below.
  const chipRefs = useRef(new Map<number, HTMLButtonElement>());
  const dragRef = useRef<{
    pointerId: number;
    wordIdx: number;
    startX: number;
    startY: number;
    grabDX: number;
    grabDY: number;
    width: number;
    height: number;
    moved: boolean;
    domOrder: number[];
  } | null>(null);
  const [drag, setDrag] = useState<{
    wordIdx: number;
    x: number;
    y: number;
    grabDX: number;
    grabDY: number;
    width: number;
    height: number;
    domOrder: number[];
  } | null>(null);
  const suppressClickRef = useRef(0);

  function reorderTo(wordIdx: number, clientX: number, clientY: number) {
    // Insertion slot among the other blocks, in reading order (row, then x).
    let insertAt = 0;
    for (const idx of picked) {
      if (idx === wordIdx) continue;
      const el = chipRefs.current.get(idx);
      if (!el) continue;
      const rect = el.getBoundingClientRect();
      const centerX = rect.left + rect.width / 2;
      const centerY = rect.top + rect.height / 2;
      const rowBand = rect.height / 2;
      if (
        centerY < clientY - rowBand ||
        (Math.abs(centerY - clientY) <= rowBand && centerX < clientX)
      ) {
        insertAt++;
      }
    }
    const rest = picked.filter((i) => i !== wordIdx);
    const next = [
      ...rest.slice(0, insertAt),
      wordIdx,
      ...rest.slice(insertAt),
    ];
    if (next.some((v, i) => v !== picked[i])) {
      setPicked(next);
      buzz(8);
    }
  }

  function onChipPointerDown(
    e: ReactPointerEvent<HTMLButtonElement>,
    idx: number,
  ) {
    // A new primary touch always wins, so a drag can never stay stuck.
    if (disabled || (dragRef.current && !e.isPrimary)) return;
    const rect = e.currentTarget.getBoundingClientRect();
    dragRef.current = {
      pointerId: e.pointerId,
      wordIdx: idx,
      startX: e.clientX,
      startY: e.clientY,
      grabDX: e.clientX - rect.left,
      grabDY: e.clientY - rect.top,
      width: rect.width,
      height: rect.height,
      moved: false,
      domOrder: picked,
    };
  }

  function moveDrag(e: PointerEvent) {
    const d = dragRef.current;
    if (!d || e.pointerId !== d.pointerId) return;
    if (!d.moved) {
      if (Math.hypot(e.clientX - d.startX, e.clientY - d.startY) < 8) return;
      d.moved = true;
      buzz(15);
    }
    setDrag({
      wordIdx: d.wordIdx,
      x: e.clientX,
      y: e.clientY,
      grabDX: d.grabDX,
      grabDY: d.grabDY,
      width: d.width,
      height: d.height,
      domOrder: d.domOrder,
    });
    reorderTo(d.wordIdx, e.clientX, e.clientY);
  }

  function endDrag() {
    const d = dragRef.current;
    if (!d) return;
    if (d.moved) {
      // It was a drag, not a tap: keep the new order, swallow the click.
      suppressClickRef.current = Date.now();
      buzz(10);
    }
    dragRef.current = null;
    setDrag(null);
  }

  // Listen on the window, not the block: the release must arrive wherever
  // the finger is. Leaving the app mid-drag also counts as letting go.
  const moveDragRef = useRef(moveDrag);
  moveDragRef.current = moveDrag;
  const endDragRef = useRef(endDrag);
  endDragRef.current = endDrag;
  useEffect(() => {
    const onMove = (e: PointerEvent) => moveDragRef.current(e);
    const onEnd = (e: PointerEvent) => {
      if (e.pointerId === dragRef.current?.pointerId) endDragRef.current();
    };
    const onTouchEnd = (e: TouchEvent) => {
      if (e.touches.length === 0) endDragRef.current();
    };
    const onLeave = () => endDragRef.current();
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onEnd, true);
    window.addEventListener("pointercancel", onEnd, true);
    window.addEventListener("touchend", onTouchEnd, true);
    window.addEventListener("touchcancel", onTouchEnd, true);
    window.addEventListener("blur", onLeave);
    document.addEventListener("visibilitychange", onLeave);
    return () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onEnd, true);
      window.removeEventListener("pointercancel", onEnd, true);
      window.removeEventListener("touchend", onTouchEnd, true);
      window.removeEventListener("touchcancel", onTouchEnd, true);
      window.removeEventListener("blur", onLeave);
      document.removeEventListener("visibilitychange", onLeave);
    };
  }, []);

  // While dragging, blocks keep their place in the DOM and only move
  // visually (CSS order): phones stop sending touch events, including the
  // release, once the touched element is moved in the DOM.
  const domOrder = drag
    ? [
        ...drag.domOrder.filter((i) => picked.includes(i)),
        ...picked.filter((i) => !drag.domOrder.includes(i)),
      ]
    : picked;

  function moveByKeyboard(pos: number, delta: number) {
    const target = pos + delta;
    if (disabled || target < 0 || target >= picked.length) return;
    const next = [...picked];
    const [item] = next.splice(pos, 1);
    if (item == null) return;
    next.splice(target, 0, item);
    setPicked(next);
  }

  // Right order: done, no need to press 檢查. That button is only for
  // checking an order the player is unsure about. Waits for the drop.
  const solvedRef = useRef(false);
  const solved = complete && !drag && !disabled && built === answer;
  useEffect(() => {
    if (!solved || solvedRef.current) return;
    solvedRef.current = true;
    if (persistKey) clearSnapshot(persistKey);
    onCorrect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [solved]);

  function check() {
    if (!complete || disabled || built === answer) return;
    setShake(true);
    onWrong();
    setTimeout(() => setShake(false), 500);
  }

  return (
    <div className="mt-4">
      <div
        className={`flex min-h-16 flex-wrap items-center gap-1.5 rounded-3xl border-2 border-dashed border-[var(--border)] bg-[var(--surface)] p-3 ${
          shake ? "anim-shake" : ""
        }`}
        aria-live="polite"
        aria-label={built ? `你拼的句子：${built}` : "點下面的字塊拼句子"}
      >
        {picked.length === 0 && (
          <span className="text-sm font-semibold text-[var(--dim)]">
            點下面的字塊，拼出英文句子
          </span>
        )}
        {domOrder.map((idx) => {
          const pos = picked.indexOf(idx);
          return (
          <button
            key={idx}
            ref={(el) => {
              if (el) chipRefs.current.set(idx, el);
              else chipRefs.current.delete(idx);
            }}
            type="button"
            disabled={disabled}
            aria-label={`${words[idx]}：拖著可以移動順序，點一下移回下方`}
            onPointerDown={(e) => onChipPointerDown(e, idx)}
            onContextMenu={(e) => e.preventDefault()}
            onKeyDown={(e) => {
              if (e.key === "ArrowLeft") {
                e.preventDefault();
                moveByKeyboard(pos, -1);
              } else if (e.key === "ArrowRight") {
                e.preventDefault();
                moveByKeyboard(pos, 1);
              }
            }}
            onClick={() => {
              if (Date.now() - suppressClickRef.current < 350) return;
              setPicked((prev) => prev.filter((_, p) => p !== pos));
            }}
            className={`font-en touch-none select-none rounded-xl px-3 py-2 font-bold shadow-[0_3px_0_rgba(0,0,0,0.18)] ${
              drag?.wordIdx === idx
                ? "border-2 border-dashed border-[var(--blue)] bg-[var(--surface-alt)] text-transparent shadow-none"
                : "bg-[var(--blue)] text-white"
            }`}
            style={{
              order: pos,
              WebkitUserSelect: "none",
              WebkitTouchCallout: "none",
            }}
          >
            {words[idx]}
          </button>
          );
        })}
      </div>
      {picked.length > 1 && (
        <p className="mt-1.5 text-xs font-semibold text-[var(--dim)]">
          順序排錯了？按住字塊拖著移動就好，點一下是移回下方。
        </p>
      )}
      {drag && (
        <div
          aria-hidden
          className="font-en pointer-events-none fixed z-50 flex items-center justify-center rounded-xl bg-[var(--blue)] px-3 py-2 font-bold text-white shadow-[0_10px_24px_rgba(0,0,0,0.35)]"
          style={{
            left: drag.x - drag.grabDX,
            top: drag.y - drag.grabDY,
            width: drag.width,
            height: drag.height,
            transform: "scale(1.08) rotate(-2deg)",
          }}
        >
          {words[drag.wordIdx]}
        </div>
      )}
      <div className="mt-3 flex flex-wrap gap-1.5">
        {words.map((word, idx) => (
          <button
            key={idx}
            type="button"
            disabled={disabled || picked.includes(idx)}
            onClick={() => {
              setPicked((prev) => [...prev, idx]);
              buzz(10);
            }}
            className={`font-en rounded-xl px-3 py-2 font-bold shadow-[0_3px_0_var(--border)] ${
              picked.includes(idx)
                ? "bg-[var(--surface-alt)] opacity-35"
                : "bg-[var(--surface)]"
            }`}
          >
            {word}
          </button>
        ))}
      </div>
      <StickyFooter>
        <div className="flex gap-2">
          <button
            type="button"
            disabled={disabled || picked.length === 0}
            onClick={() => setPicked([])}
            className="btn-game rounded-full bg-[var(--surface)] px-5 py-3 font-bold shadow-sm disabled:opacity-40"
          >
            清除
          </button>
          <button
            type="button"
            disabled={disabled || !complete}
            onClick={check}
            className="btn-game flex-1 rounded-full bg-[var(--green)] py-3 text-lg font-black text-white disabled:opacity-40"
          >
            檢查
          </button>
        </div>
      </StickyFooter>
    </div>
  );
}

// ---------------- sentence stage ----------------

/** Fill-in-the-blank: other words that also fit where the key word goes. */
const ALSO_CORRECT: Record<string, string[]> = {
  want: ["like"],
  like: ["want"],
  yet: ["already"],
};

export function SentenceStage({ stage, onExit, nextLabel, onNext, nextLockedByStars = false }: StagePlayerProps) {
  const game = useGame();
  const tier = game.data?.placementTier ?? 1;
  const items =
    stage.sentenceItems ?? SENTENCE_SETS[stage.sentenceSetId ?? ""] ?? [];
  interface SentenceQuestion {
    item: SentenceItem;
    kind: "build" | "blank" | "meaning" | "reverse";
    options: string[];
    answer: string;
  }
  function buildSentenceQuestions(
    prev: SentenceQuestion[] = [],
  ): SentenceQuestion[] {
    const prevByEn = new Map(prev.map((q) => [q.item.en, q]));
    const picked = sampleAvoiding(
      items,
      Math.min(5, items.length),
      new Set(prev.map((q) => q.item.en)),
      (item) => item.en,
    );
    // Same sentences/focus, different ask each attempt: meaning, reverse,
    // fill-the-blank and build rotate, and a sentence seen again is asked
    // a different way than last time.
    const kindPool: SentenceQuestion["kind"][] = [
      "meaning",
      "blank",
      "build",
      "reverse",
      "meaning",
    ];
    const kinds = shuffle(kindPool).slice(0, picked.length);
    picked.forEach((item, i) => {
      const prevKind = prevByEn.get(item.en)?.kind;
      if (prevKind && kinds[i] === prevKind) {
        const swap = kinds.findIndex(
          (k, j) =>
            j !== i &&
            k !== prevKind &&
            prevByEn.get(picked[j]?.en ?? "")?.kind !== kinds[i],
        );
        if (swap >= 0) {
          const tmp = kinds[i] as SentenceQuestion["kind"];
          kinds[i] = kinds[swap] as SentenceQuestion["kind"];
          kinds[swap] = tmp;
        }
      }
    });
    const allZh = [
      ...items.map((x) => x.zh),
      ...Object.values(SENTENCE_SETS).flatMap((set) => set.map((x) => x.zh)),
    ];
    const allEn = [
      ...items.map((x) => x.en),
      ...Object.values(SENTENCE_SETS).flatMap((set) => set.map((x) => x.en)),
    ];
    return picked.map((item, i) => {
      const prevQ = prevByEn.get(item.en);
      let kind = kinds[i] ?? "meaning";
      if (kind === "blank" && item.blankWord == null) kind = "meaning";
      if (kind === "build") {
        const words = item.en.split(/\s+/).filter(Boolean);
        let blocks = shuffle(words);
        for (
          let tries = 0;
          tries < 6 &&
          (blocks.join(" ") === item.en ||
            (prevQ?.kind === "build" &&
              blocks.every((w, j) => w === prevQ.options[j])));
          tries++
        ) {
          blocks = shuffle(words);
        }
        return { item, kind, options: blocks, answer: item.en };
      }
      if (kind === "blank" && item.blankWord) {
        // Words that would also be right in the blank are not distractors.
        const alsoRight = ALSO_CORRECT[item.blankWord] ?? [];
        const others = Array.from(
          new Set(
            items
              .map((x) => x.blankWord)
              .filter(
                (w): w is string =>
                  w != null && w !== item.blankWord && !alsoRight.includes(w),
              ),
          ),
        );
        const fallback = [
          "is", "are", "go", "eat", "want", "like", "already", "yet",
        ].filter(
          (w) =>
            w !== item.blankWord &&
            !others.includes(w) &&
            !alsoRight.includes(w),
        );
        return {
          item,
          kind,
          options: shuffleOptions(
            [
              item.blankWord,
              ...pickDistractors(
                [...others, ...fallback],
                item.blankWord,
                3,
                prevQ?.options,
              ),
            ],
            prevQ?.options,
          ),
          answer: item.blankWord,
        };
      }
      if (kind === "reverse") {
        return {
          item,
          kind,
          options: shuffleOptions(
            [item.en, ...pickDistractors(allEn, item.en, 3, prevQ?.options)],
            prevQ?.options,
          ),
          answer: item.en,
        };
      }
      return {
        item,
        kind: "meaning" as const,
        options: shuffleOptions(
          [item.zh, ...pickDistractors(allZh, item.zh, 3, prevQ?.options)],
          prevQ?.options,
        ),
        answer: item.zh,
      };
    });
  }
  const snapKey = `stage:${stage.id}`;
  interface SentenceSnap {
    attemptKey: string;
    phase: "learn" | "play" | "result";
    index: number;
    score: number;
    combo: number;
    maxCombo: number;
    easyMode: boolean;
    questions: SentenceQuestion[];
    reviewQueue: SentenceQuestion[];
    selected: string | null;
    wrongPicks: string[];
    result: LevelResult | null;
    finishedAt?: number;
  }
  const [restored] = useState<SentenceSnap | null>(() => {
    const snap = usableSnapshot(readSnapshot<SentenceSnap>(snapKey));
    return snap && snap.questions?.length ? snap : null;
  });
  const [attemptKey, setAttemptKey] = useState(
    () => restored?.attemptKey ?? newAttemptKey(stage.id),
  );
  const [questions, setQuestions] = useState<SentenceQuestion[]>(
    () => restored?.questions ?? buildSentenceQuestions(),
  );
  const [phase, setPhase] = useState<"learn" | "play" | "result">(
    restored?.phase ?? "learn",
  );
  const [index, setIndex] = useState(restored?.index ?? 0);
  const [selected, setSelected] = useState<string | null>(
    restored?.selected ?? null,
  );
  const [wrongPicks, setWrongPicks] = useState<Set<string>>(
    () => new Set(restored?.wrongPicks ?? []),
  );
  const [easyMode, setEasyMode] = useState(restored?.easyMode ?? tier <= 2);
  const [combo, setCombo] = useState(restored?.combo ?? 0);
  const [maxCombo, setMaxCombo] = useState(restored?.maxCombo ?? 0);
  const [score, setScore] = useState(restored?.score ?? 0);
  const [result, setResult] = useState<LevelResult | null>(
    restored?.result ?? null,
  );
  const [finishedAt, setFinishedAt] = useState<number | undefined>(
    restored?.finishedAt,
  );
  const complete = useCompleteLevel();
  const finishedRef = useRef(false);
  // Speaking passed: move on without a continue tap.
  const [speakingPassed, setSpeakingPassed] = useState(false);
  const [reviewQueue, setReviewQueue] = useState<SentenceQuestion[]>(
    restored?.reviewQueue ?? [],
  );
  const allQuestions = [...questions, ...reviewQueue];
  const question = allQuestions[index];
  const total = questions.length;
  const isReview = index >= total;

  useWriteSnapshot(snapKey, {
    attemptKey,
    phase,
    index,
    score,
    combo,
    maxCombo,
    easyMode,
    questions,
    reviewQueue,
    selected,
    wrongPicks: [...wrongPicks],
    result,
    finishedAt,
  } satisfies SentenceSnap);

  function restart() {
    setAttemptKey(newAttemptKey(stage.id));
    setQuestions(buildSentenceQuestions(questions));
    setReviewQueue([]);
    setPhase("learn");
    setIndex(0);
    setSelected(null);
    setWrongPicks(new Set());
    setEasyMode(tier <= 2);
    setCombo(0);
    setMaxCombo(0);
    setScore(0);
    setResult(null);
    setFinishedAt(undefined);
    setSpeakingPassed(false);
    finishedRef.current = false;
  }

  function answer(option: string) {
    if (selected || !question || wrongPicks.has(option)) return;
    if (option !== question.answer) {
      if (wrongPicks.size === 0) {
        saveMistake(question.item.en, question.item.zh);
        recordMistake({
          dedupeKey: `sentence:${stage.id}:${question.item.en}:${question.kind}`,
          stageId: stage.id,
          kind: question.kind,
          prompt:
            question.kind === "blank"
              ? `${question.item.en.replace(question.item.blankWord ?? "", "＿＿＿＿")}（${question.item.zh}）`
              : question.kind === "reverse"
                ? `「${question.item.zh}」用英文怎麼說？`
                : `「${question.item.en}」是什麼意思？`,
          correctAnswer: question.answer,
          wrongAnswer: option,
          detailZh: `${question.item.en} = ${question.item.zh}${question.item.noteZh ? `。${question.item.noteZh}` : ""}`,
          options: question.options,
        });
      }
      setWrongPicks((prev) => new Set(prev).add(option));
      setCombo(0);
      setEasyMode(true);
      playSound("wrong");
      buzz(40);
      return;
    }
    markCorrect(option);
  }

  function markCorrect(option: string) {
    if (!question) return;
    setSelected(option);
    if (wrongPicks.size > 0 && index < total)
      setReviewQueue((prev) => [...prev, question]);
    speak(question.item.en, 0.9);
    if (wrongPicks.size === 0) {
      const nextCombo = combo + 1;
      setCombo(nextCombo);
      setMaxCombo((m) => Math.max(m, nextCombo));
      if (!isReview) setScore((s) => s + 1);
      if (nextCombo >= 4) setEasyMode(false);
    }
    playSound("correct");
    buzz(25);
  }

  function buildWrong() {
    if (wrongPicks.size === 0 && question) {
      saveMistake(question.item.en, question.item.zh);
      recordMistake({
        dedupeKey: `sentence:${stage.id}:${question.item.en}:build`,
        stageId: stage.id,
        kind: "build",
        prompt: `用英文說：「${question.item.zh}」`,
        correctAnswer: question.item.en,
        detailZh: `${question.item.en} = ${question.item.zh}${question.item.noteZh ? `。${question.item.noteZh}` : ""}`,
        options: [],
      });
    }
    setWrongPicks((prev) => new Set(prev).add(`__build${prev.size}`));
    setCombo(0);
    setEasyMode(true);
    playSound("wrong");
    buzz(40);
  }

  function submitCompletion() {
    complete.mutate(
      { levelId: stage.id, score, total, maxCombo, isBoss: false, attemptKey },
      {
        onSuccess: (res) => {
          setResult(res);
          playSound("win");
        },
      },
    );
  }

  const resubmittedRef = useRef(false);
  useEffect(() => {
    if (phase === "result" && !result && !resubmittedRef.current) {
      resubmittedRef.current = true;
      finishedRef.current = true;
      submitCompletion();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function exit() {
    if (phase === "result") clearSnapshot(snapKey);
    onExit();
  }

  function next() {
    clearSnapshot(snapKey);
    onNext?.();
  }

  function continueNext() {
    if (index + 1 >= allQuestions.length) {
      setPhase("result");
      setFinishedAt(Date.now());
      if (!finishedRef.current) {
        finishedRef.current = true;
        submitCompletion();
      }
      return;
    }
    setIndex((i) => i + 1);
    setSelected(null);
    setWrongPicks(new Set());
    setSpeakingPassed(false);
  }

  // Right on the first try: straight to the next question. After a wrong
  // pick the player repeats the sentence; passing that moves on too.
  useAutoAdvance(
    phase === "play" &&
      selected != null &&
      (wrongPicks.size === 0 || speakingPassed),
    continueNext,
    speakingPassed ? AUTO_NEXT_SPOKEN_MS : undefined,
  );

  if (phase === "learn") {
    const keyWords = Array.from(
      new Set(
        items
          .map((item) => item.blankWord)
          .filter((w): w is string => w != null),
      ),
    );
    return (
      <LearnCards
        cards={keyWords.map((word) => ({
          en: word,
          zh:
            wordMeaning(
              word,
              items.find((item) => item.blankWord === word)?.en,
            ) ?? "",
          noteZh: items.find((item) => item.blankWord === word)?.noteZh,
        }))}
        title="先認識句子裡的新單詞"
        onDone={() => setPhase("play")}
        onExit={exit}
        persistKey={`learn:${stage.id}`}
      />
    );
  }

  if (phase === "result") {
    return (
      <ResultPanel
        emoji="🎉"
        title="短句關通過！"
        subtitle={`${stage.titleZh} · 第一次就答對 ${score}/${total} 題`}
        stars={result?.bestStars ?? result?.stars ?? 0}
        result={result}
        settleFailed={complete.isError && !result}
        onRetrySettle={submitCompletion}
      >
        <NextButtons result={result} nextLabel={nextLabel} onNext={onNext ? next : null} onRetry={restart} onExit={exit} nextLockedByStars={nextLockedByStars} />
      </ResultPanel>
    );
  }

  if (!question) return null;
  const visibleOptions = easyMode
    ? [
        question.answer,
        ...question.options.filter((o) => o !== question.answer).slice(0, 2),
      ].sort((a, b) => question.options.indexOf(a) - question.options.indexOf(b))
    : question.options;
  const showAnswerHint = wrongPicks.size >= 2;
  const blanked =
    question.kind === "blank" && question.item.blankWord
      ? question.item.en.replace(
          new RegExp(
            `\\b${question.item.blankWord.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`,
            "i",
          ),
          "＿＿＿＿",
        )
      : question.item.en;

  return (
    <div className="px-4 pb-16 pt-3">
      <StageHeader stage={stage} onExit={exit} combo={combo} progress={index} total={allQuestions.length} />
      <div key={index} className="anim-pop mt-5">
        <p className="text-sm font-bold text-[var(--dim)]">
          第 {index + 1}/{allQuestions.length} 題{isReview ? " · 🔁 複習題" : ""} ·{" "}
          {question.kind === "blank"
            ? "選出正確的單字填入空格"
            : question.kind === "build"
              ? "點字塊拼出這句英文"
              : question.kind === "reverse"
                ? "這句中文用英文怎麼說？"
                : "這句話是什麼意思？"}
        </p>
        {question.kind === "build" || question.kind === "reverse" ? (
          <p className="mt-2 text-3xl font-black leading-snug">{question.item.zh}</p>
        ) : (
        <div className="mt-2 flex items-start gap-3">
          <TappableSentence
            text={blanked}
            className="flex-1 text-3xl font-black leading-snug"
          />
          {question.kind === "meaning" && (
            <SpeakButtons text={question.item.en} />
          )}
        </div>
        )}
        {question.kind === "blank" && (
          <p className="mt-1 text-sm text-[var(--dim)]">中文：{question.item.zh}</p>
        )}
        {question.kind !== "build" && question.kind !== "reverse" && (
          <p className="mt-1 text-xs font-semibold text-[var(--dim)]">
            不懂的單詞點一下就看得到中文，不扣分
          </p>
        )}
        {question.kind === "build" && !selected && (
          <BuildSentence
            key={`${index}-${question.item.en}`}
            words={question.options}
            answer={question.answer}
            disabled={selected != null}
            onCorrect={() => markCorrect(question.answer)}
            onWrong={buildWrong}
            persistKey={`build:${stage.id}:${question.item.en}`}
          />
        )}
        {wrongPicks.size > 0 && !selected && (
          <p className="anim-pop mt-3 rounded-2xl bg-[var(--surface-alt)] p-3 text-sm font-semibold" role="status">
            💡 沒關係，再試一次！
            {question.item.noteZh ? ` ${question.item.noteZh}。` : ""}
            {showAnswerHint && (
              <span className="mt-1 block font-black text-[var(--green-dark)]">
                {question.kind === "build"
                  ? `提示：第一個字是「${question.item.en.split(/\s+/)[0]}」，照中文意思排排看。`
                  : "答案就是發光的那個，點它就可以繼續 👇"}
              </span>
            )}
          </p>
        )}
        {question.kind !== "build" && (
        <div className="mt-5 grid grid-cols-2 gap-2.5">
          {visibleOptions.map((option) => {
            const isWrongPick = wrongPicks.has(option);
            const isAnswer = option === question.answer;
            const state = selected
              ? isAnswer
                ? "bg-[var(--green)] text-white shadow-[0_3px_0_var(--green-dark)]"
                : "bg-[var(--surface)] opacity-45 shadow-[0_3px_0_var(--border)]"
              : isWrongPick
                ? "anim-shake bg-[var(--surface)] opacity-40 shadow-[0_3px_0_var(--border)] line-through"
                : showAnswerHint && isAnswer
                  ? "anim-pulse-ring bg-[var(--surface)] shadow-[0_3px_0_var(--green)] ring-2 ring-[var(--green)]"
                  : "bg-[var(--surface)] shadow-[0_3px_0_var(--border)]";
            return (
              <div
                key={option}
                className={`flex items-center gap-1.5 ${option.length > 20 ? "col-span-2" : ""}`}
              >
              <button
                type="button"
                disabled={selected != null || isWrongPick}
                onClick={() => answer(option)}
                className={`flex min-h-12 flex-1 items-center gap-1.5 rounded-2xl px-3 py-2.5 text-left text-base font-bold transition ${state}`}
              >
                <span className={question.kind === "blank" || question.kind === "reverse" ? "font-en flex-1" : "flex-1"}>
                  {option}
                </span>
                {selected != null && isAnswer && <Check size={20} strokeWidth={3} />}
              </button>
              {question.kind === "reverse" && (
                <SpeakButtons text={option} small />
              )}
              </div>
            );
          })}
        </div>
        )}
      </div>

      {selected != null && wrongPicks.size > 0 && (
        <>
          <SpeakingPractice
            key={`${index}-${question.item.en}`}
            target={question.item.en}
            onPass={() => setSpeakingPassed(true)}
            onRetry={() => setSpeakingPassed(false)}
          />
          <div
            className="anim-pop mt-5 rounded-3xl bg-[#d7ffb8] p-4 text-[#2b5c00]"
            role="status"
          >
            <div className="mb-2">
              <MascotSay mood="cheer" size={46} text={cheerLine(index)} />
            </div>
            <p className="text-lg font-black">
              ✅ 對了！記住整句就好。
            </p>
            <p className="font-en mt-1 text-lg font-bold">{question.item.en}</p>
            <p className="text-sm font-semibold opacity-85">
              {question.item.zh}
              {question.item.noteZh ? ` · ${question.item.noteZh}` : ""}
            </p>
            <div className="mt-2">
              <SpeakButtons text={question.item.en} small />
            </div>
          </div>
          <StickyFooter scrollIntoView>
            <button
              type="button"
              onClick={continueNext}
              className="btn-game w-full rounded-full bg-[var(--green)] py-3.5 text-lg font-black text-white"
            >
              {index + 1 >= allQuestions.length ? "完成關卡 🎁" : "繼續 →"}
            </button>
          </StickyFooter>
        </>
      )}
    </div>
  );
}

// ---------------- learn-in-game cards & tappable words ----------------

export interface LearnCard {
  en: string;
  zh: string;
  noteZh?: string;
  exampleEn?: string;
}

/** New words/phrases taught inside the game, one card at a time. */
export function LearnCards({
  cards,
  title,
  onDone,
  onExit,
  onCardSeen,
  persistKey,
}: {
  cards: LearnCard[];
  title: string;
  onDone: () => void;
  onExit: () => void;
  onCardSeen?: (card: LearnCard) => void;
  /** Remembers which card the player was on across idle/reload/leave. */
  persistKey?: string;
}) {
  const [quiet] = useQuietMode();
  const [index, setIndex] = useState(() => {
    if (!persistKey) return 0;
    const snap = readSnapshot<{ index: number }>(persistKey);
    return snap && snap.index > 0 && snap.index < cards.length
      ? snap.index
      : 0;
  });
  const [spokenPassed, setSpokenPassed] = useState(false);
  const card = cards[index];

  useWriteSnapshot(persistKey ?? "learn:none", { index }, !!persistKey);

  function done() {
    if (persistKey) clearSnapshot(persistKey);
    onDone();
  }

  useEffect(() => {
    setSpokenPassed(false);
    if (card) {
      const t = setTimeout(() => speak(card.en, 0.85), 350);
      return () => clearTimeout(t);
    }
    // Keyed by the word, not the object: parents rebuild the card list on
    // every render, which replayed the audio and dropped "唸對了".
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [index, card?.en]);

  const last = index + 1 >= cards.length;
  function advanceCard() {
    if (!card) return;
    playSound("click");
    onCardSeen?.(card);
    // Taught single words join the word book / vocabulary total.
    recordLearnedWord(card.en, card.zh, card.exampleEn ?? "");
    if (last) done();
    else setIndex((i) => i + 1);
  }
  // Said it right: next card by itself. Practising again cancels that.
  useAutoAdvance(spokenPassed, advanceCard, AUTO_NEXT_SPOKEN_MS);

  if (!card) return null;

  return (
    <div className="px-4 pb-16 pt-3">
      <div className="flex items-center gap-3">
        <button
          type="button"
          aria-label="離開關卡"
          onClick={onExit}
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[var(--surface)] text-[var(--dim)] shadow-sm"
        >
          <X size={20} />
        </button>
        <div className="flex flex-1 items-center justify-center gap-1.5" aria-label="學習進度">
          {cards.map((_, i) => (
            <span
              key={i}
              className={`h-2.5 rounded-full transition-all ${
                i < index
                  ? "w-6 bg-[var(--green)]"
                  : i === index
                    ? "w-6 bg-[var(--gold)]"
                    : "w-2.5 bg-[var(--surface-alt)]"
              }`}
            />
          ))}
        </div>
        <span className="shrink-0 text-sm font-bold text-[var(--dim)]">
          {index + 1}/{cards.length}
        </span>
      </div>

      <div className="mx-auto mt-5 max-w-md">
        <MascotSay
          mood={quiet ? "quiet" : "cheer"}
          size={56}
          text={`✨ ${title} · 先認識它，等一下馬上用，不會考沒教過的喔！`}
        />
      </div>
      <div
        key={index}
        className="anim-pop mx-auto mt-3 max-w-md rounded-3xl bg-[var(--surface)] p-6 text-center shadow-sm"
      >
        <p className="font-en text-4xl font-black leading-tight">{card.en}</p>
        <p className="mt-2 text-2xl font-black text-[var(--teal)]">{card.zh}</p>
        {card.noteZh && (
          <p className="mt-2 text-sm text-[var(--dim)]">💡 {card.noteZh}</p>
        )}
        <div className="mt-5 flex flex-wrap justify-center gap-2">
          <button
            type="button"
            aria-label={`播放發音：${card.en}`}
            onClick={() => speak(card.en, 0.9, true)}
            className="btn-game flex items-center gap-2 rounded-full bg-[var(--blue)] px-5 py-3 font-black text-white"
          >
            <Volume2 size={20} /> 聽發音
          </button>
          <button
            type="button"
            onClick={() => speak(card.en, 0.6, true)}
            className="btn-game rounded-full bg-[var(--surface-alt)] px-5 py-3 font-bold"
          >
            🐢 慢速
          </button>
          {card.exampleEn && card.exampleEn !== card.en && (
            <span className="flex items-center gap-1 text-sm font-bold text-[var(--dim)]">
              例句
              <SpeakButtons text={card.exampleEn} small />
            </span>
          )}
        </div>
        <SpeakingPractice
          key={`${index}-${card.en}`}
          target={card.en}
          onPass={() => setSpokenPassed(true)}
          onRetry={() => setSpokenPassed(false)}
        />
      </div>

      <StickyFooter>
      <button
        type="button"
        onClick={advanceCard}
        className="btn-game mx-auto block w-full max-w-md rounded-full bg-[var(--green)] py-4 text-lg font-black text-white"
      >
        {spokenPassed
          ? last
            ? "✅ 唸對了，開始小挑戰 →"
            : "✅ 唸對了，下一個 →"
          : last
            ? "認識了，開始小挑戰 →"
            : "認識了，下一個 →"}
      </button>
      </StickyFooter>
    </div>
  );
}

/** English sentence where every word can be tapped to see its Chinese meaning. */
export function TappableSentence({
  text,
  onLookup,
  className = "",
}: {
  text: string;
  onLookup?: () => void;
  className?: string;
}) {
  const [gloss, setGloss] = useState<string | null>(null);
  const tokens = text.split(/(\s+)/);
  return (
    <span className={className}>
      {tokens.map((token, i) => {
        const clean = token.replace(/[^A-Za-z']/g, "").toLowerCase();
        if (!clean) return <span key={i}>{token}</span>;
        return (
          <button
            key={i}
            type="button"
            aria-label={`查看單詞意思：${clean}`}
            onClick={() => {
              onLookup?.();
              speak(clean, 0.85);
              const meaning = wordMeaning(clean, text);
              setGloss(
                meaning
                  ? `${clean} = ${meaning}`
                  : `${clean}：先記住整句的意思就好`,
              );
            }}
            className="font-en rounded-md px-0.5 underline decoration-dotted decoration-[var(--blue)] decoration-2 underline-offset-4 active:bg-[var(--surface-alt)]"
          >
            {token}
          </button>
        );
      })}
      {gloss && (
        <span
          className="anim-pop mt-2 block rounded-xl bg-[var(--surface-alt)] px-3 py-2 text-sm font-bold text-[var(--teal)]"
          role="status"
        >
          💡 {gloss}
        </span>
      )}
    </span>
  );
}
