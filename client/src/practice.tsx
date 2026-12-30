import { useEffect, useMemo, useRef, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Eye, EyeOff, Lightbulb, Mic, Send } from "lucide-react";
import { api } from "./api";
import { SCENARIOS, type Scenario } from "./data";
import { readableError } from "./errors";
import {
  BuildSentence,
  NextButtons,
  ResultPanel,
  buzz,
  playSound,
  showReward,
  useCompleteLevel,
  type LevelResult,
  type StagePlayerProps,
} from "./game";
import {
  SpeakButtons,
  useQuietMode,
  useSpeechRecognition,
} from "./speech";
import {
  clearSnapshot,
  isRecentResult,
  newAttemptKey,
  readSnapshot,
  useWriteSnapshot,
} from "./persist";

// ---------------- conversation stage ----------------

interface ChatMsg {
  role: "partner" | "learner";
  text: string;
  zh?: string;
  correctionEn?: string;
  correctionZh?: string;
  suggestionEn?: string;
  suggestionZh?: string;
}

interface PendingTurn {
  text: string;
  turnKey: string;
  status: "waiting" | "failed" | "timeout";
}

interface ChatFinishInfo {
  score: number;
  total: number;
  learnerText: string;
  correctionEn: string;
  correctionZh: string;
  replyEn: string;
  replyZh: string;
}

interface ChatSnap {
  attemptKey: string;
  openingIndex?: number;
  phase: "play" | "result";
  turns: number;
  messages: ChatMsg[];
  input: string;
  pending: PendingTurn | null;
  result: LevelResult | null;
  finishedAt?: number;
  finishInfo?: ChatFinishInfo | null;
}

// One suitable sentence completes the stage. Quality maps onto a 5-point
// score so the three-star gate still means something: perfect/good = 3
// stars, understandable-but-rough = 2 stars (replay with a new scene
// opening and starter sentence).
const CHAT_TOTAL = 5;
const QUALITY_SCORE = { perfect: 5, good: 4, ok: 3, retry: 0 } as const;
// If the partner reply takes longer than this, offer a resend instead of
// leaving the send button dead forever. Resending reuses the turnKey, so
// XP is never awarded twice for the same message.
const TURN_TIMEOUT_MS = 60000;

function ChatView({
  scenario,
  openingIndex,
  initial,
  onTurns,
  onSnapshot,
  onAutoFinish,
}: {
  scenario: Scenario;
  openingIndex: number;
  initial: { messages: ChatMsg[]; input: string; pending: PendingTurn | null };
  onTurns: (turns: number) => void;
  onSnapshot: (snap: {
    messages: ChatMsg[];
    input: string;
    pending: PendingTurn | null;
  }) => void;
  onAutoFinish: (info: ChatFinishInfo) => void;
}) {
  const queryClient = useQueryClient();
  const [quiet] = useQuietMode();
  const [messages, setMessages] = useState<ChatMsg[]>(initial.messages);
  const [input, setInput] = useState(initial.input);
  const [pending, setPending] = useState<PendingTurn | null>(initial.pending);
  const [showZh, setShowZh] = useState<Record<number, boolean>>({ 0: true });
  const bottomRef = useRef<HTMLDivElement>(null);
  const [failReason, setFailReason] = useState<string | null>(null);
  // The partner's reply needs AI. When that is down the stage must still be
  // passable, or the whole route is stuck here: build the sample sentence.
  const [offline, setOffline] = useState(false);
  const offlineRef = useRef<HTMLDivElement>(null);
  const learnerTurns = messages.filter((m) => m.role === "learner").length;
  // Only the latest send attempt may append a reply; a late response from
  // a timed-out attempt is ignored (the resend's reply is the one shown).
  const sendTokenRef = useRef(0);

  useEffect(() => {
    onSnapshot({ messages, input, pending });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [messages, input, pending]);

  const turn = useMutation({
    mutationFn: (args: { text: string; turnKey: string; token: number }) =>
      api.chatTurn({
        scenarioEn: scenario.titleEn,
        scenarioZh: `${scenario.titleZh}：${scenario.goalZh}`,
        history: messages.slice(-12).map((m) => ({ role: m.role, text: m.text })),
        message: args.text,
        turnKey: args.turnKey,
      }),
    onSuccess: (out, args) => {
      if (args.token !== sendTokenRef.current) return;
      if (out.xpAwarded > 0) {
        playSound("coin");
        showReward(out.xpAwarded, "對話回合");
      }
      queryClient.invalidateQueries({ queryKey: ["game"] });
      setPending(null);
      setMessages((prev) => [
        ...prev,
        {
          role: "partner",
          text: out.replyEn,
          zh: out.replyZh,
          correctionEn: out.correctionEn,
          correctionZh: out.correctionZh,
          suggestionEn: out.suggestionEn,
          suggestionZh: out.suggestionZh,
        },
      ]);
      // A suitable sentence finishes the stage by itself — no finish
      // button, no endless chatting. The result screen shows the
      // correction and the partner's reply, then the next stage.
      if (out.goalMet) {
        onAutoFinish({
          score: QUALITY_SCORE[out.quality] || 3,
          total: CHAT_TOTAL,
          learnerText: args.text,
          correctionEn: out.correctionEn,
          correctionZh: out.correctionZh,
          replyEn: out.replyEn,
          replyZh: out.replyZh,
        });
        return;
      }
      setTimeout(() => bottomRef.current?.scrollIntoView({ behavior: "smooth" }), 80);
    },
    onError: (error, args) => {
      if (args.token !== sendTokenRef.current) return;
      setFailReason(readableError(error));
      setPending((prev) =>
        prev && prev.turnKey === args.turnKey
          ? { ...prev, status: "failed" }
          : prev,
      );
    },
  });

  function dispatch(text: string, turnKey: string) {
    const token = ++sendTokenRef.current;
    setPending({ text, turnKey, status: "waiting" });
    turn.mutate({ text, turnKey, token });
    setTimeout(() => {
      if (sendTokenRef.current !== token) return;
      setPending((prev) =>
        prev && prev.turnKey === turnKey && prev.status === "waiting"
          ? { ...prev, status: "timeout" }
          : prev,
      );
    }, TURN_TIMEOUT_MS);
  }

  // Restored with a reply still outstanding (idle/reload while waiting):
  // resend automatically with the same turnKey instead of losing the turn.
  const autoResentRef = useRef(false);
  useEffect(() => {
    if (initial.pending && !autoResentRef.current) {
      autoResentRef.current = true;
      dispatch(initial.pending.text, initial.pending.turnKey);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const recognition = useSpeechRecognition(
    (text) => setInput(text),
    { onInterim: (text) => setInput(text) },
  );

  function send() {
    const text = input.trim();
    if (!text || pending) return;
    const nextTurns = learnerTurns + 1;
    setMessages((prev) => [...prev, { role: "learner", text }]);
    setInput("");
    onTurns(nextTurns);
    dispatch(text, newAttemptKey("chat"));
  }

  function resend() {
    if (!pending || pending.status === "waiting") return;
    dispatch(pending.text, pending.turnKey);
  }

  const lastPartner = [...messages].reverse().find((m) => m.role === "partner");
  const starter =
    scenario.starters[openingIndex] ?? scenario.starters[0];
  const suggestionEn = lastPartner?.suggestionEn ?? starter?.en;
  const suggestionZh = lastPartner?.suggestionEn
    ? lastPartner.suggestionZh
    : starter?.zh;
  const waiting = pending?.status === "waiting";
  const offlineWords = useMemo(() => {
    const words = (starter?.en ?? "").split(/\s+/).filter(Boolean);
    return [...words].sort((a, b) => a.localeCompare(b));
  }, [starter?.en]);

  function finishOffline() {
    if (!starter) return;
    // Any late AI reply to the failed message must not land afterwards.
    sendTokenRef.current++;
    setPending(null);
    onAutoFinish({
      score: QUALITY_SCORE.good,
      total: CHAT_TOTAL,
      learnerText: starter.en,
      correctionEn: starter.en,
      correctionZh: starter.zh,
      replyEn: "",
      replyZh: "",
    });
  }

  return (
    <div className="flex min-h-full flex-col">
      <div className="rounded-2xl bg-[var(--ink)] p-4 text-[var(--on-ink)]">
        <p className="text-xs font-bold uppercase tracking-widest opacity-70">
          {scenario.emoji} 主題：{scenario.titleZh}
        </p>
        <p className="mt-1.5 text-base font-bold leading-relaxed">
          🎬 情景：{scenario.sceneZh}
        </p>
        <p className="mt-1.5 text-sm leading-relaxed opacity-85">
          🎯 目標：{scenario.goalZh}。回一句合適的英文就自動完成這一關，不用一直聊下去。
        </p>
        <p className="mt-1 text-xs opacity-70">
          {quiet
            ? "🤫 安靜模式：打字回覆就好；英文句旁邊的喇叭點了才播放，可以聽讀法。"
            : "用說的或打字都可以；英文句旁邊有喇叭，點了聽怎麼讀。"}
        </p>
      </div>

      <div className="mt-4 flex-1 space-y-3">
        {messages.map((m, i) =>
          m.role === "partner" ? (
            <div key={i} className="max-w-[88%]">
              <div className="rounded-2xl rounded-bl-md bg-[var(--surface)] p-3 shadow-sm">
                <p className="font-en text-base leading-relaxed">{m.text}</p>
                {m.zh && showZh[i] && (
                  <p className="mt-1 text-sm text-[var(--dim)]">{m.zh}</p>
                )}
                <div className="mt-1 flex items-center gap-1">
                  <SpeakButtons text={m.text} small />
                  {m.zh && (
                    <button
                      type="button"
                      aria-label={showZh[i] ? "隱藏中文" : "顯示中文"}
                      onClick={() => setShowZh((p) => ({ ...p, [i]: !p[i] }))}
                      className="inline-flex h-9 items-center gap-1 rounded-full bg-[var(--surface-alt)] px-2.5 text-xs font-medium text-[var(--dim)]"
                    >
                      {showZh[i] ? <EyeOff size={14} /> : <Eye size={14} />} 中文
                    </button>
                  )}
                </div>
              </div>
              {m.correctionZh && (
                <div className="mt-1.5 rounded-xl bg-[var(--surface-alt)] p-3 text-sm">
                  <p className="flex items-start gap-1.5">
                    <Lightbulb size={15} className="mt-0.5 shrink-0 text-[var(--accent)]" />
                    <span className="flex-1">
                      <span className="font-en font-semibold">{m.correctionEn}</span>
                      <span className="mt-0.5 block text-[var(--dim)]">{m.correctionZh}</span>
                    </span>
                    {m.correctionEn && (
                      <SpeakButtons text={m.correctionEn} small />
                    )}
                  </p>
                </div>
              )}
            </div>
          ) : (
            <div
              key={i}
              className="ml-auto max-w-[88%] rounded-2xl rounded-br-md bg-[var(--ink)] p-3 text-[var(--on-ink)]"
            >
              <div className="flex items-start gap-2">
                <p className="font-en flex-1 text-base leading-relaxed">{m.text}</p>
                <SpeakButtons text={m.text} small />
              </div>
            </div>
          ),
        )}
        {waiting && (
          <p className="text-sm text-[var(--dim)]" role="status">
            對方正在回覆…（等一下就好，不用重打）
          </p>
        )}
        {pending && pending.status !== "waiting" && !offline && (
          <div
            className="anim-pop rounded-2xl bg-[#fff3cd] p-3 text-[#6b4e00]"
            role="alert"
          >
            <p className="text-sm font-bold">
              {pending.status === "timeout"
                ? "回覆等太久了，可能是網路慢。你的句子還在，點下面再送一次就好，不用重打。"
                : `對方沒有回覆。${failReason ?? "可能是網路或 AI 服務暫時有問題。"}你的句子還在，可以再送一次，或改用拼句過關。`}
            </p>
            <button
              type="button"
              onClick={resend}
              className="btn-game mt-2 rounded-full bg-[var(--gold)] px-4 py-2.5 text-sm font-black text-[#7a5800]"
            >
              🔁 再送一次
            </button>
            {starter && (
              <button
                type="button"
                onClick={() => {
                  setOffline(true);
                  setTimeout(
                    () =>
                      offlineRef.current?.scrollIntoView({
                        block: "center",
                        behavior: "smooth",
                      }),
                    80,
                  );
                }}
                className="btn-game ml-2 mt-2 rounded-full bg-white px-4 py-2.5 text-sm font-black text-[#7a5800]"
              >
                🧩 改用拼句過關
              </button>
            )}
          </div>
        )}
        <div ref={bottomRef} />
      </div>

      {offline && starter && (
        <div className="mt-3" ref={offlineRef}>
          <p className="text-lg font-black">🧩 拼出這句回覆：{starter.zh}</p>
          <BuildSentence
            words={offlineWords}
            answer={starter.en}
            disabled={false}
            onCorrect={finishOffline}
            onWrong={() => {
              playSound("wrong");
              buzz(40);
            }}
          />
        </div>
      )}

      {suggestionEn && !pending && !offline && (
        <div className="mt-3 flex items-start gap-2 rounded-xl border border-dashed border-[var(--border)] bg-[var(--surface)] p-3">
          <button
            type="button"
            onClick={() => setInput(suggestionEn)}
            className="flex-1 text-left"
          >
            <span className="text-xs font-semibold text-[var(--teal)]">
              可以這樣接（點一下填入）
            </span>
            <span className="font-en block">{suggestionEn}</span>
            <span className="block text-xs text-[var(--dim)]">{suggestionZh}</span>
          </button>
          <span className="flex shrink-0 flex-col items-center gap-0.5">
            <SpeakButtons text={suggestionEn} small />
            <span className="text-[10px] font-bold text-[var(--dim)]">聽讀法</span>
          </span>
        </div>
      )}

      {!quiet && !recognition.supported && (
        <p className="mt-3 rounded-2xl bg-[var(--surface-alt)] p-3 text-sm font-semibold" role="status">
          🎤 這個瀏覽器不支援語音輸入，打字回覆就好，一樣完成對話關、拿獎勵。
        </p>
      )}
      {!quiet && recognition.phase === "starting" && (
        <p className="mt-3 rounded-2xl bg-[#fff3cd] p-3 text-sm font-black text-[#6b4e00]" role="status" aria-live="polite">
          {recognition.retrying
            ? "🎤 剛才沒聽到，我再聽一次…看到「現在說」再開口"
            : "🎤 麥克風開啟中…先不要說"}
        </p>
      )}
      {!quiet && recognition.phase === "listening" && (
        <p className="mt-3 rounded-2xl bg-[#ffe3e3] p-3 text-sm font-black text-[#c92a2a]" role="status" aria-live="polite">
          🔴 現在說！{recognition.heardSound ? "有聽到聲音了，說完整句" : "麥克風已經開了"}
        </p>
      )}
      {!quiet && recognition.micWarm && !recognition.error && (
        <p className="mt-3 text-xs font-bold text-[var(--dim)]" role="status">
          🎤 麥克風保持開啟中，下一句不用再授權（上方可以關閉）
        </p>
      )}
      {!quiet && recognition.error && (
        <p className="mt-3 rounded-2xl bg-[#fff3cd] p-3 text-sm font-bold text-[#6b4e00]" role="alert">
          {recognition.error === "denied"
            ? "麥克風被拒絕了，所以系統聽不到你說。到瀏覽器的網站設定裡允許麥克風就能用說的；先打字回覆也一樣完成對話關、拿獎勵。"
            : recognition.error === "no-speech"
              ? "剛才沒有聽到聲音。再按一次麥克風，看到「現在說」再開口，靠近一點；或直接打字回覆。"
              : "語音輸入這次沒聽清楚。再按一次麥克風，看到「現在說」再說；或直接打字回覆，一樣完成對話關。"}
        </p>
      )}

      {!offline && <div
        className="sticky bottom-0 z-30 -mx-4 mt-3 px-4"
        style={{
          paddingBottom:
            "calc(max(var(--bottom-padding, 0px), var(--twsa-safe-area-inset-bottom, 0px), 1.25rem) + 0.75rem)",
        }}
      >
        <div
          className="pt-2"
          style={{
            background:
              "linear-gradient(to top, var(--bg) 82%, transparent)",
          }}
        >
      <form
        className="flex items-end gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          send();
        }}
      >
        {!quiet && recognition.supported && (
          <button
            type="button"
            aria-label={recognition.listening ? "停止語音輸入" : "用說的輸入英文"}
            onClick={() => recognition.toggle()}
            className={`inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full ${
              recognition.phase === "listening"
                ? "animate-pulse bg-[#ff4b4b] text-white"
                : recognition.phase === "starting"
                  ? "bg-[var(--gold)] text-[#7a5800]"
                  : "bg-[var(--surface)] text-[var(--teal)] shadow-sm"
            }`}
          >
            <Mic size={20} />
          </button>
        )}
        <label className="sr-only" htmlFor="chat-input">
          用英文回覆
        </label>
        <textarea
          id="chat-input"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              send();
            }
          }}
          rows={2}
          maxLength={600}
          required
          placeholder={
            recognition.phase === "starting"
              ? "等麥克風開啟…"
              : recognition.phase === "listening"
                ? "現在說…"
                : "Type in English…"
          }
          className="font-en min-h-11 flex-1 resize-none rounded-2xl bg-[var(--surface)] px-4 py-2.5 shadow-sm outline-none ring-[var(--teal)] focus:ring-2"
        />
        <button
          type="submit"
          aria-label="送出"
          disabled={!input.trim() || pending != null}
          className="btn-game inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[var(--green)] text-white disabled:opacity-40"
        >
          <Send size={19} />
        </button>
      </form>
        </div>
      </div>}
    </div>
  );
}

export function ChatStage({ stage, onExit, nextLabel, onNext, nextLockedByStars = false }: StagePlayerProps) {
  const scenario =
    SCENARIOS.find((s) => s.id === stage.scenarioId) ?? SCENARIOS[0];
  const snapKey = `stage:${stage.id}`;
  const [restored] = useState<ChatSnap | null>(() => {
    const snap = readSnapshot<ChatSnap>(snapKey);
    if (!snap?.messages?.length) return null;
    if (snap.phase === "result" && !isRecentResult(snap.finishedAt)) {
      return null;
    }
    return snap;
  });
  const [attemptKey, setAttemptKey] = useState(
    () => restored?.attemptKey ?? newAttemptKey(stage.id),
  );
  const [attempt, setAttempt] = useState(0);
  const openings = scenario
    ? [
        { en: scenario.openingEn, zh: scenario.openingZh },
        ...(scenario.altOpenings ?? []),
      ]
    : [];
  const [openingIndex, setOpeningIndex] = useState(
    () =>
      restored?.openingIndex ??
      Math.floor(Math.random() * Math.max(1, openings.length)),
  );
  const [turns, setTurns] = useState(restored?.turns ?? 0);
  const [result, setResult] = useState<LevelResult | null>(
    restored?.result ?? null,
  );
  const [finished, setFinished] = useState(restored?.phase === "result");
  const [finishedAt, setFinishedAt] = useState<number | undefined>(
    restored?.finishedAt,
  );
  const [finishInfo, setFinishInfo] = useState<ChatFinishInfo | null>(
    restored?.finishInfo ?? null,
  );
  const [chatState, setChatState] = useState<{
    messages: ChatMsg[];
    input: string;
    pending: PendingTurn | null;
  }>(() =>
    restored
      ? {
          messages: restored.messages,
          input: restored.input ?? "",
          pending: restored.pending ?? null,
        }
      : {
          messages: openings[openingIndex]
            ? [
                {
                  role: "partner",
                  text: openings[openingIndex].en,
                  zh: openings[openingIndex].zh,
                },
              ]
            : [],
          input: "",
          pending: null,
        },
  );
  const complete = useCompleteLevel();
  const finishedRef = useRef(false);

  useWriteSnapshot(snapKey, {
    attemptKey,
    openingIndex,
    phase: finished ? "result" : "play",
    turns,
    messages: chatState.messages,
    input: chatState.input,
    pending: chatState.pending,
    result,
    finishedAt,
    finishInfo,
  } satisfies ChatSnap);

  function submitCompletion(info?: ChatFinishInfo) {
    const settled = info ?? finishInfo;
    complete.mutate(
      {
        levelId: stage.id,
        // Old snapshots (before auto-finish) settle on the old 2-turn rule.
        score: settled?.score ?? Math.min(turns, 2),
        total: settled?.total ?? 2,
        maxCombo: turns,
        isBoss: false,
        attemptKey,
      },
      { onSuccess: setResult },
    );
  }

  // Reloaded onto the result screen before settlement landed: resubmit
  // with the same attemptKey (server dedupes, never double-pays).
  const resubmittedRef = useRef(false);
  useEffect(() => {
    if (finished && !result && !resubmittedRef.current) {
      resubmittedRef.current = true;
      finishedRef.current = true;
      submitCompletion();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function finish(info: ChatFinishInfo) {
    if (finishedRef.current) return;
    finishedRef.current = true;
    setFinishInfo(info);
    setFinished(true);
    setFinishedAt(Date.now());
    playSound("win");
    buzz([40, 60, 80]);
    submitCompletion(info);
  }

  function restart() {
    setAttemptKey(newAttemptKey(stage.id));
    setAttempt((a) => a + 1);
    // A different opening line each replay, so the chat never starts the
    // identical way twice in a row.
    const nextOpening =
      openings.length > 1
        ? (openingIndex + 1 + Math.floor(Math.random() * (openings.length - 1))) %
          openings.length
        : 0;
    setOpeningIndex(nextOpening);
    setTurns(0);
    setResult(null);
    setFinished(false);
    setFinishedAt(undefined);
    setFinishInfo(null);
    setChatState({
      messages: openings[nextOpening]
        ? [
            {
              role: "partner",
              text: openings[nextOpening].en,
              zh: openings[nextOpening].zh,
            },
          ]
        : [],
      input: "",
      pending: null,
    });
    finishedRef.current = false;
  }

  function exit() {
    if (finished) clearSnapshot(snapKey);
    onExit();
  }

  function next() {
    clearSnapshot(snapKey);
    onNext?.();
  }

  if (!scenario) return null;

  if (finished) {
    return (
      <ResultPanel
        emoji="💬"
        title="對話關通過！"
        subtitle={`${scenario.titleZh} · 你說的這句很合適，自動完成這一關`}
        stars={result?.bestStars ?? result?.stars ?? 0}
        result={result}
        settleFailed={complete.isError && !result}
        onRetrySettle={() => submitCompletion()}
        detail={
          finishInfo ? (
            <div className="mx-auto max-w-md space-y-2 text-left">
            <div className="rounded-2xl bg-[var(--surface)] p-3 shadow-sm">
              <p className="text-xs font-bold text-[var(--dim)]">你說的</p>
              <div className="flex items-start gap-2">
                <p className="font-en flex-1 font-semibold">
                  {finishInfo.learnerText}
                </p>
                <SpeakButtons text={finishInfo.learnerText} small />
              </div>
              {finishInfo.correctionEn &&
                finishInfo.correctionEn !== finishInfo.learnerText && (
                  <>
                    <p className="mt-2 text-xs font-bold text-[var(--teal)]">
                      更自然的說法
                    </p>
                    <div className="flex items-start gap-2">
                      <p className="font-en flex-1 font-semibold">
                        {finishInfo.correctionEn}
                      </p>
                      <SpeakButtons text={finishInfo.correctionEn} small />
                    </div>
                  </>
                )}
              {finishInfo.correctionZh && (
                <p className="mt-1 text-sm text-[var(--dim)]">
                  💡 {finishInfo.correctionZh}
                </p>
              )}
            </div>
            {finishInfo.replyEn && <div className="rounded-2xl bg-[var(--surface)] p-3 shadow-sm">
              <p className="text-xs font-bold text-[var(--dim)]">對方回你</p>
              <div className="flex items-start gap-2">
                <p className="font-en flex-1 font-semibold">
                  {finishInfo.replyEn}
                </p>
                <SpeakButtons text={finishInfo.replyEn} small />
              </div>
              <p className="mt-0.5 text-sm text-[var(--dim)]">
                {finishInfo.replyZh}
              </p>
            </div>}
            </div>
          ) : undefined
        }
      >
        <NextButtons
          result={result}
          nextLabel={nextLabel}
          onNext={onNext ? next : null}
          onRetry={restart}
          onExit={exit}
          retryLabel="🔁 再聊一次"
          nextLockedByStars={nextLockedByStars}
        />
      </ResultPanel>
    );
  }

  return (
    <div className="px-4 pb-10 pt-3">
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={exit}
          className="rounded-full bg-[var(--surface-alt)] px-3 py-1.5 text-sm font-medium"
        >
          ← 回路線
        </button>
        <div className="min-w-0">
          <p className="font-en truncate font-bold leading-tight">
            {scenario.emoji} {scenario.titleEn}
          </p>
          <p className="truncate text-xs text-[var(--dim)]">
            {stage.titleZh} · 對話關
          </p>
        </div>
      </div>
      <div className="mt-4">
        <ChatView
          key={attempt}
          scenario={scenario}
          openingIndex={openingIndex}
          initial={chatState}
          onTurns={setTurns}
          onSnapshot={setChatState}
          onAutoFinish={finish}
        />
      </div>
    </div>
  );
}
