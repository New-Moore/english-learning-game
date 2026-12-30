import { useMemo, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, Flame, Search, Trash2 } from "lucide-react";
import { api, type ApiResponse } from "./api";
import { ALL_WORDS } from "./data";
import {
  MascotSay,
  TappableSentence,
  buzz,
  playSound,
  recordMistake,
  showReward,
  AUTO_NEXT_SHORT_MS,
  AutoNextFooter,
  useAutoAdvance,
} from "./game";
import { SpeakButtons, useQuietMode } from "./speech";
import { StickyFooter } from "./footer";

type Mistake = ApiResponse<typeof api, "listMistakes">["items"][number];
type LearnedWord = ApiResponse<typeof api, "getWordBook">["words"][number];

function shuffle<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j] as T, copy[i] as T];
  }
  return copy;
}

function BackBar({ title, onExit }: { title: string; onExit: () => void }) {
  return (
    <div className="flex items-center gap-2">
      <button
        type="button"
        onClick={onExit}
        className="rounded-full bg-[var(--surface-alt)] px-3 py-1.5 text-sm font-medium"
      >
        ← 返回
      </button>
      <h1 className="text-xl font-black">{title}</h1>
    </div>
  );
}

// ---------------- 錯題集 ----------------

export function MistakesPage({ onExit }: { onExit: () => void }) {
  const queryClient = useQueryClient();
  const query = useQuery({
    queryKey: ["mistakes"],
    queryFn: () => api.listMistakes({}),
  });
  const [filter, setFilter] = useState<"pending" | "mastered" | "all">("pending");
  const [practicingId, setPracticingId] = useState<number | null>(null);
  const [notice, setNotice] = useState("");

  const invalidate = () =>
    queryClient.invalidateQueries({ queryKey: ["mistakes"] });
  const resolve = useMutation({
    mutationFn: (args: { id: number; mastered: boolean }) =>
      api.resolveMistake(args),
    onSuccess: invalidate,
  });
  const remove = useMutation({
    mutationFn: (id: number) => api.deleteMistake({ id }),
    onSuccess: () => {
      setNotice("已從錯題集移除");
      invalidate();
    },
  });

  const items = query.data?.items ?? [];
  const shown = items.filter((i) =>
    filter === "all" ? true : filter === "mastered" ? i.mastered : !i.mastered,
  );
  const practicing = items.find((i) => i.id === practicingId) ?? null;

  if (practicing) {
    return (
      <MistakePractice
        key={practicing.id}
        item={practicing}
        allItems={items}
        onDone={(mastered) => {
          setPracticingId(null);
          setNotice(
            mastered
              ? "答對了！已標記為已掌握 🎉"
              : "這題先留在待複習，等一下再練一次就好。",
          );
          invalidate();
        }}
        onExit={() => setPracticingId(null)}
      />
    );
  }

  return (
    <div className="px-4 pb-16 pt-2">
      <BackBar title="📕 錯題集" onExit={onExit} />
      <p className="mt-2 text-sm text-[var(--dim)]">
        答錯過的題目都在這裡。重新練習答對，就會標記為已掌握。
      </p>
      {query.data && (
        <p className="mt-2 text-sm font-bold">
          待複習 {query.data.pendingCount} 題 · 已掌握 {query.data.masteredCount} 題
        </p>
      )}
      <div className="mt-3 flex gap-2" role="tablist" aria-label="錯題篩選">
        {(
          [
            ["pending", "待複習"],
            ["mastered", "已掌握"],
            ["all", "全部"],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={filter === id}
            onClick={() => setFilter(id)}
            className={`btn-game rounded-full px-4 py-2 text-sm font-black ${
              filter === id
                ? "bg-[var(--accent)] text-white"
                : "bg-[var(--surface)] shadow-sm"
            }`}
          >
            {label}
          </button>
        ))}
      </div>
      {notice && (
        <p className="mt-3 text-sm font-bold text-[var(--teal)]" role="status">
          {notice}
        </p>
      )}
      {query.isPending && (
        <p className="mt-10 text-center text-sm text-[var(--dim)]">載入錯題集…</p>
      )}
      {query.isError && (
        <p className="mt-10 text-center text-sm text-[var(--accent)]">
          載入失敗，請重新整理頁面。
        </p>
      )}
      {query.data && shown.length === 0 && (
        <div className="mt-10 text-center">
          <MascotSay
            mood="cheer"
            size={64}
            text={
              filter === "mastered"
                ? "還沒有已掌握的錯題，練一題就有了！"
                : "這裡空空的，代表最近都答對，太厲害了！🎉"
            }
          />
        </div>
      )}
      <ul className="mt-4 space-y-3">
        {shown.map((item) => (
          <li
            key={item.id}
            className="rounded-3xl bg-[var(--surface)] p-4 shadow-sm"
          >
            <div className="flex items-start justify-between gap-2">
              <p className="font-en text-lg font-semibold leading-relaxed">
                <TappableSentence text={item.prompt} />
              </p>
              <span className="shrink-0 rounded-full bg-[var(--surface-alt)] px-2 py-0.5 text-xs font-black text-[var(--dim)]">
                錯 {item.wrongCount} 次
              </span>
            </div>
            <div className="mt-1.5 flex flex-wrap items-center gap-2 text-sm">
              <span>
                <span className="font-bold text-[var(--green-dark)]">正確答案：</span>
                <span className="font-en font-semibold">{item.correctAnswer}</span>
              </span>
              {/[A-Za-z]/.test(item.correctAnswer) && (
                <SpeakButtons text={item.correctAnswer} small />
              )}
            </div>
            {item.detailZh && (
              <p className="mt-1 text-sm leading-relaxed text-[var(--dim)]">
                {item.detailZh}
              </p>
            )}
            <div className="mt-3 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => {
                  playSound("click");
                  setPracticingId(item.id);
                }}
                className="btn-game rounded-full bg-[var(--green)] px-4 py-2 text-sm font-black text-white"
              >
                ▶ 重新練習
              </button>
              <button
                type="button"
                onClick={() =>
                  resolve.mutate({ id: item.id, mastered: !item.mastered })
                }
                className="btn-game rounded-full bg-[var(--surface-alt)] px-4 py-2 text-sm font-bold"
              >
                {item.mastered ? "↩ 移回待複習" : "✓ 標記已掌握"}
              </button>
              <button
                type="button"
                aria-label="從錯題集移除"
                onClick={() => remove.mutate(item.id)}
                className="btn-game flex items-center gap-1 rounded-full bg-[var(--surface-alt)] px-3 py-2 text-sm font-bold text-[var(--accent)]"
              >
                <Trash2 size={15} /> 移除
              </button>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}

function MistakePractice({
  item,
  allItems,
  onDone,
  onExit,
}: {
  item: Mistake;
  allItems: Mistake[];
  onDone: (mastered: boolean) => void;
  onExit: () => void;
}) {
  const queryClient = useQueryClient();
  const options = useMemo(() => {
    if (item.options.length >= 2 && item.options.includes(item.correctAnswer)) {
      return shuffle(item.options);
    }
    const pool = shuffle(
      allItems
        .filter((i) => i.id !== item.id)
        .map((i) => i.correctAnswer)
        .filter((a) => a !== item.correctAnswer),
    );
    const generated = shuffle([item.correctAnswer, ...pool.slice(0, 3)]);
    return generated.length >= 2 ? generated : [];
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [item.id]);
  const [picked, setPicked] = useState<string | null>(null);
  const [wrongPicks, setWrongPicks] = useState<string[]>([]);
  const [revealed, setRevealed] = useState(false);

  function answer(option: string) {
    if (picked || wrongPicks.includes(option)) return;
    if (option !== item.correctAnswer) {
      if (wrongPicks.length === 0) {
        recordMistake({
          dedupeKey: item.dedupeKey,
          stageId: item.stageId,
          kind: item.kind,
          prompt: item.prompt,
          correctAnswer: item.correctAnswer,
          wrongAnswer: option,
          detailZh: item.detailZh,
          options: item.options,
        });
      }
      setWrongPicks((prev) => [...prev, option]);
      playSound("wrong");
      buzz(40);
      return;
    }
    setPicked(option);
    playSound("correct");
    buzz(25);
    // Finding it after a wrong pick isn't mastery yet: keep it pending.
    if (wrongPicks.length > 0) return;
    api
      .resolveMistake({ id: item.id, mastered: true })
      .then(() => queryClient.invalidateQueries({ queryKey: ["mistakes"] }))
      .catch(() => {});
  }

  // First-try correct: brief feedback, then straight back to the list.
  // A wrong pick first keeps the button so the explanation can be read.
  useAutoAdvance(
    picked != null && wrongPicks.length === 0,
    () => onDone(true),
    item.detailZh ? undefined : AUTO_NEXT_SHORT_MS,
  );

  return (
    <div className="px-4 pb-16 pt-2">
      <BackBar title="📕 錯題練習" onExit={onExit} />
      <div className="anim-pop mt-4 rounded-[var(--radius)] bg-[var(--surface)] p-4 shadow-sm">
        <p className="text-xs font-bold text-[var(--dim)]">
          這題之前錯了 {item.wrongCount} 次，這次一定可以！
        </p>
        <div className="mt-2 flex items-start gap-2">
          <p className="font-en flex-1 text-xl font-semibold leading-relaxed">
            <TappableSentence text={item.prompt} />
          </p>
          {/[A-Za-z]/.test(item.prompt) && (
            <SpeakButtons text={item.prompt} small />
          )}
        </div>
        <p className="mt-1 text-xs font-semibold text-[var(--dim)]">
          不懂的單詞點一下看中文，不扣分
        </p>
        {options.length >= 2 ? (
          <div className="mt-4 grid grid-cols-2 gap-2.5">
            {options.map((opt) => {
              const isCorrect = opt === item.correctAnswer;
              const isWrongPick = wrongPicks.includes(opt);
              const showHint =
                picked == null && wrongPicks.length >= 2 && isCorrect;
              return (
                <button
                  key={opt}
                  type="button"
                  disabled={picked != null || isWrongPick}
                  onClick={() => answer(opt)}
                  className={`font-en flex min-h-12 w-full items-center gap-1.5 rounded-2xl px-3 py-2.5 text-left text-base font-medium shadow-[0_3px_0_var(--border)] ${opt.length > 20 ? "col-span-2 " : ""}${
                    picked != null && isCorrect
                      ? "bg-[var(--green)] text-white"
                      : isWrongPick
                        ? "anim-shake bg-[var(--bg)] opacity-40 line-through"
                        : showHint
                          ? "anim-pulse-ring bg-[var(--bg)] ring-2 ring-[var(--green)]"
                          : "bg-[var(--bg)]"
                  }`}
                >
                  <span className="flex-1">{opt}</span>
                  {picked != null && isCorrect && (
                    <Check size={20} strokeWidth={3} />
                  )}
                </button>
              );
            })}
          </div>
        ) : (
          <div className="mt-4">
            {!revealed ? (
              <button
                type="button"
                onClick={() => setRevealed(true)}
                className="btn-game w-full rounded-full bg-[var(--gold)] py-3.5 font-black text-[#7a5800]"
              >
                先想一想，再看答案 👀
              </button>
            ) : (
              <>
                <div className="flex items-center gap-2 rounded-2xl bg-[#d7ffb8] p-4 text-[#2b5c00]">
                  <p className="font-en flex-1 text-lg font-bold">
                    {item.correctAnswer}
                  </p>
                  {/[A-Za-z]/.test(item.correctAnswer) && (
                    <SpeakButtons text={item.correctAnswer} small />
                  )}
                </div>
                <div className="mt-3 flex gap-2">
                  <button
                    type="button"
                    onClick={() => answer(item.correctAnswer)}
                    className="btn-game flex-1 rounded-full bg-[var(--green)] py-3 font-black text-white"
                  >
                    ✓ 我記得了
                  </button>
                  <button
                    type="button"
                    onClick={() => onDone(false)}
                    className="btn-game flex-1 rounded-full bg-[var(--surface-alt)] py-3 font-bold"
                  >
                    還不熟，留著複習
                  </button>
                </div>
              </>
            )}
          </div>
        )}
        {picked == null && wrongPicks.length > 0 && (
          <p className="mt-3 text-sm font-semibold text-[var(--dim)]" role="status">
            💡 沒關係，再試一次！
            {wrongPicks.length >= 2 ? "答案就是發光的那個。" : ""}
          </p>
        )}
      </div>
      {picked != null && (
        <>
          <div
            className="anim-pop mt-4 rounded-3xl bg-[#d7ffb8] p-4 text-[#2b5c00]"
            role="status"
          >
            <MascotSay mood="cheer" size={46} text={
                wrongPicks.length === 0
                  ? "答對了！這題你掌握了 🎉"
                  : "對了！先留在錯題集，下次一次答對就算掌握。"
              } />
            {item.detailZh && (
              <p className="mt-2 text-sm leading-relaxed">✅ {item.detailZh}</p>
            )}
          </div>
          {wrongPicks.length > 0 ? (
            <StickyFooter scrollIntoView>
              <button
                type="button"
                onClick={() => onDone(wrongPicks.length === 0)}
                className="btn-game w-full rounded-full bg-[var(--green)] py-3.5 text-lg font-black text-white"
              >
                回錯題集 →
              </button>
            </StickyFooter>
          ) : (
            <AutoNextFooter onNext={() => onDone(true)} />
          )}
        </>
      )}
    </div>
  );
}

// ---------------- 單詞練習本 + 詞彙累計量 ----------------

export function WordBookPage({
  onExit,
  onPlayGame,
}: {
  onExit: () => void;
  onPlayGame: () => void;
}) {
  const queryClient = useQueryClient();
  const [quiet] = useQuietMode();
  const query = useQuery({
    queryKey: ["wordbook"],
    queryFn: () => api.getWordBook({}),
  });
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<"all" | "reviewing" | "mastered">("all");
  const toggle = useMutation({
    mutationFn: (args: { id: number; mastered: boolean }) =>
      api.setWordMastered(args),
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: ["wordbook"] }),
  });

  const words = query.data?.words ?? [];
  const shown = words.filter((w) => {
    if (filter === "mastered" && !w.mastered) return false;
    if (filter === "reviewing" && w.mastered) return false;
    const q = search.trim().toLowerCase();
    return !q || w.word.toLowerCase().includes(q) || w.meaningZh.includes(q);
  });

  return (
    <div className="px-4 pb-16 pt-2">
      <BackBar title="📖 單詞練習本" onExit={onExit} />
      <section
        className="mt-4 rounded-3xl bg-[var(--ink)] p-5 text-[var(--on-ink)]"
        aria-label="詞彙累計量"
      >
        <p className="text-xs font-bold uppercase tracking-widest opacity-70">
          累計詞彙量
        </p>
        <p className="mt-1 text-5xl font-black">
          {query.data ? query.data.total : "…"}
          <span className="ml-2 text-lg font-bold opacity-80">個單詞</span>
        </p>
        {query.data && (
          <>
            <p className="mt-1 text-sm opacity-85">
              已掌握 {query.data.masteredCount} 個 · 複習中{" "}
              {query.data.total - query.data.masteredCount} 個
            </p>
            <div className="mt-3 h-3 overflow-hidden rounded-full bg-white/20">
              <div
                className="h-full rounded-full bg-[var(--green)] transition-all duration-500"
                style={{
                  width: `${
                    query.data.total
                      ? (query.data.masteredCount / query.data.total) * 100
                      : 0
                  }%`,
                }}
              />
            </div>
          </>
        )}
        <MascotSay
          dark
          mood={quiet ? "quiet" : "cheer"}
          size={52}
          text="每學一個新單詞，這裡就會多一個，看著它長大吧 🌱"
        />
        <button
          type="button"
          onClick={() => {
            playSound("click");
            onPlayGame();
          }}
          className="btn-game mt-4 w-full rounded-full bg-[var(--green)] py-3.5 text-lg font-black text-white"
        >
          🎮 用這些單詞玩遊戲
        </button>
      </section>

      <label className="mt-4 flex items-center gap-2 rounded-full bg-[var(--surface)] px-4 py-2 shadow-sm">
        <Search size={17} className="shrink-0 text-[var(--dim)]" />
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="搜尋單詞或中文意思"
          aria-label="搜尋單詞"
          className="w-full bg-transparent text-base outline-none"
        />
      </label>
      <div className="mt-3 flex gap-2" role="tablist" aria-label="單詞篩選">
        {(
          [
            ["all", "全部"],
            ["reviewing", "複習中"],
            ["mastered", "已掌握"],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={filter === id}
            onClick={() => setFilter(id)}
            className={`btn-game rounded-full px-4 py-2 text-sm font-black ${
              filter === id
                ? "bg-[var(--teal)] text-white"
                : "bg-[var(--surface)] shadow-sm"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {query.isPending && (
        <p className="mt-10 text-center text-sm text-[var(--dim)]">載入單詞本…</p>
      )}
      {query.isError && (
        <p className="mt-10 text-center text-sm text-[var(--accent)]">
          載入失敗，請重新整理頁面。
        </p>
      )}
      {query.data && words.length === 0 && (
        <p className="mt-10 text-center text-sm font-semibold text-[var(--dim)]">
          還沒有學到的單詞，先去闖一關，新單詞會自動收進來。
        </p>
      )}
      {query.data && words.length > 0 && shown.length === 0 && (
        <p className="mt-10 text-center text-sm font-semibold text-[var(--dim)]">
          找不到符合的單詞，換個關鍵字試試。
        </p>
      )}
      <ul className="mt-4 space-y-2.5">
        {shown.map((w) => (
          <li
            key={w.id}
            className="rounded-3xl bg-[var(--surface)] p-4 shadow-sm"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="font-en text-2xl font-bold leading-tight">
                  {w.word}
                  {w.mastered && (
                    <span className="ml-2 align-middle text-sm font-black text-[var(--green-dark)]">
                      ✓ 已掌握
                    </span>
                  )}
                </p>
                <p className="mt-0.5 font-semibold">{w.meaningZh}</p>
                {w.exampleEn && (
                  <p className="font-en mt-1 text-sm text-[var(--dim)]">
                    {w.exampleEn}
                  </p>
                )}
              </div>
              <SpeakButtons text={w.word} />
            </div>
            {w.exampleEn && (
              <div className="mt-1.5 flex items-center gap-1.5 text-xs font-bold text-[var(--dim)]">
                例句讀法
                <SpeakButtons text={w.exampleEn} small />
              </div>
            )}
            <button
              type="button"
              onClick={() =>
                toggle.mutate({ id: w.id, mastered: !w.mastered })
              }
              className="btn-game mt-2 rounded-full bg-[var(--surface-alt)] px-3 py-1.5 text-xs font-bold"
            >
              {w.mastered ? "↩ 移回複習中" : "✓ 我記得了，標記已掌握"}
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

// ---------------- 單詞遊戲 ----------------

type GameMode = "meaning" | "match" | "spelling";

export function WordGamePage({
  onExit,
  onOpenWordBook,
}: {
  onExit: () => void;
  onOpenWordBook: () => void;
}) {
  const query = useQuery({
    queryKey: ["wordbook"],
    queryFn: () => api.getWordBook({}),
  });
  const [mode, setMode] = useState<GameMode>("meaning");
  const [session, setSession] = useState(0);
  const [playing, setPlaying] = useState(false);
  const words = query.data?.words ?? [];

  return (
    <div className="px-4 pb-16 pt-2">
      <BackBar title="🎮 單詞遊戲" onExit={onExit} />
      <p className="mt-2 text-sm text-[var(--dim)]">
        用你學過的 {words.length} 個單詞玩，邊玩邊複習。完成一局自動給 XP。
      </p>
      {query.isPending && (
        <p className="mt-10 text-center text-sm text-[var(--dim)]">準備單詞中…</p>
      )}
      {query.data && words.length < 2 && (
        <div className="mt-8 text-center">
          <MascotSay
            mood="cheer"
            size={64}
            text="先去闖關學幾個單詞，遊戲就會用你的單詞出題喔！"
          />
          <button
            type="button"
            onClick={onOpenWordBook}
            className="btn-game mt-4 rounded-full bg-[var(--surface)] px-5 py-3 font-black shadow-sm"
          >
            📖 看單詞練習本
          </button>
        </div>
      )}
      {query.data && words.length >= 2 && !playing && (
        <div className="mt-5 space-y-3">
          {(
            [
              ["meaning", "🎯 選意思", "看英文單詞，選出正確的中文意思"],
              ["match", "🧩 單詞配對", "把英文單詞和中文意思配成一對"],
              ["spelling", "🔤 拼單詞", "看中文意思，點字母拼出英文單詞"],
            ] as const
          ).map(([id, label, desc]) => (
            <button
              key={id}
              type="button"
              aria-pressed={mode === id}
              onClick={() => setMode(id)}
              className={`btn-game w-full rounded-3xl p-4 text-left ${
                mode === id
                  ? "bg-[var(--teal)] text-white"
                  : "bg-[var(--surface)] shadow-sm"
              }`}
            >
              <span className="text-lg font-black">{label}</span>
              <span
                className={`block text-sm ${mode === id ? "opacity-90" : "text-[var(--dim)]"}`}
              >
                {desc}
              </span>
            </button>
          ))}
          <button
            type="button"
            onClick={() => {
              playSound("click");
              setSession((s) => s + 1);
              setPlaying(true);
            }}
            className="btn-game w-full rounded-full bg-[var(--green)] py-4 text-xl font-black text-white"
          >
            ▶ 開始遊戲
          </button>
        </div>
      )}
      {playing && mode === "meaning" && (
        <MeaningGame
          key={session}
          words={words}
          onFinish={() => setPlaying(false)}
          onExit={onExit}
        />
      )}
      {playing && mode === "match" && (
        <MatchWordGame
          key={session}
          words={words}
          onFinish={() => setPlaying(false)}
          onExit={onExit}
        />
      )}
      {playing && mode === "spelling" && (
        <SpellingGame
          key={session}
          words={words}
          onFinish={() => setPlaying(false)}
          onExit={onExit}
        />
      )}
    </div>
  );
}

function awardWordGame(sessionKey: string) {
  api
    .awardXp({ kind: "wordgame", eventKey: sessionKey })
    .then((res) => {
      if (res.xpAwarded > 0)
        showReward(res.xpAwarded);
    })
    .catch(() => {});
}

function GameResult({
  emoji,
  title,
  subtitle,
  onAgain,
  onExit,
}: {
  emoji: string;
  title: string;
  subtitle: string;
  onAgain: () => void;
  onExit: () => void;
}) {
  return (
    <section className="mt-8 text-center">
      <p className="anim-pop text-6xl" aria-hidden>
        {emoji}
      </p>
      <h2 className="mt-3 text-2xl font-black">{title}</h2>
      <p className="mt-1 text-sm font-semibold text-[var(--dim)]">{subtitle}</p>
      <p className="mt-2 text-sm font-bold text-[var(--gold-dark)]">
        ⚡ 獎勵自動入帳
      </p>
      <div className="mx-auto mt-6 flex max-w-xs flex-col gap-3">
        <button
          type="button"
          onClick={onAgain}
          className="btn-game rounded-full bg-[var(--green)] py-3.5 text-lg font-black text-white"
        >
          🔁 再玩一局
        </button>
        <button
          type="button"
          onClick={onExit}
          className="btn-game rounded-full bg-[var(--surface)] py-3.5 font-bold shadow-sm"
        >
          回練習
        </button>
      </div>
    </section>
  );
}

function MeaningGame({
  words,
  onFinish,
  onExit,
}: {
  words: LearnedWord[];
  onFinish: () => void;
  onExit: () => void;
}) {
  const sessionKey = useRef(`wordgame:meaning:${Date.now()}`).current;
  const questions = useMemo(() => {
    const pool = shuffle(words).slice(0, Math.min(10, words.length));
    return pool.map((w) => {
      const distractors = shuffle([
        ...words.filter((x) => x.id !== w.id).map((x) => x.meaningZh),
        ...ALL_WORDS.filter((x) => x.en !== w.word).map((x) => x.zh),
      ]).filter((zh, i, arr) => zh !== w.meaningZh && arr.indexOf(zh) === i);
      return {
        word: w,
        options: shuffle([w.meaningZh, ...distractors.slice(0, 3)]),
      };
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const [index, setIndex] = useState(0);
  const [picked, setPicked] = useState<string | null>(null);
  const [wrongPicks, setWrongPicks] = useState<string[]>([]);
  const [score, setScore] = useState(0);
  const [combo, setCombo] = useState(0);
  const [done, setDone] = useState(false);
  const question = questions[index];

  function answer(option: string) {
    if (!question || picked || wrongPicks.includes(option)) return;
    if (option !== question.word.meaningZh) {
      if (wrongPicks.length === 0) {
        recordMistake({
          dedupeKey: `wordgame:${question.word.word.toLowerCase()}:meaning`,
          stageId: "wordgame",
          kind: "meaning",
          prompt: `「${question.word.word}」是什麼意思？`,
          correctAnswer: question.word.meaningZh,
          wrongAnswer: option,
          detailZh: `${question.word.word} = ${question.word.meaningZh}${question.word.exampleEn ? `。${question.word.exampleEn}` : ""}`,
          options: question.options,
        });
      }
      setWrongPicks((prev) => [...prev, option]);
      setCombo(0);
      playSound("wrong");
      buzz(40);
      return;
    }
    setPicked(option);
    if (wrongPicks.length === 0) {
      setScore((s) => s + 1);
      setCombo((c) => c + 1);
    }
    playSound("correct");
    buzz(25);
  }

  function next() {
    if (index + 1 >= questions.length) {
      setDone(true);
      awardWordGame(sessionKey);
      playSound("win");
      return;
    }
    setIndex((i) => i + 1);
    setPicked(null);
    setWrongPicks([]);
  }

  // First-try correct: brief feedback (example sentence), then straight
  // to the next question — or the result screen on the last one. A wrong
  // pick first keeps the continue button.
  useAutoAdvance(
    picked != null && wrongPicks.length === 0 && !done,
    next,
    questions[index]?.word.exampleEn ? undefined : AUTO_NEXT_SHORT_MS,
  );

  if (done) {
    return (
      <GameResult
        emoji={score === questions.length ? "🏆" : "🎉"}
        title={`答對 ${score} / ${questions.length} 題`}
        subtitle="答錯的單詞已經收進錯題集，之後可以再練習。"
        onAgain={onFinish}
        onExit={onExit}
      />
    );
  }
  if (!question) return null;
  return (
    <section className="mt-4">
      <div
        className="h-4 overflow-hidden rounded-full bg-[var(--surface-alt)]"
        role="progressbar"
        aria-label="遊戲進度"
        aria-valuenow={index}
        aria-valuemax={questions.length}
      >
        <div
          className="h-full rounded-full bg-[var(--green)] transition-all duration-500"
          style={{ width: `${(index / questions.length) * 100}%` }}
        />
      </div>
      <div className="mt-3 flex items-center justify-between">
        <h2 className="text-lg font-bold">
          🎯 第 {index + 1}/{questions.length} 題
        </h2>
        {combo >= 2 && (
          <span className="anim-pop flex items-center gap-0.5 font-bold text-[var(--accent)]" key={combo}>
            <Flame size={17} className="fill-[var(--gold)]" /> {combo} 連擊
          </span>
        )}
      </div>
      <div key={index} className="anim-pop mt-3 rounded-[var(--radius)] bg-[var(--surface)] p-4 shadow-sm">
        <div className="flex items-center justify-between gap-2">
          <p className="font-en text-4xl font-bold">{question.word.word}</p>
          <SpeakButtons text={question.word.word} />
        </div>
        <p className="mt-1 text-sm font-semibold text-[var(--dim)]">
          這個單詞是什麼意思？
        </p>
        <div className="mt-4 grid grid-cols-2 gap-2.5">
          {question.options.map((opt) => {
            const isCorrect = opt === question.word.meaningZh;
            const isWrongPick = wrongPicks.includes(opt);
            const showHint = picked == null && wrongPicks.length >= 2 && isCorrect;
            return (
              <button
                key={opt}
                type="button"
                disabled={picked != null || isWrongPick}
                onClick={() => answer(opt)}
                className={`flex min-h-12 w-full items-center gap-1.5 rounded-2xl px-3 py-2.5 text-left text-base font-medium shadow-[0_3px_0_var(--border)] ${opt.length > 20 ? "col-span-2 " : ""}${
                  picked != null && isCorrect
                    ? "bg-[var(--green)] text-white"
                    : isWrongPick
                      ? "anim-shake bg-[var(--bg)] opacity-40 line-through"
                      : showHint
                        ? "anim-pulse-ring bg-[var(--bg)] ring-2 ring-[var(--green)]"
                        : "bg-[var(--bg)]"
                }`}
              >
                <span className="flex-1">{opt}</span>
                {picked != null && isCorrect && <Check size={20} strokeWidth={3} />}
              </button>
            );
          })}
        </div>
        {picked == null && wrongPicks.length > 0 && (
          <p className="mt-3 text-sm font-semibold text-[var(--dim)]" role="status">
            💡 再想想{wrongPicks.length >= 2 ? "，答案就是發光的那個" : ""}。
          </p>
        )}
      </div>
      {picked != null && (
        <>
          <div className="anim-pop mt-4 rounded-3xl bg-[#d7ffb8] p-4 text-[#2b5c00]" role="status">
            <MascotSay mood="cheer" size={46} text="答對了！🎉" />
            {question.word.exampleEn && (
              <>
                <p className="font-en mt-2 text-sm">{question.word.exampleEn}</p>
                <div className="mt-1.5">
                  <SpeakButtons text={question.word.exampleEn} small />
                </div>
              </>
            )}
          </div>
          {wrongPicks.length > 0 ? (
            <StickyFooter scrollIntoView>
              <button
                type="button"
                onClick={next}
                className="btn-game w-full rounded-full bg-[var(--green)] py-3.5 text-lg font-black text-white"
              >
                {index + 1 >= questions.length ? "看結果 🎁" : "繼續 →"}
              </button>
            </StickyFooter>
          ) : (
            <AutoNextFooter onNext={next} />
          )}
        </>
      )}
    </section>
  );
}

function MatchWordGame({
  words,
  onFinish,
  onExit,
}: {
  words: LearnedWord[];
  onFinish: () => void;
  onExit: () => void;
}) {
  const sessionKey = useRef(`wordgame:match:${Date.now()}`).current;
  const pairs = useMemo(
    () => shuffle(words).slice(0, Math.min(4, words.length)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );
  const zhOrder = useMemo(() => shuffle(pairs), [pairs]);
  const [selectedEn, setSelectedEn] = useState<number | null>(null);
  const [matched, setMatched] = useState<Set<number>>(new Set());
  const [misses, setMisses] = useState(0);
  const [flashWrong, setFlashWrong] = useState<number | null>(null);
  const done = matched.size === pairs.length && pairs.length > 0;
  const awardedRef = useRef(false);
  if (done && !awardedRef.current) {
    awardedRef.current = true;
    awardWordGame(sessionKey);
  }

  function pickZh(id: number) {
    if (selectedEn == null || matched.has(id)) return;
    if (id === selectedEn) {
      setMatched((prev) => new Set(prev).add(id));
      setSelectedEn(null);
      playSound("correct");
      buzz(25);
    } else {
      setMisses((m) => m + 1);
      setFlashWrong(id);
      playSound("wrong");
      buzz(40);
      setTimeout(() => setFlashWrong(null), 450);
    }
  }

  if (done) {
    return (
      <GameResult
        emoji={misses === 0 ? "🏆" : "🎉"}
        title="全部配對完成！"
        subtitle={misses === 0 ? "一次都沒配錯，太強了！" : `配錯 ${misses} 次，已經都記住了。`}
        onAgain={onFinish}
        onExit={onExit}
      />
    );
  }
  return (
    <section className="mt-4">
      <h2 className="text-lg font-bold">
        🧩 已配對 {matched.size}/{pairs.length}
      </h2>
      <p className="mt-1 text-sm font-semibold text-[var(--dim)]">
        先點左邊英文，再點右邊的中文意思。
      </p>
      <div className="mt-4 grid grid-cols-2 gap-3">
        <div className="space-y-2.5">
          {pairs.map((w) => (
            <button
              key={w.id}
              type="button"
              disabled={matched.has(w.id)}
              aria-pressed={selectedEn === w.id}
              onClick={() => setSelectedEn(w.id)}
              className={`font-en min-h-12 w-full rounded-2xl px-3 py-3 text-lg font-bold shadow-[0_3px_0_var(--border)] ${
                matched.has(w.id)
                  ? "bg-[var(--green)] text-white opacity-50"
                  : selectedEn === w.id
                    ? "bg-[var(--blue)] text-white"
                    : "bg-[var(--surface)]"
              }`}
            >
              {w.word}
            </button>
          ))}
        </div>
        <div className="space-y-2.5">
          {zhOrder.map((w) => (
            <button
              key={w.id}
              type="button"
              disabled={matched.has(w.id)}
              onClick={() => pickZh(w.id)}
              className={`min-h-12 w-full rounded-2xl px-3 py-3 text-lg font-bold shadow-[0_3px_0_var(--border)] ${
                matched.has(w.id)
                  ? "bg-[var(--green)] text-white opacity-50"
                  : flashWrong === w.id
                    ? "anim-shake bg-[var(--accent)] text-white"
                    : "bg-[var(--surface)]"
              }`}
            >
              {w.meaningZh}
            </button>
          ))}
        </div>
      </div>
    </section>
  );
}

function SpellingGame({
  words,
  onFinish,
  onExit,
}: {
  words: LearnedWord[];
  onFinish: () => void;
  onExit: () => void;
}) {
  const sessionKey = useRef(`wordgame:spelling:${Date.now()}`).current;
  const questions = useMemo(
    () =>
      shuffle(words.filter((w) => /^[a-zA-Z'-]+$/.test(w.word))).slice(
        0,
        Math.min(5, words.length),
      ),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );
  const [index, setIndex] = useState(0);
  const [picked, setPicked] = useState<number[]>([]);
  const [wrongCount, setWrongCount] = useState(0);
  const [solved, setSolved] = useState(false);
  const [score, setScore] = useState(0);
  const [done, setDone] = useState(false);
  const question = questions[index];
  const letters = useMemo(
    () =>
      question
        ? shuffle(
            question.word
              .toLowerCase()
              .split("")
              .map((ch, i) => ({ ch, i })),
          )
        : [],
    [question],
  );
  const built = picked.map((i) => letters.find((l) => l.i === i)?.ch ?? "").join("");

  function check() {
    if (!question || solved) return;
    if (built === question.word.toLowerCase()) {
      setSolved(true);
      if (wrongCount === 0) setScore((s) => s + 1);
      playSound("correct");
      buzz(25);
    } else {
      if (wrongCount === 0) {
        recordMistake({
          dedupeKey: `wordgame:${question.word.toLowerCase()}:spelling`,
          stageId: "wordgame",
          kind: "spelling",
          prompt: `「${question.meaningZh}」的英文怎麼拼？`,
          correctAnswer: question.word,
          wrongAnswer: built,
          detailZh: `${question.word} = ${question.meaningZh}${question.exampleEn ? `。${question.exampleEn}` : ""}`,
          options: [],
        });
      }
      setWrongCount((c) => c + 1);
      playSound("wrong");
      buzz(40);
    }
  }

  function next() {
    if (index + 1 >= questions.length) {
      setDone(true);
      awardWordGame(sessionKey);
      playSound("win");
      return;
    }
    setIndex((i) => i + 1);
    setPicked([]);
    setWrongCount(0);
    setSolved(false);
  }

  if (done || questions.length === 0) {
    return (
      <GameResult
        emoji={score === questions.length && questions.length > 0 ? "🏆" : "🎉"}
        title={
          questions.length === 0
            ? "還沒有可以拼的單詞"
            : `一次拼對 ${score} / ${questions.length} 個`
        }
        subtitle="拼錯的單詞已經收進錯題集，之後可以再練習。"
        onAgain={onFinish}
        onExit={onExit}
      />
    );
  }
  if (!question) return null;
  return (
    <section className="mt-4">
      <div
        className="h-4 overflow-hidden rounded-full bg-[var(--surface-alt)]"
        role="progressbar"
        aria-label="遊戲進度"
        aria-valuenow={index}
        aria-valuemax={questions.length}
      >
        <div
          className="h-full rounded-full bg-[var(--green)] transition-all duration-500"
          style={{ width: `${(index / questions.length) * 100}%` }}
        />
      </div>
      <h2 className="mt-3 text-lg font-bold">
        🔤 第 {index + 1}/{questions.length} 個
      </h2>
      <div key={index} className="anim-pop mt-3 rounded-[var(--radius)] bg-[var(--surface)] p-4 shadow-sm">
        <div className="flex items-center justify-between gap-2">
          <p className="text-2xl font-black">「{question.meaningZh}」</p>
          <SpeakButtons text={question.word} />
        </div>
        <p className="mt-1 text-sm font-semibold text-[var(--dim)]">
          點下面的字母，拼出這個單詞。
          {wrongCount >= 2 &&
            `提示：第一個字母是 ${question.word[0]?.toUpperCase()}，共 ${question.word.length} 個字母。`}
        </p>
        <div
          className="font-en mt-4 flex min-h-16 flex-wrap items-center gap-1.5 rounded-2xl bg-[var(--bg)] p-3 text-2xl font-bold tracking-widest"
          aria-label={`已拼：${built || "尚未選擇字母"}`}
        >
          {built ? (
            built.split("").map((ch, i) => <span key={i}>{ch}</span>)
          ) : (
            <span className="text-base font-semibold tracking-normal text-[var(--dim)]">
              點字母開始拼…
            </span>
          )}
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          {letters.map((l) => {
            const used = picked.includes(l.i);
            return (
              <button
                key={l.i}
                type="button"
                disabled={used || solved}
                aria-label={`字母 ${l.ch}`}
                onClick={() => setPicked((prev) => [...prev, l.i])}
                className={`font-en btn-game h-12 w-11 rounded-xl text-xl font-black ${
                  used
                    ? "bg-[var(--surface-alt)] opacity-30"
                    : "bg-[var(--gold)] text-[#7a5800]"
                }`}
              >
                {l.ch}
              </button>
            );
          })}
        </div>
        {!solved && wrongCount > 0 && (
          <p className="mt-3 text-sm font-semibold text-[var(--dim)]" role="status">
            💡 還差一點，刪掉重拼或想想發音。
          </p>
        )}
        {!solved ? (
          <StickyFooter>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setPicked((prev) => prev.slice(0, -1))}
              disabled={picked.length === 0}
              className="btn-game flex-1 rounded-full bg-[var(--surface-alt)] py-3 font-bold"
            >
              ⌫ 刪一個
            </button>
            <button
              type="button"
              onClick={() => setPicked([])}
              disabled={picked.length === 0}
              className="btn-game flex-1 rounded-full bg-[var(--surface-alt)] py-3 font-bold"
            >
              清除
            </button>
            <button
              type="button"
              onClick={check}
              disabled={picked.length === 0}
              className="btn-game flex-[2] rounded-full bg-[var(--green)] py-3 text-lg font-black text-white"
            >
              檢查 ✓
            </button>
          </div>
          </StickyFooter>
        ) : (
          <>
            <div className="anim-pop mt-4 rounded-3xl bg-[#d7ffb8] p-4 text-[#2b5c00]" role="status">
              <MascotSay mood="cheer" size={46} text={`拼對了！${question.word} 🎉`} />
            </div>
            <StickyFooter scrollIntoView>
              <button
                type="button"
                onClick={next}
                className="btn-game w-full rounded-full bg-[var(--green)] py-3.5 text-lg font-black text-white"
              >
                {index + 1 >= questions.length ? "看結果 🎁" : "下一個 →"}
              </button>
            </StickyFooter>
          </>
        )}
      </div>
    </section>
  );
}
