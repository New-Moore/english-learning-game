import { useEffect, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { SafeAreaTopScrim } from "@hatch/space-sdk/client";
import {
  Check,
  ChevronRight,
  Compass,
  Flame,
} from "lucide-react";
import { api, type ApiResponse } from "./api";
import {
  ALL_LEVELS,
  SENTENCE_SETS,
  STAGES,
  STAGE_KIND_LABEL,
  wordMeaning,
  type Stage,
} from "./data";
import {
  AdventureMap,
  Confetti,
  Hud,
  LevelPlayer,
  ListenStage,
  MascotSay,
  MatchGame,
  LearnCards,
  PlacementTest,
  ReviewStage,
  RewardToast,
  SentenceStage,
  SpeedGame,
  Stars,
  TappableSentence,
  TravelStage,
  buzz,
  frontierIndex,
  gateIndex,
  isStageCleared,
  nextStage,
  stageBestStars,
  recordMistake,
  routeStages,
  playSound, AutoNextFooter, useAutoAdvance, useGame
} from "./game";
import { ChatStage } from "./practice";
import { MistakesPage, WordBookPage, WordGamePage } from "./wordbook";
import { SpeakButtons } from "./speech";
import { StickyFooter } from "./footer";
import {
  clearAllSnapshots,
  clearSnapshot,
  isRecentResult,
  readSnapshot,
  useWriteSnapshot,
} from "./persist";
import {
  ExploreTab,
  LessonReading,
  MeTab,
  NextStageCard,
  PracticeTab,
  TabBar,
  type Tab,
} from "./tabs";

type HomeView = Tab | "mistakes" | "wordbook" | "wordgame";

/** On-demand spaced review from the practice tab; not part of the route. */
const PRACTICE_REVIEW: Stage = {
  id: "practice-review",
  worldId: "practice",
  kind: "review",
  titleZh: "今日複習",
  emoji: "📖",
  descZh: "複習到期和學過的單字",
};

interface NavSnap {
  stageId: string | null;
  playingLesson: boolean;
  retakePlacement: boolean;
  view?: HomeView;
}

type Home = ApiResponse<typeof api, "getHome">;
type Lesson = NonNullable<Home["lesson"]>;

export function App() {
  const home = useQuery({ queryKey: ["home"], queryFn: () => api.getHome({}) });
  const game = useGame();

  return (
    <div className="min-h-screen overflow-x-clip bg-[var(--bg)] text-[var(--text)]">
      <SafeAreaTopScrim backgroundColor="var(--bg)" />
      <Hud game={game.data} />
      <RewardToast />
      {/* No overflow clip on main: on short tab pages main ends above the
          fixed bottom tab bar, which then reads as clipped/unreachable.
          The outer full-height div carries the horizontal clip instead. */}
      <main className="mx-auto w-full max-w-2xl pb-24">
        <AdventureView
          home={home.data}
          loading={home.isPending}
          error={home.isError}
        />
      </main>
    </div>
  );
}

function AdventureView({
  home,
  loading,
  error,
}: {
  home: Home | undefined;
  loading: boolean;
  error: boolean;
}) {
  const queryClient = useQueryClient();
  const [playingLesson, setPlayingLesson] = useState(false);
  const [stage, setStage] = useState<Stage | null>(null);
  const [retakePlacement, setRetakePlacement] = useState(false);
  const [view, setView] = useState<HomeView>("home");
  const [confirmReset, setConfirmReset] = useState(false);
  const [resetNotice, setResetNotice] = useState("");
  const [resetError, setResetError] = useState("");
  const game = useGame();
  const wordBook = useQuery({
    queryKey: ["wordbook"],
    queryFn: () => api.getWordBook({}),
  });
  const mistakes = useQuery({
    queryKey: ["mistakes"],
    queryFn: () => api.listMistakes({}),
  });
  const generate = useMutation({
    mutationFn: () => api.generateDailyLesson({}),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["home"] }),
    onError: () => {},
  });
  // Date the lesson was last auto-requested for, so a page left open past
  // midnight still gets the new day's lesson.
  const autoGenRef = useRef("");

  // Success banner (e.g. after a full reset): show for 3 seconds, then
  // clear itself so it doesn't keep taking up screen space.
  useEffect(() => {
    if (!resetNotice) return;
    const t = setTimeout(() => setResetNotice(""), 3000);
    return () => clearTimeout(t);
  }, [resetNotice]);

  useEffect(() => {
    if (home && !home.lesson && autoGenRef.current !== home.today) {
      autoGenRef.current = home.today;
      generate.mutate();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [home]);

  // Returning home refreshes the mistake badge / vocabulary total, since
  // mistakes and learned words are recorded fire-and-forget during play.
  useEffect(() => {
    if (!stage && !playingLesson) {
      queryClient.invalidateQueries({ queryKey: ["mistakes"] });
      queryClient.invalidateQueries({ queryKey: ["wordbook"] });
    }
  }, [stage, playingLesson, view, queryClient]);

  const lesson = home?.lesson ?? null;
  const route = game.data ? routeStages(game.data) : STAGES;
  const upcoming = game.data ? nextStage(game.data, route) : null;
  // Three-star rule starts from the stage the player is currently on:
  // record that stage once; everything already unlocked stays unlocked.
  const gateRecordedRef = useRef(false);
  useEffect(() => {
    if (!game.data || game.data.starGateStageId || gateRecordedRef.current) {
      return;
    }
    const stages = routeStages(game.data);
    const gateStage = stages[gateIndex(game.data, stages)];
    if (!gateStage) return;
    gateRecordedRef.current = true;
    api
      .setStarGate({ stageId: gateStage.id })
      .then(() => queryClient.invalidateQueries({ queryKey: ["game"] }))
      .catch(() => {
        gateRecordedRef.current = false;
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [game.data]);

  // Resume where the player left off: idling on a question (screen lock,
  // app switch, mic permission sheet, webview reclaim) reloads the page,
  // and that used to dump them back on the home screen mid-stage. The
  // current screen is remembered and restored on load; each stage player
  // separately restores its exact question/progress.
  const navRestoredRef = useRef(false);
  useEffect(() => {
    if (!game.data || navRestoredRef.current) return;
    navRestoredRef.current = true;
    const nav = readSnapshot<NavSnap>("nav");
    if (!nav) return;
    if (nav.retakePlacement) {
      setRetakePlacement(true);
      return;
    }
    if (nav.view) setView(nav.view);
    if (nav.stageId === PRACTICE_REVIEW.id) {
      setStage(PRACTICE_REVIEW);
      return;
    }
    if (nav.stageId) {
      const idx = route.findIndex((st) => st.id === nav.stageId);
      const found = route[idx];
      // Only resume a stage that is actually playable (frontier/cleared).
      if (
        found &&
        (idx <= frontierIndex(game.data, route) ||
          isStageCleared(game.data, route, idx))
      ) {
        setStage(found);
        return;
      }
    }
    if (nav.playingLesson) setPlayingLesson(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [game.data]);

  useWriteSnapshot(
    "nav",
    {
      stageId: stage?.id ?? null,
      playingLesson,
      retakePlacement,
      view,
    } satisfies NavSnap,
    navRestoredRef.current,
  );

  // Backfill the word book with words taught in already-cleared stages, so
  // the cumulative vocabulary total reflects progress made before the word
  // book existed. Insert-or-ignore server-side; runs once per cleared count.
  const backfilledRef = useRef<string>("");
  useEffect(() => {
    if (!game.data) return;
    const clearedStages = route.filter((_, i) =>
      isStageCleared(game.data, route, i),
    );
    const signature = clearedStages.map((st) => st.id).join(",");
    if (!signature || backfilledRef.current === signature) return;
    backfilledRef.current = signature;
    const words = new Map<string, { word: string; meaningZh: string; exampleEn: string }>();
    for (const st of clearedStages) {
      // Word stages teach a random subset and record it card by card, so
      // only sentence stages (which always teach every key word) can be
      // backfilled without counting words the player never saw.
      const items =
        st.sentenceItems ??
        (st.sentenceSetId ? SENTENCE_SETS[st.sentenceSetId] : undefined) ??
        [];
      for (const item of items) {
        const meaningZh = item.blankWord
          ? wordMeaning(item.blankWord, item.en)
          : undefined;
        if (item.blankWord && meaningZh && !words.has(item.blankWord.toLowerCase())) {
          words.set(item.blankWord.toLowerCase(), {
            word: item.blankWord,
            meaningZh,
            exampleEn: item.en,
          });
        }
      }
    }
    if (words.size === 0) return;
    // The action accepts at most 120 words per call; long routes have more.
    const all = [...words.values()];
    const chunks: (typeof all)[] = [];
    for (let i = 0; i < all.length; i += 100) chunks.push(all.slice(i, i + 100));
    Promise.all(chunks.map((chunk) => api.recordLearnedWords({ words: chunk })))
      .then(() => queryClient.invalidateQueries({ queryKey: ["wordbook"] }))
      .catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [game.data]);

  // A new screen starts at the top, not at the old scroll position.
  const screen = `${stage?.id ?? ""}|${playingLesson}|${retakePlacement}|${view}`;
  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, [screen]);

  // The phone's back button/gesture goes back one screen instead of leaving
  // the app in the middle of a stage. One history entry stands for "not on
  // the first tab"; it is re-added while there is still somewhere to go.
  const goBack = () => {
    if (confirmReset) {
      // A reset that is already running keeps its dialog until it settles.
      if (!resetProgress.isPending) setConfirmReset(false);
    } else if (stage) setStage(null);
    else if (playingLesson) setPlayingLesson(false);
    else if (retakePlacement) setRetakePlacement(false);
    else if (view === "mistakes" || view === "wordbook" || view === "wordgame")
      setView("practice");
    else setView("home");
  };
  const goBackRef = useRef(goBack);
  goBackRef.current = goBack;
  const nested =
    stage != null || playingLesson || retakePlacement || confirmReset || view !== "home";
  const [popCount, setPopCount] = useState(0);
  useEffect(() => {
    const onPop = () => {
      goBackRef.current();
      setPopCount((n) => n + 1);
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);
  useEffect(() => {
    try {
      const guarded = (history.state as { inApp?: boolean } | null)?.inApp === true;
      if (nested && !guarded) history.pushState({ inApp: true }, "");
    } catch {
      // History can be unavailable in a sandboxed frame; buttons still work.
    }
  }, [nested, popCount]);

  // Full reset (explicitly confirmed in the dialog below): the server
  // clears every progress table, then local session snapshots are dropped
  // and all queries refetched, so nothing old can resume or write back.
  const resetProgress = useMutation({
    mutationFn: () =>
      api.resetProgress({ firstStageId: STAGES[0]?.id ?? "be-present" }),
    onSuccess: () => {
      clearAllSnapshots();
      backfilledRef.current = "";
      setStage(null);
      setPlayingLesson(false);
      setRetakePlacement(false);
      setView("home");
      setConfirmReset(false);
      setResetError("");
      setResetNotice(
        "✅ 已全部重置：回到第 1 關，XP、星星、連續天數、成就、錯題集和單詞本都歸零了。",
      );
      queryClient.invalidateQueries();
      window.scrollTo({ top: 0 });
    },
    onError: (error) => {
      setResetError(
        `重置失敗，進度沒有被清掉，請再試一次。（${error.message}）`,
      );
    },
  });

  // First entry (or retake): find the player's level before planning the route.
  if (game.data && (game.data.placementTier == null || retakePlacement)) {
    return (
      <PlacementTest
        onDone={() => setRetakePlacement(false)}
        onCancel={
          game.data.placementTier != null
            ? () => setRetakePlacement(false)
            : undefined
        }
      />
    );
  }

  // A completed daily lesson only reopens onto its result screen briefly
  // (reload during settlement); after that, home is the right place.
  const lessonSnap = lesson
    ? readSnapshot<{ step: string; finishedAt?: number }>(
        `lesson:${lesson.date}`,
      )
    : null;
  const lessonResumable =
    lesson != null &&
    (!lesson.completed ||
      (lessonSnap?.step === "done" && isRecentResult(lessonSnap.finishedAt)));

  if (playingLesson && lesson && lessonResumable) {
    return (
      <LessonPlayer
        lesson={lesson}
        onExit={() => setPlayingLesson(false)}
        nextLabel={upcoming ? upcoming.stage.titleZh : null}
        onNext={
          upcoming
            ? () => {
                setPlayingLesson(false);
                setStage(upcoming.stage);
              }
            : null
        }
      />
    );
  }

  if (stage) {
    const idx = route.findIndex((st) => st.id === stage.id);
    const following = idx >= 0 ? (route[idx + 1] ?? null) : null;
    // Strictly sequential with the three-star gate: the next stage unlocks
    // only when this stage's best result reaches three stars (stages before
    // the gate and already-unlocked stages are never relocked).
    // The next stage is offered from the result screen only when it is
    // already unlocked, or once this stage's best result reaches three
    // stars (NextButtons reads the settlement result for the gate).
    const nextLockedByStars =
      following != null &&
      game.data != null &&
      idx >= gateIndex(game.data, route) &&
      !isStageCleared(game.data, route, idx + 1);
    const props = {
      stage,
      onExit: () => setStage(null),
      nextLabel: following ? following.titleZh : null,
      onNext: following ? () => setStage(following) : null,
      nextLockedByStars,
    };
    switch (stage.kind) {
      case "words":
      case "boss": {
        const level =
          stage.wordLevel ?? ALL_LEVELS.find((l) => l.id === stage.levelId);
        if (!level) break;
        return (
          <LevelPlayer
            key={stage.id}
            level={level}
            stageId={stage.id}
            nextLabel={props.nextLabel}
            onNext={props.onNext}
            onExit={props.onExit}
            nextLockedByStars={props.nextLockedByStars}
          />
        );
      }
      case "sentences":
        return <SentenceStage key={stage.id} {...props} />;
      case "listen":
        return <ListenStage key={stage.id} {...props} />;
      case "travel":
        return <TravelStage key={stage.id} {...props} />;
      case "review":
        return <ReviewStage key={stage.id} {...props} />;
      case "chat":
        return <ChatStage key={stage.id} {...props} />;
      case "match":
        return (
          <MatchGame
            key={stage.id}
            onExit={props.onExit}
            nextLabel={props.nextLabel}
            onNext={props.onNext}
            nextLockedByStars={props.nextLockedByStars}
          />
        );
      case "speed":
        return (
          <SpeedGame
            key={stage.id}
            onExit={props.onExit}
            nextLabel={props.nextLabel}
            onNext={props.onNext}
            nextLockedByStars={props.nextLockedByStars}
          />
        );
      default:
        break;
    }
  }

  if (view === "mistakes") {
    return <MistakesPage onExit={() => setView("practice")} />;
  }
  if (view === "wordbook") {
    return (
      <WordBookPage
        onExit={() => setView("practice")}
        onPlayGame={() => setView("wordgame")}
      />
    );
  }
  if (view === "wordgame") {
    return (
      <WordGamePage
        onExit={() => setView("practice")}
        onOpenWordBook={() => setView("wordbook")}
      />
    );
  }

  const cleared = game.data
    ? route.filter(
        (_, i) => game.data != null && isStageCleared(game.data, route, i),
      ).length
    : 0;
  const unitStages = upcoming
    ? route.filter((st) => st.worldId === upcoming.stage.worldId)
    : [];
  const unitCleared = game.data
    ? unitStages.filter((st) =>
        isStageCleared(
          game.data,
          route,
          route.findIndex((x) => x.id === st.id),
        ),
      ).length
    : 0;
  // The system decides what's next: the frontier stage on the planned
  // route — which, after a one/two-star clear, is that same stage again
  // until it reaches three stars. The daily lesson is only a bonus.
  const upcomingStars =
    game.data && upcoming
      ? stageBestStars(game.data, route, upcoming.index)
      : 0;

  const tab: Tab =
    view === "explore" || view === "practice" || view === "me" ? view : "home";
  const pendingMistakes = mistakes.data?.pendingCount ?? 0;
  const learnedTotal = wordBook.data?.total ?? 0;
  const dueCount = home?.vocabDue ?? 0;
  const readToday =
    game.data?.quests.some((q) => q.id === "reading" && q.progress >= q.target) ??
    false;

  return (
    <div className="pb-20">
      {resetNotice && (
        <p
          className="anim-pop mx-4 mt-3 rounded-2xl bg-[#d7ffb8] px-4 py-3 text-sm font-bold text-[#2b5c00]"
          role="status"
        >
          {resetNotice}
        </p>
      )}
      {(loading || game.isPending) && (
        <p className="mt-10 text-center text-sm text-[var(--dim)]">載入中…</p>
      )}
      {(error || game.isError) && (
        <div className="mt-10 text-center">
          <p className="text-base text-[var(--accent)]">載入失敗，進度沒有受影響。</p>
          <button
            type="button"
            onClick={() => queryClient.invalidateQueries()}
            className="mt-3 min-h-11 rounded-full bg-[var(--surface)] px-5 font-bold shadow-sm"
          >
            重新載入
          </button>
        </div>
      )}

      {game.data && tab === "home" && (
        <div className="px-4 pt-4">
          {upcoming && (
            <NextStageCard
              number={upcoming.index + 1}
              kindLabel={STAGE_KIND_LABEL[upcoming.stage.kind]}
              title={upcoming.stage.titleZh}
              description={upcoming.stage.descZh}
              stars={upcomingStars}
              unitCleared={unitCleared}
              unitTotal={unitStages.length}
              onPlay={() => setStage(upcoming.stage)}
            />
          )}
          {!readToday && (
            <button
              type="button"
              onClick={() => setView("explore")}
              className="mt-3 flex min-h-14 w-full items-center gap-3 rounded-2xl bg-[var(--surface)] px-4 py-2 text-left shadow-sm"
            >
              <Compass size={22} aria-hidden className="shrink-0 text-[var(--teal)]" />
              <span className="flex-1 text-base font-bold">讀一則今天的新知</span>
              <ChevronRight size={18} aria-hidden className="text-[var(--dim)]" />
            </button>
          )}
          <div className="mt-6">
            <AdventureMap game={game.data} onPlay={setStage} />
          </div>
        </div>
      )}
      {home && tab === "explore" && (
        <ExploreTab
          home={home}
          generating={generate.isPending}
          generateError={generate.error}
          onGenerate={() => generate.mutate()}
          onPlayLesson={() => {
            playSound("click");
            setPlayingLesson(true);
          }}
        />
      )}
      {tab === "practice" && (
        <PracticeTab
          pendingMistakes={pendingMistakes}
          learnedTotal={learnedTotal}
          dueCount={dueCount}
          onReview={() => setStage(PRACTICE_REVIEW)}
          onMistakes={() => setView("mistakes")}
          onWordBook={() => setView("wordbook")}
          onWordGame={() => setView("wordgame")}
        />
      )}
      {game.data && tab === "me" && (
        <MeTab
          game={game.data}
          learnedTotal={learnedTotal}
          clearedCount={cleared}
          onRetakePlacement={() => setRetakePlacement(true)}
          onReset={() => {
            setResetError("");
            setConfirmReset(true);
          }}
        />
      )}

      {confirmReset && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-4 sm:items-center"
          role="dialog"
          aria-modal="true"
          aria-label="確認全部重置"
          onClick={() => {
            if (!resetProgress.isPending) setConfirmReset(false);
          }}
        >
          <div
            className="anim-pop w-full max-w-sm rounded-3xl bg-[var(--surface)] p-5 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <h2 className="text-lg font-black">⚠️ 全部重置，從第 1 關重新開始？</h2>
            <p className="mt-2 text-sm leading-relaxed text-[var(--dim)]">
              關卡進度、星星、XP、等級、連續天數、成就、每日任務、錯題集、單詞本和累計詞彙量會全部歸零，只剩第
              1 關解鎖。重置後無法復原。
            </p>
            {resetError && (
              <p className="mt-3 text-sm font-bold text-[var(--accent)]" role="alert">
                {resetError}
              </p>
            )}
            <div className="mt-5 flex flex-col gap-2.5">
              <button
                type="button"
                disabled={resetProgress.isPending}
                onClick={() => resetProgress.mutate()}
                className="btn-game w-full rounded-full bg-[var(--accent)] py-3.5 font-black text-white disabled:opacity-60"
              >
                {resetProgress.isPending ? "重置中…" : "確定全部重置"}
              </button>
              <button
                type="button"
                disabled={resetProgress.isPending}
                onClick={() => setConfirmReset(false)}
                className="btn-game w-full rounded-full bg-[var(--surface-alt)] py-3.5 font-bold disabled:opacity-60"
              >
                取消，保留進度
              </button>
            </div>
          </div>
        </div>
      )}

      <TabBar
        tab={tab}
        badges={{
          explore: readToday ? undefined : "今天的新知還沒讀",
          practice: pendingMistakes + dueCount > 0 ? "有題目待複習" : undefined,
        }}
        onChange={setView}
      />
    </div>
  );
}

// ---------------- Lesson player ----------------

type Step = "learn" | "read" | "quiz" | "done";

function LessonPlayer({
  lesson,
  onExit,
  nextLabel,
  onNext,
}: {
  lesson: Lesson;
  onExit: () => void;
  nextLabel: string | null;
  onNext: (() => void) | null;
}) {
  const queryClient = useQueryClient();
  // Resume the daily lesson exactly where it was left after idle/reload.
  const snapKey = `lesson:${lesson.date}`;
  interface LessonSnap {
    step: Step;
    queue: number[];
    qPos: number;
    picked: number | null;
    savedWords: string[];
    combo: number;
    maxCombo: number;
    wrongPicks: number[];
    firstTryScore: number;
    reward: { xp: number } | null;
    finishedAt?: number;
  }
  const [restored] = useState<LessonSnap | null>(() => {
    const snap = readSnapshot<LessonSnap>(snapKey);
    if (!snap?.queue?.length) return null;
    if (snap.step === "done" && !isRecentResult(snap.finishedAt)) return null;
    return snap;
  });
  const [step, setStep] = useState<Step>(restored?.step ?? "learn");
  // One question per screen; missed questions return once at the end.
  const [queue, setQueue] = useState<number[]>(
    () => restored?.queue ?? lesson.quiz.map((_, i) => i),
  );
  const [qPos, setQPos] = useState(restored?.qPos ?? 0);
  const [picked, setPicked] = useState<number | null>(restored?.picked ?? null);
  const [savedWords, setSavedWords] = useState<Set<string>>(
    () => new Set(restored?.savedWords ?? []),
  );
  const [saveNotice, setSaveNotice] = useState("");
  const [combo, setCombo] = useState(restored?.combo ?? 0);
  const [maxCombo, setMaxCombo] = useState(restored?.maxCombo ?? 0);
  const [wrongPicks, setWrongPicks] = useState<number[]>(
    restored?.wrongPicks ?? [],
  );
  const [firstTryScore, setFirstTryScore] = useState(
    restored?.firstTryScore ?? 0,
  );
  const [reward, setReward] = useState<{ xp: number } | null>(
    restored?.reward ?? null,
  );
  const [finishedAt, setFinishedAt] = useState<number | undefined>(
    restored?.finishedAt,
  );

  useWriteSnapshot(snapKey, {
    step,
    queue,
    qPos,
    picked,
    savedWords: [...savedWords],
    combo,
    maxCombo,
    wrongPicks,
    firstTryScore,
    reward,
    finishedAt,
  } satisfies LessonSnap);

  function exit() {
    if (step === "done") clearSnapshot(snapKey);
    onExit();
  }

  function next() {
    clearSnapshot(snapKey);
    onNext?.();
  }

  const addVocab = useMutation({
    mutationFn: (v: Lesson["vocab"][number]) =>
      api.addVocab({
        word: v.word,
        phonetic: v.phonetic,
        partOfSpeech: v.partOfSpeech,
        meaningZh: v.meaningZh,
        exampleEn: v.exampleEn,
        exampleZh: v.exampleZh,
        source: "daily",
      }),
    onSuccess: ({ item, alreadySaved }) => {
      setSavedWords((prev) => new Set(prev).add(item.word.toLowerCase()));
      setSaveNotice(alreadySaved ? `「${item.word}」已經在單字本裡` : `已收藏 ${item.word}`);
      queryClient.invalidateQueries({ queryKey: ["vocab"] });
      queryClient.invalidateQueries({ queryKey: ["home"] });
    },
    onError: () => setSaveNotice("收藏失敗，請再試一次"),
  });

  const complete = useMutation({
    mutationFn: (score: number) =>
      api.completeLesson({ date: lesson.date, quizScore: score, quizTotal: lesson.quiz.length }),
    // Settlement is idempotent per date server-side, so retrying is safe.
    retry: 3,
    retryDelay: (attempt) => Math.min(1000 * 2 ** attempt, 8000),
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ["home"] });
      queryClient.invalidateQueries({ queryKey: ["game"] });
      setReward({ xp: data.xpAwarded });
      if (data.xpAwarded > 0) {
        playSound("win");
        buzz([40, 60, 80]);
      }
    },
    onError: () => {},
  });

  // Reloaded onto the done screen before settlement landed: resubmit.
  const resubmittedRef = useRef(false);
  useEffect(() => {
    if (step === "done" && !reward && !resubmittedRef.current) {
      resubmittedRef.current = true;
      complete.mutate(firstTryScore);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const score = firstTryScore;
  const qi = queue[qPos] ?? 0;
  const q = lesson.quiz[qi];
  const isReview = qPos >= lesson.quiz.length;
  const steps: { id: Step; label: string }[] = [
    { id: "learn", label: "新單詞" },
    { id: "read", label: "短文" },
    { id: "quiz", label: "小挑戰" },
    { id: "done", label: "完成" },
  ];
  const stepIndex = steps.findIndex((s) => s.id === step);

  function finishQuiz() {
    complete.mutate(score);
    setFinishedAt(Date.now());
    setStep("done");
  }

  function answerQuiz(oi: number) {
    if (!q || picked != null || wrongPicks.includes(oi)) return;
    if (oi !== q.answerIndex) {
      if (wrongPicks.length === 0) {
        recordMistake({
          dedupeKey: `lesson:${lesson.date}:${qi}`,
          stageId: "daily",
          kind: "quiz",
          prompt: q.question,
          correctAnswer: q.options[q.answerIndex] ?? "",
          wrongAnswer: q.options[oi] ?? "",
          detailZh: q.explanationZh,
          options: q.options,
        });
      }
      setWrongPicks((prev) => [...prev, oi]);
      setCombo(0);
      playSound("wrong");
      buzz(40);
      return;
    }
    setPicked(oi);
    if (wrongPicks.length === 0 && !isReview) {
      setFirstTryScore((v) => v + 1);
      const nextCombo = combo + 1;
      setCombo(nextCombo);
      setMaxCombo((m) => Math.max(m, nextCombo));
    } else {
      setCombo(0);
      if (!isReview) setQueue((prev) => [...prev, qi]);
    }
    playSound("correct");
    buzz(25);
  }

  function continueQuiz() {
    if (qPos + 1 >= queue.length) {
      finishQuiz();
      return;
    }
    setQPos((v) => v + 1);
    setPicked(null);
    setWrongPicks([]);
  }

  // First-try correct: brief feedback, then straight to the next question
  // (or the result screen). A wrong pick first keeps the continue button
  // so the explanation can be read.
  useAutoAdvance(
    step === "quiz" && picked != null && wrongPicks.length === 0,
    continueQuiz,
  );

  return (
    <div className="px-4 pb-16 pt-2">
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={exit}
          className="rounded-full bg-[var(--surface-alt)] px-3 py-1.5 text-sm font-medium"
        >
          ← 回冒險路線
        </button>
        <div className="min-w-0">
          <p className="font-en truncate font-bold leading-tight">{lesson.themeEn}</p>
          <p className="text-xs text-[var(--dim)]">
            {lesson.date} · {lesson.themeZh}
          </p>
        </div>
      </div>

      <ol className="mt-4 flex gap-1.5" aria-label="課程進度">
        {steps.map((s, i) => (
          <li key={s.id} className="flex-1">
            <div
              className={`h-1.5 rounded-full ${i <= stepIndex ? "bg-[var(--accent)]" : "bg-[var(--surface-alt)]"}`}
            />
            <p
              className={`mt-1 text-center text-xs font-semibold ${
                i === stepIndex ? "text-[var(--accent)]" : "text-[var(--dim)]"
              }`}
            >
              {s.label}
            </p>
          </li>
        ))}
      </ol>

      {saveNotice && (
        <p className="mt-3 text-sm text-[var(--teal)]" role="status">{saveNotice}</p>
      )}

      {step === "learn" && (
        <LearnCards
          cards={lesson.vocab.map((v) => ({
            en: v.word,
            zh: v.meaningZh,
            noteZh: `${v.exampleEn}（${v.exampleZh}）`,
            exampleEn: v.exampleEn,
          }))}
          title="今日新單詞登場"
          onDone={() => setStep("read")}
          onExit={exit}
          persistKey={`learn:lesson:${lesson.date}`}
          onCardSeen={(card) => {
            const vocab = lesson.vocab.find((v) => v.word === card.en);
            if (vocab && !savedWords.has(vocab.word.toLowerCase())) {
              addVocab.mutate(vocab);
            }
          }}
        />
      )}

      {step === "read" && (
        <section className="mt-4">
          <h2 className="text-2xl font-black">{lesson.themeZh}</h2>
          <p className="mt-1 text-base text-[var(--dim)]">{lesson.introZh}</p>
          <div className="mt-3 rounded-3xl bg-[var(--surface)] p-5 shadow-sm">
            <LessonReading lesson={lesson} showWords={false} />
          </div>
          <StickyFooter>
            <button
              type="button"
              onClick={() => {
                playSound("click");
                setStep("quiz");
                window.scrollTo({ top: 0 });
              }}
              className="btn-game w-full rounded-full bg-[var(--green)] py-3.5 text-lg font-black text-white"
            >
              讀完了，開始小挑戰
            </button>
          </StickyFooter>
        </section>
      )}

      {step === "quiz" && q && (
        <section className="mt-4">
          <div
            className="h-4 overflow-hidden rounded-full bg-[var(--surface-alt)]"
            role="progressbar"
            aria-label="測驗進度"
            aria-valuenow={qPos}
            aria-valuemax={queue.length}
          >
            <div
              className="h-full rounded-full bg-[var(--green)] transition-all duration-500"
              style={{ width: `${(qPos / Math.max(1, queue.length)) * 100}%` }}
            />
          </div>
          <div className="mt-3 flex items-center justify-between">
            <h2 className="text-lg font-bold">
              ⚔️ 副本小測驗 · 第 {qPos + 1}/{queue.length} 題
              {isReview && <span className="ml-1 text-[var(--teal)]">🔁 複習題</span>}
            </h2>
            {combo >= 2 && (
              <span className="anim-pop flex items-center gap-0.5 font-bold text-[var(--accent)]" key={combo}>
                <Flame size={17} className="fill-[var(--gold)]" /> {combo} 連擊
              </span>
            )}
          </div>
          <div key={qPos} className="anim-pop mt-3 rounded-[var(--radius)] bg-[var(--surface)] p-4 shadow-sm">
            <div className="flex items-start gap-2">
              <p className="flex-1 text-lg font-semibold leading-relaxed">
                <TappableSentence text={q.question} className="font-en" />
              </p>
              <SpeakButtons text={q.question} small />
            </div>
            <p className="mt-1 text-xs font-semibold text-[var(--dim)]">
              不懂的單詞點一下看中文，不扣分
            </p>
            <div className="mt-4 grid grid-cols-2 gap-2.5">
              {q.options.map((opt, oi) => {
                const isCorrect = oi === q.answerIndex;
                const isWrongPick = wrongPicks.includes(oi);
                const showHint = picked == null && wrongPicks.length >= 2 && isCorrect;
                return (
                  <button
                    key={oi}
                    type="button"
                    disabled={picked != null || isWrongPick}
                    onClick={() => answerQuiz(oi)}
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
                    {picked != null && isCorrect && <Check size={20} strokeWidth={3} />}
                  </button>
                );
              })}
            </div>
            {picked == null && wrongPicks.length > 0 && (
              <p className="mt-3 text-sm font-semibold text-[var(--dim)]" role="status">
                💡 沒關係，再試一次！
                {wrongPicks.length >= 2
                  ? "答案就是發光的那個，點它就可以繼續。這題最後還會再複習一次。"
                  : "想想剛才學的單字。"}
              </p>
            )}
          </div>
          {picked != null && (
            <>
              <div
                className="anim-pop mt-4 rounded-3xl bg-[#d7ffb8] p-4 text-[#2b5c00]"
                role="status"
              >
                <MascotSay mood="cheer" size={46} text="答對了！就是這樣 🎉" />
                <p className="mt-2 text-sm leading-relaxed">✅ {q.explanationZh}</p>
              </div>
              {wrongPicks.length > 0 ? (
                <StickyFooter scrollIntoView>
                  <button
                    type="button"
                    onClick={continueQuiz}
                    className="btn-game w-full rounded-full bg-[var(--green)] py-3.5 text-lg font-black text-white"
                  >
                    {qPos + 1 >= queue.length ? "看結果 🎁" : "繼續 →"}
                  </button>
                </StickyFooter>
              ) : (
                <AutoNextFooter onNext={continueQuiz} />
              )}
            </>
          )}
        </section>
      )}

      {step === "done" && (
        <section className="mt-8 text-center">
          {score === lesson.quiz.length && <Confetti />}
          <p className="anim-pop text-6xl" aria-hidden>{score === lesson.quiz.length ? "🏆" : "🎉"}</p>
          <h2 className="mt-3 text-2xl font-black">
            副本通關！測驗 {score} / {lesson.quiz.length}
          </h2>
          <div className="mt-2 flex justify-center">
            <Stars
              count={
                score / Math.max(1, lesson.quiz.length) >= 0.9
                  ? 3
                  : score / Math.max(1, lesson.quiz.length) >= 0.7
                    ? 2
                    : 1
              }
              size={34}
            />
          </div>
          {reward && reward.xp > 0 && (
            <p className="anim-pop mt-3 font-black text-[var(--gold-dark)]">
              ⚡ +{reward.xp} XP
              {maxCombo >= 2 ? `　🔥 最高 ${maxCombo} 連擊` : ""}
            </p>
          )}
          {reward && reward.xp === 0 && (
            <p className="mt-3 text-sm font-semibold text-[var(--dim)]">
              今天的副本獎勵已自動入帳，明天有新副本！
            </p>
          )}
          {!reward && complete.isError && (
            <div className="mx-auto mt-3 max-w-xs" role="alert">
              <p className="text-sm font-bold text-[var(--accent)]">
                獎勵結算失敗，不用重玩副本。
              </p>
              <button
                type="button"
                onClick={() => complete.mutate(score)}
                className="btn-game mt-2 w-full rounded-full bg-[var(--gold)] py-3 font-black text-[#7a5800]"
              >
                🔁 再結算一次
              </button>
            </div>
          )}
          {!reward && !complete.isError && (
            <p className="mt-3 text-sm font-semibold text-[var(--dim)]">
              結算獎勵中…稍等一下，獎勵會自動入帳。
            </p>
          )}
          <p className="mx-auto mt-2 max-w-sm text-sm leading-relaxed text-[var(--dim)]">
            {score === lesson.quiz.length
              ? "全對！今天的單字都掌握了。"
              : "做得好！答錯的題目看一下解說，收藏的單字明天會出現在複習裡。"}
          </p>

          <div className="mt-6 rounded-3xl bg-[var(--surface)] p-4 text-left shadow-sm">
            <p className="text-xs font-semibold text-[var(--teal)]">
              💬 開口說說看（對話關會用到）
            </p>
            <div className="mt-1.5 flex items-start gap-2">
              <p className="font-en flex-1 text-lg font-semibold">{lesson.conversationPromptEn}</p>
              <SpeakButtons text={lesson.conversationPromptEn} small />
            </div>
            <p className="mt-1 text-sm text-[var(--dim)]">{lesson.conversationPromptZh}</p>
          </div>

          <StickyFooter spacerClassName="h-44">
          <div className="mx-auto flex max-w-xs flex-col gap-3">
            {nextLabel && onNext && (
              <button
                type="button"
                onClick={next}
                className="btn-game rounded-full bg-[var(--green)] py-3.5 text-lg font-black text-white"
              >
                繼續下一關：{nextLabel} →
              </button>
            )}
            <button
              type="button"
              onClick={exit}
              className="btn-game rounded-full bg-[var(--surface)] py-3.5 font-bold shadow-sm"
            >
              回冒險路線
            </button>
          </div>
          </StickyFooter>
        </section>
      )}
    </div>
  );
}
