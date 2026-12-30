import { useState, type ReactNode } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  BookOpen,
  Check,
  ChevronRight,
  Compass,
  Dumbbell,
  Gamepad2,
  Gauge,
  Languages,
  Map as MapIcon,
  NotebookPen,
  RotateCcw,
  Shuffle,
  Sparkles,
  UserRound,
  type LucideIcon,
} from "lucide-react";
import { api, type ApiResponse } from "./api";
import { readableError } from "./errors";
import { FACTS, factIndexFor, type Fact } from "./facts";
import {
  AchievementsPanel,
  QuestsPanel,
  Stars,
  TappableSentence,
  buzz,
  playSound,
  recordLearnedWord,
  showReward,
  useGame,
} from "./game";
import { SpeakButtons } from "./speech";

export type Tab = "home" | "explore" | "practice" | "me";

type Home = ApiResponse<typeof api, "getHome">;
type Lesson = NonNullable<Home["lesson"]>;
type Game = NonNullable<ReturnType<typeof useGame>["data"]>;

const TABS: { id: Tab; label: string; icon: LucideIcon }[] = [
  { id: "home", label: "學習", icon: MapIcon },
  { id: "explore", label: "新知", icon: Compass },
  { id: "practice", label: "練習", icon: Dumbbell },
  { id: "me", label: "我的", icon: UserRound },
];

export function TabBar({
  tab,
  badges,
  onChange,
}: {
  tab: Tab;
  /** Tabs with something waiting; the text is read to screen readers. */
  badges: Partial<Record<Tab, string>>;
  onChange: (tab: Tab) => void;
}) {
  return (
    <nav
      aria-label="主選單"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-[var(--border)] bg-[var(--surface)]"
      style={{
        paddingBottom:
          "max(var(--bottom-padding, 0px), var(--twsa-safe-area-inset-bottom, 0px))",
      }}
    >
      <div className="mx-auto grid max-w-2xl grid-cols-4">
        {TABS.map(({ id, label, icon: Icon }) => {
          const active = id === tab;
          return (
            <button
              key={id}
              type="button"
              aria-current={active ? "page" : undefined}
              onClick={() => {
                playSound("click");
                onChange(id);
              }}
              className={`flex min-h-14 flex-col items-center justify-center gap-0.5 text-xs font-bold ${
                active ? "text-[var(--teal)]" : "text-[var(--dim)]"
              }`}
            >
              <span
                className={`relative rounded-full px-4 py-0.5 transition-colors ${
                  active ? "bg-[var(--surface-alt)]" : ""
                }`}
              >
                <Icon size={22} strokeWidth={active ? 2.5 : 2} aria-hidden />
                {badges[id] && (
                  <span className="absolute right-2 top-0 h-2.5 w-2.5 rounded-full border-2 border-[var(--surface)] bg-[var(--accent)]">
                    <span className="sr-only">{badges[id]}</span>
                  </span>
                )}
              </span>
              {label}
            </button>
          );
        })}
      </div>
    </nav>
  );
}

function Row({
  icon: Icon,
  title,
  detail,
  trailing,
  danger = false,
  onClick,
}: {
  icon: LucideIcon;
  title: string;
  detail: string;
  trailing?: ReactNode;
  danger?: boolean;
  onClick: () => void;
}) {
  return (
    <li className="border-b border-[var(--border)] last:border-0">
      <button
        type="button"
        onClick={() => {
          playSound("click");
          onClick();
        }}
        className="flex min-h-16 w-full items-center gap-3 px-4 py-3 text-left active:bg-[var(--surface-alt)]"
      >
        <Icon
          size={22}
          aria-hidden
          className={`shrink-0 ${danger ? "text-[var(--accent)]" : "text-[var(--teal)]"}`}
        />
        <span className="min-w-0 flex-1">
          <span className={`block text-base font-bold ${danger ? "text-[var(--accent)]" : ""}`}>
            {title}
          </span>
          <span className="block text-sm text-[var(--dim)]">{detail}</span>
        </span>
        {trailing}
        <ChevronRight size={18} aria-hidden className="shrink-0 text-[var(--dim)]" />
      </button>
    </li>
  );
}

const LIST = "mt-3 overflow-hidden rounded-2xl bg-[var(--surface)] shadow-sm";

// ---------------- 練習 ----------------

export function PracticeTab({
  pendingMistakes,
  learnedTotal,
  dueCount,
  onReview,
  onMistakes,
  onWordBook,
  onWordGame,
}: {
  pendingMistakes: number;
  learnedTotal: number;
  dueCount: number;
  onReview: () => void;
  onMistakes: () => void;
  onWordBook: () => void;
  onWordGame: () => void;
}) {
  const count = (n: number) => (
    <span className="shrink-0 rounded-full bg-[var(--accent)] px-2 py-0.5 text-xs font-bold text-[var(--on-accent)]">
      {n}
    </span>
  );
  return (
    <div className="px-4 pt-4">
      <h1 className="text-2xl font-black">練習</h1>
      <p className="mt-1 text-sm text-[var(--dim)]">
        學過的東西過幾天再看一次，才會真的記住。
      </p>
      <ul className={LIST}>
        {learnedTotal + dueCount > 0 && (
          <Row
            icon={RotateCcw}
            title="今日複習"
            detail={
              dueCount > 0
                ? `${dueCount} 個單字到期了，先複習這些`
                : "沒有到期的單字，抽幾個學過的來練"
            }
            trailing={dueCount > 0 ? count(dueCount) : undefined}
            onClick={onReview}
          />
        )}
        <Row
          icon={NotebookPen}
          title="錯題集"
          detail={pendingMistakes > 0 ? "答錯的題目再練一次" : "目前沒有待複習的錯題"}
          trailing={pendingMistakes > 0 ? count(pendingMistakes) : undefined}
          onClick={onMistakes}
        />
        <Row
          icon={BookOpen}
          title="單詞練習本"
          detail={`累計 ${learnedTotal} 個單詞`}
          onClick={onWordBook}
        />
        <Row
          icon={Gamepad2}
          title="單詞遊戲"
          detail="選意思、配對、拼字"
          onClick={onWordGame}
        />
      </ul>
    </div>
  );
}

// ---------------- 我的 ----------------

export function MeTab({
  game,
  learnedTotal,
  clearedCount,
  onRetakePlacement,
  onReset,
}: {
  game: Game;
  learnedTotal: number;
  clearedCount: number;
  onRetakePlacement: () => void;
  onReset: () => void;
}) {
  const stats: [string, number][] = [
    ["連續天數", game.streak],
    ["學會單詞", learnedTotal],
    ["通過關卡", clearedCount],
  ];
  return (
    <div className="space-y-4 px-4 pt-4">
      <h1 className="text-2xl font-black">我的</h1>
      <dl className="grid grid-cols-3 rounded-2xl bg-[var(--surface)] py-4 shadow-sm">
        {stats.map(([label, value]) => (
          <div key={label} className="flex flex-col-reverse text-center">
            <dt className="text-sm text-[var(--dim)]">{label}</dt>
            <dd className="text-4xl font-black tabular-nums">{value}</dd>
          </div>
        ))}
      </dl>
      <QuestsPanel game={game} />
      <AchievementsPanel game={game} />
      <section aria-label="設定">
        <h2 className="text-lg font-bold">設定</h2>
        <ul className={LIST}>
          <Row
            icon={Gauge}
            title="重新測程度"
            detail="調整題目難度，不影響關卡進度"
            onClick={onRetakePlacement}
          />
          <Row
            icon={RotateCcw}
            title="全部重置"
            detail="清空所有進度，從第 1 關開始"
            danger
            onClick={onReset}
          />
        </ul>
      </section>
    </div>
  );
}

// ---------------- 新知 ----------------

/** English lines with audio, tap-a-word help and Chinese on demand. */
export function ReadingLines({ lines }: { lines: { en: string; zh: string }[] }) {
  const [showZh, setShowZh] = useState(false);
  return (
    <div>
      <ul className="space-y-3">
        {lines.map((line, i) => (
          <li key={i} className="flex items-start gap-2">
            <div className="min-w-0 flex-1">
              <TappableSentence
                text={line.en}
                className="font-en text-xl font-semibold leading-relaxed"
              />
              {showZh && <p className="mt-0.5 text-base text-[var(--dim)]">{line.zh}</p>}
            </div>
            <SpeakButtons text={line.en} small />
          </li>
        ))}
      </ul>
      <button
        type="button"
        aria-pressed={showZh}
        onClick={() => setShowZh((v) => !v)}
        className="mt-3 inline-flex min-h-11 items-center gap-1.5 rounded-full bg-[var(--surface-alt)] px-4 text-sm font-bold"
      >
        <Languages size={16} aria-hidden /> {showZh ? "隱藏中文" : "看中文"}
      </button>
    </div>
  );
}

function FactCard({ fact, options, onNext }: { fact: Fact; options: string[]; onNext: () => void }) {
  const queryClient = useQueryClient();
  const [wrong, setWrong] = useState<string[]>([]);
  const [done, setDone] = useState(false);

  function answer(option: string) {
    if (done || wrong.includes(option)) return;
    if (option !== fact.word.zh) {
      setWrong((prev) => [...prev, option]);
      playSound("wrong");
      buzz(40);
      return;
    }
    setDone(true);
    playSound("correct");
    recordLearnedWord(fact.word.en, fact.word.zh, fact.lines[0]?.en ?? "");
    api
      .awardXp({ kind: "reading", eventKey: fact.id })
      .then((res) => {
        if (res.xpAwarded > 0) showReward(res.xpAwarded, "讀完新知");
        queryClient.invalidateQueries({ queryKey: ["game"] });
        queryClient.invalidateQueries({ queryKey: ["home"] });
        queryClient.invalidateQueries({ queryKey: ["wordbook"] });
      })
      .catch(() => {});
  }

  return (
    <article className="rounded-3xl bg-[var(--surface)] p-5 shadow-sm">
      <div className="flex items-start gap-3">
        <span className="text-5xl" aria-hidden>{fact.emoji}</span>
        <div>
          <p className="text-sm font-bold text-[var(--teal)]">{fact.topicZh}</p>
          <h2 className="text-2xl font-black leading-tight">{fact.titleZh}</h2>
        </div>
      </div>
      <div className="mt-4">
        <ReadingLines lines={fact.lines} />
      </div>
      <div className="mt-5 border-t border-[var(--border)] pt-4">
        <p className="text-base font-bold">
          <span className="font-en">{fact.word.en}</span> 是什麼意思？
        </p>
        <div className="mt-2 grid grid-cols-3 gap-2">
          {options.map((option) => (
            <button
              key={option}
              type="button"
              disabled={done || wrong.includes(option)}
              onClick={() => answer(option)}
              className={`flex min-h-12 items-center justify-center gap-1 rounded-2xl px-2 text-base font-bold ${
                done && option === fact.word.zh
                  ? "bg-[var(--green)] text-white"
                  : wrong.includes(option)
                    ? "bg-[var(--surface-alt)] line-through opacity-50"
                    : "bg-[var(--surface-alt)]"
              }`}
            >
              {option}
              {done && option === fact.word.zh && <Check size={18} aria-hidden />}
            </button>
          ))}
        </div>
        <p className="mt-2 min-h-5 text-sm text-[var(--dim)]" role="status">
          {done
            ? `學會了，「${fact.word.en}」已加進單詞練習本。`
            : wrong.length > 0
              ? "再看一次上面的句子，點單字可以看意思。"
              : ""}
        </p>
      </div>
      <button
        type="button"
        onClick={onNext}
        className={`mt-2 flex min-h-12 w-full items-center justify-center gap-2 rounded-full text-base font-bold ${
          done ? "btn-game bg-[var(--green)] text-white" : "bg-[var(--surface-alt)]"
        }`}
      >
        <Shuffle size={18} aria-hidden /> 看下一則
      </button>
    </article>
  );
}

/** The word's meaning among two others, in an order fixed per fact. */
function factOptions(index: number): string[] {
  const at = (i: number) => FACTS[i % FACTS.length]?.word.zh ?? "";
  const options = [at(index), at(index + 7), at(index + 13)];
  return options.map((_, i) => options[(i + index) % 3] ?? "");
}

export function ExploreTab({
  home,
  generating,
  generateError,
  onGenerate,
  onPlayLesson,
}: {
  home: Home;
  generating: boolean;
  generateError: unknown;
  onGenerate: () => void;
  onPlayLesson: () => void;
}) {
  const [offset, setOffset] = useState(0);
  const [openDate, setOpenDate] = useState<string | null>(null);
  const index = (factIndexFor(home.today) + offset) % FACTS.length;
  const fact = FACTS[index];
  const lesson = home.lesson;

  return (
    <div className="px-4 pt-4">
      <h1 className="text-2xl font-black">新知</h1>
      <p className="mt-1 text-sm text-[var(--dim)]">用簡單的英文，每天認識一件新鮮事。</p>

      <section className="mt-3" aria-label="今日小知識">
        {fact && (
          <FactCard
            key={fact.id}
            fact={fact}
            options={factOptions(index)}
            onNext={() => setOffset((o) => o + 1)}
          />
        )}
      </section>

      <section className="mt-6" aria-label="今日副本">
        <h2 className="flex items-center gap-1.5 text-lg font-bold">
          <Sparkles size={18} aria-hidden className="text-[var(--gold-dark)]" /> 今日副本
        </h2>
        <div className="mt-2 rounded-2xl bg-[var(--surface)] p-4 shadow-sm">
          {lesson ? (
            <>
              <p className="text-xl font-black">{lesson.themeZh}</p>
              <p className="mt-1 text-base text-[var(--dim)]">{lesson.introZh}</p>
              {lesson.completed ? (
                <button
                  type="button"
                  onClick={() => setOpenDate(openDate === lesson.date ? null : lesson.date)}
                  className="mt-3 min-h-11 w-full rounded-full bg-[var(--surface-alt)] font-bold"
                >
                  {openDate === lesson.date ? "收起" : "✓ 今天完成了，再讀一次"}
                </button>
              ) : (
                <button
                  type="button"
                  onClick={onPlayLesson}
                  className="btn-game mt-3 min-h-12 w-full rounded-full bg-[var(--green)] text-lg font-black text-white"
                >
                  開始，新單字加短文
                </button>
              )}
              {openDate === lesson.date && <LessonReading lesson={lesson} />}
            </>
          ) : generating ? (
            <p className="text-base text-[var(--dim)]" role="status">
              正在準備今天的主題，通常不到一分鐘。先讀上面的小知識吧。
            </p>
          ) : (
            <>
              <p className="text-base">
                今天的副本沒有產生成功。
                {readableError(generateError) ?? "可能是網路或 AI 服務暫時有問題。"}
              </p>
              <button
                type="button"
                onClick={onGenerate}
                className="btn-game mt-3 min-h-11 rounded-full bg-[var(--gold)] px-5 font-black text-[#7a5800]"
              >
                再試一次
              </button>
            </>
          )}
        </div>
      </section>

      {home.recentLessons.length > 0 && (
        <section className="mt-6" aria-label="過去的副本">
          <h2 className="text-lg font-bold">過去的副本</h2>
          <ul className={LIST}>
            {home.recentLessons.map((past) => (
              <li key={past.date} className="border-b border-[var(--border)] last:border-0">
                <button
                  type="button"
                  aria-expanded={openDate === past.date}
                  onClick={() => setOpenDate(openDate === past.date ? null : past.date)}
                  className="flex min-h-14 w-full items-center gap-3 px-4 py-2 text-left"
                >
                  <span className="min-w-0 flex-1">
                    <span className="block text-base font-bold">{past.themeZh}</span>
                    <span className="block text-sm text-[var(--dim)]">
                      {past.date}
                      {past.completed ? "・已完成" : "・沒玩到，可以補讀"}
                    </span>
                  </span>
                  <ChevronRight
                    size={18}
                    aria-hidden
                    className={`text-[var(--dim)] transition-transform ${openDate === past.date ? "rotate-90" : ""}`}
                  />
                </button>
                {openDate === past.date && (
                  <div className="px-4 pb-4">
                    <PastLesson date={past.date} />
                  </div>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

function PastLesson({ date }: { date: string }) {
  const query = useQuery({
    queryKey: ["lesson", date],
    queryFn: () => api.getLesson({ date }),
  });
  if (query.isPending) return <p className="text-sm text-[var(--dim)]">載入中…</p>;
  if (!query.data?.lesson) {
    return <p className="text-sm text-[var(--accent)]">載入失敗，收起後再點一次。</p>;
  }
  return <LessonReading lesson={query.data.lesson} />;
}

/** The lesson's short text, words and tip: used in the lesson and as archive. */
export function LessonReading({
  lesson,
  showWords = true,
}: {
  lesson: Lesson;
  showWords?: boolean;
}) {
  return (
    <div className="mt-3 space-y-4">
      <ReadingLines lines={lesson.sentences} />
      {showWords && (
        <ul className="space-y-1.5">
          {lesson.vocab.map((v) => (
            <li key={v.word} className="flex items-center gap-2 text-base">
              <span className="font-en font-bold">{v.word}</span>
              <span className="min-w-0 flex-1 text-[var(--dim)]">{v.meaningZh}</span>
              <SpeakButtons text={v.word} small />
            </li>
          ))}
        </ul>
      )}
      <p className="rounded-2xl bg-[var(--surface-alt)] p-3 text-base leading-relaxed">
        💡 {lesson.tipZh}
      </p>
      <p className="text-xs text-[var(--dim)]">
        這篇由 AI 撰寫，重要的資訊請再查證。
      </p>
    </div>
  );
}

// ---------------- 學習：下一關 ----------------

export function NextStageCard({
  number,
  kindLabel,
  title,
  description,
  stars,
  unitCleared,
  unitTotal,
  onPlay,
}: {
  number: number;
  kindLabel: string;
  title: string;
  description: string;
  stars: number;
  unitCleared: number;
  unitTotal: number;
  onPlay: () => void;
}) {
  const needsStars = stars >= 1 && stars < 3;
  return (
    <section
      aria-label="下一關"
      className="rounded-3xl bg-[var(--hero)] p-5 text-white"
    >
      <p className="text-sm font-bold opacity-75">
        第 {number} 關，{kindLabel}
      </p>
      <h2 className="mt-1 text-4xl font-black leading-tight">{title}</h2>
      <p className="mt-1 text-base opacity-85">{description}</p>
      {needsStars && (
        <div className="mt-2 flex items-center gap-2 text-sm font-bold">
          <Stars count={stars} size={18} /> 再拿 {3 - stars} 星就解鎖下一關
        </div>
      )}
      <div className="mt-4 flex items-center gap-3">
        <div className="h-2 flex-1 overflow-hidden rounded-full bg-current/20">
          <div
            className="h-full rounded-full bg-[var(--green)]"
            style={{ width: `${unitTotal ? (unitCleared / unitTotal) * 100 : 0}%` }}
          />
        </div>
        <span className="text-sm font-bold tabular-nums opacity-85">
          本單元 {unitCleared}/{unitTotal}
        </span>
      </div>
      <button
        type="button"
        onClick={() => {
          playSound("click");
          onPlay();
        }}
        className="btn-game mt-4 min-h-13 w-full rounded-full bg-[var(--green)] py-3.5 text-xl font-black text-white"
      >
        {needsStars ? "重玩衝三星" : number === 1 ? "開始第一關" : "繼續冒險"}
      </button>
    </section>
  );
}
