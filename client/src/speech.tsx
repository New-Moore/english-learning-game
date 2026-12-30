import { useEffect, useRef, useState } from "react";
import { Check, Mic, Turtle, Volume2, X } from "lucide-react";

// ---------------- quiet mode ----------------
// For times when listening or speaking out loud isn't possible: no audio
// plays, listening questions become read-the-text questions, and shadowing
// becomes tap-to-build. Rewards and progress are identical. The choice is
// remembered across visits.
const QUIET_KEY = "quiet-mode";
let quietMode = (() => {
  try {
    return localStorage.getItem(QUIET_KEY) === "1";
  } catch {
    return false;
  }
})();
const quietListeners = new Set<() => void>();

export function isQuietMode(): boolean {
  return quietMode;
}

export function setQuietMode(next: boolean) {
  quietMode = next;
  try {
    localStorage.setItem(QUIET_KEY, next ? "1" : "0");
  } catch {
    // ignore
  }
  if (next && "speechSynthesis" in window) window.speechSynthesis.cancel();
  if (next) closeMicSession();
  quietListeners.forEach((fn) => fn());
}

export function useQuietMode(): [boolean, (next: boolean) => void] {
  const [value, setValue] = useState(quietMode);
  useEffect(() => {
    const sync = () => setValue(quietMode);
    quietListeners.add(sync);
    sync();
    return () => {
      quietListeners.delete(sync);
    };
  }, []);
  return [value, setQuietMode];
}

// ---------------- English text-to-speech ----------------
// One natural en-US voice for every word and sentence, chosen by the
// system — there is no voice picker (the player asked for the most
// natural, realistic voice to be forced automatically). The old code
// asked for the voice list synchronously; on many phones that list is
// empty on first use, so the utterance fell back to the device default
// voice — often a Chinese voice reading English, which sounds very
// strange. Now the list is cached via voiceschanged, novelty/robot
// voices are excluded, and the most natural en-US voice on the device
// (premium/enhanced/neural first) is always used. Any voice the player
// picked in the old picker is ignored and forgotten. Quiet mode never
// auto-plays; a manual speaker tap still plays.

try {
  localStorage.removeItem("tts-voice-uri");
} catch {
  // ignore
}
let cachedVoices: SpeechSynthesisVoice[] = [];
let speakToken = 0;

function refreshVoices(): SpeechSynthesisVoice[] {
  if (!("speechSynthesis" in window)) return [];
  const voices = window.speechSynthesis.getVoices();
  if (voices.length > 0) cachedVoices = voices;
  return cachedVoices;
}

if (typeof window !== "undefined" && "speechSynthesis" in window) {
  refreshVoices();
  window.speechSynthesis.addEventListener?.("voiceschanged", refreshVoices);
}

// Apple novelty / sound-effect voices, the robotic Eloquence family, and
// other mechanical picks — never used.
const NOVELTY_VOICE =
  /albert|bad news|bahh|bells|boing|bubbles|cellos|deranged|fred|good news|hysterical|junior|kathy|organ|princess|ralph|superstar|trinoids|whisper|wobble|zarvox|eloquence|compact|espeak|festival|\b(eddy|flo|grandma|grandpa|reed|rocko|sandy|shelley)\b/i;
// Quality tiers, most human-sounding first: downloaded premium/enhanced
// or neural voices, then Siri / Google US English, then the known
// natural system voices.
const PREMIUM_VOICE = /premium|enhanced|neural|natural/i;
const ASSISTANT_VOICE = /siri|google us english/i;
const NATURAL_VOICE =
  /samantha|ava|allison|susan|zoe|nicky|aaron|tom|aria|jenny|guy|christopher|eric|michelle|emma|brian|joanna|ivy|joey|kendra|kimberly|salli|matthew|justin|kevin/i;
// Older desktop SAPI voices sound dated; only a last resort.
const DATED_VOICE = /microsoft (david|zira|mark)|desktop/i;

function voiceScore(voice: SpeechSynthesisVoice): number {
  const lang = voice.lang.replace("_", "-").toLowerCase();
  if (!lang.startsWith("en")) return -100;
  if (NOVELTY_VOICE.test(voice.name)) return -50;
  // Locale dominates every quality bonus below, so any usable en-US
  // voice beats a non-US one: the forced voice is always American.
  let score = lang === "en-us" ? 100 : 10;
  if (PREMIUM_VOICE.test(voice.name)) score += 45;
  else if (ASSISTANT_VOICE.test(voice.name)) score += 35;
  else if (NATURAL_VOICE.test(voice.name)) score += 25;
  if (/google/i.test(voice.name)) score += 6;
  if (voice.localService) score += 4;
  if (voice.default) score += 2;
  if (DATED_VOICE.test(voice.name)) score -= 15;
  return score;
}

/**
 * The one forced voice: the most natural en-US voice the device has.
 * No user choice, no remembered pick — every word, sentence, dialogue
 * line and slow playback uses this.
 */
function naturalVoice(): SpeechSynthesisVoice | null {
  const voices = refreshVoices()
    .filter((v) => voiceScore(v) > 0)
    .sort((a, b) => voiceScore(b) - voiceScore(a));
  return voices[0] ?? null;
}

/**
 * Speak English aloud. Automatic playback stays silent in quiet mode,
 * but a manual tap on a speaker button always plays — the player asked
 * to hear how it reads, so quiet mode must not take that away.
 */
export function speak(text: string, rate = 0.95, manual = false) {
  if (quietMode && !manual) return;
  if (!("speechSynthesis" in window)) return;
  const clean = text
    .replace(/[＿_]+/g, " ... ")
    .replace(/\s*\/\s*/g, ", ")
    .trim();
  if (!clean) return;
  const token = ++speakToken;
  const utter = () => {
    if (token !== speakToken || (quietMode && !manual)) return;
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(clean);
    u.lang = "en-US";
    // Close to a real person talking: normal speed, natural pitch. The
    // slow version only slows down a little — pitch stays untouched so
    // it never turns robotic or deep.
    u.rate = rate <= 0.7 ? 0.75 : 0.95;
    u.pitch = 1;
    u.volume = 1;
    const voice = naturalVoice();
    if (voice) u.voice = voice;
    window.speechSynthesis.speak(u);
  };
  if (refreshVoices().length > 0) {
    utter();
    return;
  }
  // Voice list not loaded yet: wait for it briefly rather than letting the
  // device default (possibly non-English) voice read the text.
  let done = false;
  const finish = () => {
    if (done) return;
    done = true;
    window.speechSynthesis.removeEventListener?.("voiceschanged", finish);
    utter();
  };
  window.speechSynthesis.addEventListener?.("voiceschanged", finish);
  setTimeout(finish, 350);
}

export function SpeakButtons({ text, small }: { text: string; small?: boolean }) {
  const [quiet] = useQuietMode();
  const size = small ? "h-9 w-9" : "h-10 w-10";
  return (
    <span className="inline-flex shrink-0 items-center gap-1">
      <button
        type="button"
        aria-label={`播放發音：${text}`}
        title={quiet ? "安靜模式中，點了會播放" : "播放發音"}
        onClick={(e) => {
          e.stopPropagation();
          speak(text, 0.95, true);
        }}
        className={`${size} inline-flex items-center justify-center rounded-full bg-[var(--surface-alt)] text-[var(--teal)] active:scale-95`}
      >
        <Volume2 size={18} />
      </button>
      <button
        type="button"
        aria-label={`慢速播放：${text}`}
        title={quiet ? "安靜模式中，點了會慢速播放" : "慢速播放"}
        onClick={(e) => {
          e.stopPropagation();
          speak(text, 0.6, true);
        }}
        className={`${size} inline-flex items-center justify-center rounded-full bg-[var(--surface-alt)] text-[var(--dim)] active:scale-95`}
      >
        <Turtle size={18} />
      </button>
    </span>
  );
}

// ---------------- speech recognition ----------------
// Browser SpeechRecognition / webkitSpeechRecognition (en-US). The system
// listens and judges the pronunciation; the learner never has to guess
// whether they said it right. When recognition is unavailable (unsupported
// browser, denied microphone, quiet mode) every caller keeps a
// self-confirm / tap / type fallback with the same rewards.
//
// Two field reports shaped this design:
// 1. "麥克風每次都要授權？" — starting a brand-new recognition session for
//    every question re-triggers the browser/app permission prompt on
//    phones. So there is ONE shared session: after an answer it stays
//    warm (continuous) for 90 seconds and the next question attaches to
//    it with no new prompt. The HUD shows while it is warm and can close
//    it; it also closes on quiet mode, page hide, and idle timeout.
// 2. "有時候我說了根本沒有反應" — the old code said 正在聽 before the mic
//    was actually open (speech during the permission prompt was lost),
//    discarded interim-only results when the session ended without a
//    final, and let a stale aborted session clobber the new one. Now the
//    UI distinguishes starting vs listening (「現在唸」only when audio is
//    really flowing), interim text is delivered if no final arrives,
//    silent endings auto-retry once then explain, and every event is
//    identity-checked against the current session.

export type SpeechRecognitionErrorKind =
  | "denied"
  | "no-speech"
  | "no-mic"
  | "network"
  | "aborted"
  | "unknown";

export type MicPhase = "off" | "starting" | "listening" | "stopping" | "warm";

interface RecognitionAlternative {
  transcript: string;
}
interface RecognitionResultItem {
  isFinal: boolean;
  length: number;
  [index: number]: RecognitionAlternative;
}
interface RecognitionEventLike {
  resultIndex: number;
  results: ArrayLike<RecognitionResultItem>;
}
interface RecognitionErrorEventLike {
  error: string;
}
interface RecognitionInstance {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  maxAlternatives: number;
  onresult: ((event: RecognitionEventLike) => void) | null;
  onend: (() => void) | null;
  onerror: ((event: RecognitionErrorEventLike) => void) | null;
  onstart: (() => void) | null;
  onaudiostart: (() => void) | null;
  onsoundstart: (() => void) | null;
  onspeechstart: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}
type RecognitionConstructor = new () => RecognitionInstance;

function recognitionConstructor(): RecognitionConstructor | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as Record<string, unknown>;
  const ctor = w["SpeechRecognition"] ?? w["webkitSpeechRecognition"];
  return typeof ctor === "function" ? (ctor as RecognitionConstructor) : null;
}

const MIC_EXPLAINED_KEY = "mic-permission-explained-v1";
const MIC_GRANTED_KEY = "mic-granted-once-v1";

export function micPermissionExplained(): boolean {
  try {
    return localStorage.getItem(MIC_EXPLAINED_KEY) === "1";
  } catch {
    return false;
  }
}

export function markMicPermissionExplained() {
  try {
    localStorage.setItem(MIC_EXPLAINED_KEY, "1");
  } catch {
    // ignore
  }
}

export function micGrantedOnce(): boolean {
  try {
    return localStorage.getItem(MIC_GRANTED_KEY) === "1";
  } catch {
    return false;
  }
}

function markMicGrantedOnce() {
  try {
    localStorage.setItem(MIC_GRANTED_KEY, "1");
  } catch {
    // ignore
  }
}

// ---- shared session state (module-level, one mic for the whole page) ----

interface MicConsumer {
  id: symbol;
  onResult: (text: string, alternatives: string[]) => void;
  onInterim?: (text: string) => void;
  onError: (kind: SpeechRecognitionErrorKind) => void;
  /** Return true when the heard text is already a complete answer, so it
   *  can be judged immediately instead of waiting for a pause. */
  isComplete?: (text: string) => boolean;
}

export interface MicStatus {
  phase: MicPhase;
  consumerId: symbol | null;
  heardSound: boolean;
  retrying: boolean;
}

let micStatus: MicStatus = {
  phase: "off",
  consumerId: null,
  heardSound: false,
  retrying: false,
};
const micListeners = new Set<() => void>();

function setMicStatus(patch: Partial<MicStatus>) {
  micStatus = { ...micStatus, ...patch };
  micListeners.forEach((fn) => fn());
}

export function useMicStatus(): MicStatus {
  const [status, setStatus] = useState(micStatus);
  useEffect(() => {
    const sync = () => setStatus(micStatus);
    micListeners.add(sync);
    sync();
    return () => {
      micListeners.delete(sync);
    };
  }, []);
  return status;
}

const WARM_MS = 90_000;
let session: RecognitionInstance | null = null;
let sessionLive = false;
let consumer: MicConsumer | null = null;
let finalText = "";
let interimSegment = "";
let lastAlternatives: string[] = [];
let autoRetries = 0;
let startedAt = 0;
let onstartAt = 0;
let listeningSince = 0;
let lastActivityAt = 0;
let stoppingSince = 0;
let watchdog: ReturnType<typeof setInterval> | null = null;
let warmTimer: ReturnType<typeof setTimeout> | null = null;
let retryTimer: ReturnType<typeof setTimeout> | null = null;

function buzzMic(ms: number) {
  try {
    navigator.vibrate?.(ms);
  } catch {
    // ignore
  }
}

function combinedText(): string {
  return [finalText, interimSegment].filter(Boolean).join(" ").trim();
}

function clearWarmTimer() {
  if (warmTimer != null) {
    clearTimeout(warmTimer);
    warmTimer = null;
  }
}

function clearRetryTimer() {
  if (retryTimer != null) {
    clearTimeout(retryTimer);
    retryTimer = null;
  }
}

function scheduleWarmExpiry() {
  clearWarmTimer();
  warmTimer = setTimeout(() => {
    if (micStatus.phase === "warm") closeMicSession();
  }, WARM_MS);
}

function ensureWatchdog() {
  if (watchdog != null) return;
  watchdog = setInterval(tickWatchdog, 500);
}

function clearWatchdog() {
  if (watchdog != null) {
    clearInterval(watchdog);
    watchdog = null;
  }
}

function tickWatchdog() {
  const now = Date.now();
  const { phase } = micStatus;
  if (phase === "starting") {
    // Some browsers never fire onaudiostart; onstart + a grace period is
    // close enough to tell the learner to speak.
    if (onstartAt > 0 && now - onstartAt > 1200) {
      becomeListening();
      return;
    }
    // Permission prompt may legitimately take a while to read and tap;
    // only give up after a full minute, never mid-decision at 12s.
    if (now - startedAt > 60_000) {
      const c = consumer;
      killSession();
      c?.onError("unknown");
    }
    return;
  }
  if (phase === "listening" && consumer) {
    if (finalText && now - lastActivityAt > 1500) {
      // A final segment arrived but no more speech followed: judge what
      // we have instead of waiting forever for another segment.
      deliverResult();
    } else if (interimSegment && now - lastActivityAt > 3500) {
      // Interim-only recognition (common on phones): the words were
      // heard, so judge them rather than dropping them silently.
      deliverResult();
    } else if (
      !finalText &&
      !interimSegment &&
      now - listeningSince > 15_000 &&
      now - lastActivityAt > 15_000
    ) {
      detachWithError("no-speech", true);
    }
    return;
  }
  if (phase === "stopping" && consumer && now - stoppingSince > 2500) {
    if (combinedText()) deliverResult();
    else detachWithError("no-speech", true);
  }
}

function becomeListening() {
  if (micStatus.phase !== "starting") return;
  const now = Date.now();
  listeningSince = now;
  lastActivityAt = now;
  markMicGrantedOnce();
  setMicStatus({ phase: "listening", retrying: false });
  buzzMic(30);
}

function deliverResult() {
  const text = combinedText();
  const c = consumer;
  if (!c || !text) return;
  const alternatives =
    lastAlternatives.length > 0 && finalText && !interimSegment
      ? lastAlternatives
      : [text];
  consumer = null;
  finalText = "";
  interimSegment = "";
  lastAlternatives = [];
  autoRetries = 0;
  if (sessionLive) {
    setMicStatus({
      phase: "warm",
      consumerId: null,
      heardSound: false,
      retrying: false,
    });
    scheduleWarmExpiry();
  } else {
    setMicStatus({
      phase: "off",
      consumerId: null,
      heardSound: false,
      retrying: false,
    });
    clearWatchdog();
  }
  c.onResult(text, alternatives);
}

function detachWithError(kind: SpeechRecognitionErrorKind, keepWarm: boolean) {
  const c = consumer;
  consumer = null;
  finalText = "";
  interimSegment = "";
  lastAlternatives = [];
  if (keepWarm && sessionLive) {
    setMicStatus({
      phase: "warm",
      consumerId: null,
      heardSound: false,
      retrying: false,
    });
    scheduleWarmExpiry();
  } else {
    setMicStatus({
      phase: "off",
      consumerId: null,
      heardSound: false,
      retrying: false,
    });
    clearWatchdog();
  }
  c?.onError(kind);
}

function killSession() {
  clearWarmTimer();
  clearRetryTimer();
  clearWatchdog();
  const instance = session;
  session = null;
  sessionLive = false;
  consumer = null;
  finalText = "";
  interimSegment = "";
  lastAlternatives = [];
  autoRetries = 0;
  setMicStatus({
    phase: "off",
    consumerId: null,
    heardSound: false,
    retrying: false,
  });
  try {
    instance?.abort();
  } catch {
    // ignore
  }
}

/** Fully close the microphone (HUD button, quiet mode, page hidden). */
export function closeMicSession() {
  if (!session && micStatus.phase === "off") return;
  killSession();
}

/** One automatic retry for transient failures, so a single silent ending
 *  never reads as "說了沒反應". Returns false when no retry is allowed. */
function scheduleAutoRetry(): boolean {
  if (!consumer || autoRetries >= 1 || combinedText()) return false;
  autoRetries += 1;
  const instance = session;
  session = null;
  sessionLive = false;
  try {
    instance?.abort();
  } catch {
    // ignore
  }
  setMicStatus({ phase: "starting", heardSound: false, retrying: true });
  clearRetryTimer();
  retryTimer = setTimeout(() => {
    retryTimer = null;
    if (consumer) startSession();
  }, 450);
  return true;
}

function startSession() {
  const Ctor = recognitionConstructor();
  if (!Ctor || !consumer) {
    detachWithError("unknown", false);
    return;
  }
  const instance = new Ctor();
  instance.lang = "en-US";
  instance.interimResults = true;
  // Continuous keeps one permission grant alive across questions; the
  // session is parked warm between answers instead of being restarted.
  instance.continuous = true;
  instance.maxAlternatives = 5;

  instance.onstart = () => {
    if (session !== instance) return;
    onstartAt = Date.now();
    lastActivityAt = onstartAt;
  };
  instance.onaudiostart = () => {
    if (session !== instance) return;
    becomeListening();
  };
  const heard = () => {
    if (session !== instance) return;
    lastActivityAt = Date.now();
    if (micStatus.phase === "starting") becomeListening();
    if (consumer && !micStatus.heardSound) setMicStatus({ heardSound: true });
  };
  instance.onsoundstart = heard;
  instance.onspeechstart = heard;

  instance.onresult = (event) => {
    if (session !== instance) return;
    lastActivityAt = Date.now();
    if (micStatus.phase === "starting") becomeListening();
    if (!consumer) return; // warm session chatter between questions
    if (!micStatus.heardSound) setMicStatus({ heardSound: true });
    for (let i = event.resultIndex; i < event.results.length; i++) {
      const result = event.results[i];
      if (!result) continue;
      if (result.isFinal) {
        const alternatives: string[] = [];
        for (let j = 0; j < result.length; j++) {
          const transcript = result[j]?.transcript?.trim();
          if (transcript) alternatives.push(transcript);
        }
        const first = alternatives[0];
        if (first) {
          finalText = [finalText, first].filter(Boolean).join(" ");
          interimSegment = "";
          lastAlternatives = alternatives;
        }
      } else {
        const transcript = result[0]?.transcript?.trim();
        if (transcript) interimSegment = transcript;
      }
    }
    const text = combinedText();
    if (!text) return;
    consumer.onInterim?.(text);
    if (finalText && consumer.isComplete?.(finalText)) {
      deliverResult();
    }
  };

  instance.onerror = (event) => {
    if (session !== instance) return;
    const kind: SpeechRecognitionErrorKind =
      event.error === "not-allowed" || event.error === "service-not-allowed"
        ? "denied"
        : event.error === "no-speech"
          ? "no-speech"
          : event.error === "audio-capture"
            ? "no-mic"
            : event.error === "network"
              ? "network"
              : event.error === "aborted"
                ? "aborted"
                : "unknown";
    if (kind === "denied" || kind === "no-mic") {
      const c = consumer;
      killSession();
      c?.onError(kind);
      return;
    }
    if (micStatus.phase === "stopping") {
      if (combinedText()) deliverResult();
      else detachWithError("no-speech", false);
      session = null;
      sessionLive = false;
      return;
    }
    if (scheduleAutoRetry()) return;
    if (combinedText()) {
      sessionLive = false;
      deliverResult();
      session = null;
      return;
    }
    session = null;
    sessionLive = false;
    detachWithError(kind, false);
  };

  instance.onend = () => {
    if (session !== instance) return;
    session = null;
    sessionLive = false;
    if (consumer) {
      if (combinedText()) {
        deliverResult();
      } else if (micStatus.phase === "stopping") {
        detachWithError("no-speech", false);
      } else if (!scheduleAutoRetry()) {
        // Ended with no result and no error: say so instead of silence.
        detachWithError("no-speech", false);
      }
    } else {
      // Warm session ended on its own (browser timeout): next press
      // starts fresh, which the UI reflects honestly.
      clearWarmTimer();
      clearWatchdog();
      setMicStatus({ phase: "off", heardSound: false, retrying: false });
    }
  };

  session = instance;
  sessionLive = true;
  startedAt = Date.now();
  onstartAt = 0;
  lastActivityAt = startedAt;
  setMicStatus({
    phase: "starting",
    consumerId: consumer.id,
    heardSound: false,
  });
  ensureWatchdog();
  try {
    instance.start();
  } catch {
    if (scheduleAutoRetry()) return;
    session = null;
    sessionLive = false;
    detachWithError("unknown", false);
  }
}

function attachConsumer(next: MicConsumer) {
  consumer = next;
  finalText = "";
  interimSegment = "";
  lastAlternatives = [];
  autoRetries = 0;
  clearWarmTimer();
  clearRetryTimer();
  if (session && sessionLive) {
    // Attach to the warm session: no new start(), no new prompt.
    const now = Date.now();
    listeningSince = now;
    lastActivityAt = now;
    const phase = micStatus.phase === "starting" ? "starting" : "listening";
    setMicStatus({
      phase,
      consumerId: next.id,
      heardSound: false,
      retrying: false,
    });
    ensureWatchdog();
    if (phase === "listening") buzzMic(30);
    return;
  }
  setMicStatus({ retrying: false });
  startSession();
}

function detachConsumer(id: symbol) {
  if (consumer?.id !== id) return;
  if (micStatus.phase === "starting") {
    // Navigating away mid-permission-prompt: close rather than park a
    // session nobody is waiting on.
    killSession();
    return;
  }
  consumer = null;
  finalText = "";
  interimSegment = "";
  lastAlternatives = [];
  if (sessionLive) {
    setMicStatus({
      phase: "warm",
      consumerId: null,
      heardSound: false,
      retrying: false,
    });
    scheduleWarmExpiry();
  } else {
    setMicStatus({
      phase: "off",
      consumerId: null,
      heardSound: false,
      retrying: false,
    });
    clearWatchdog();
  }
}

function stopConsumer(id: symbol) {
  if (consumer?.id !== id) return;
  if (micStatus.phase === "starting") {
    killSession();
    return;
  }
  if (combinedText()) {
    deliverResult();
    return;
  }
  // Nothing heard yet: give a final result a short grace period to land,
  // then explain instead of hanging.
  stoppingSince = Date.now();
  setMicStatus({ phase: "stopping" });
  ensureWatchdog();
}

if (typeof document !== "undefined") {
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") closeMicSession();
  });
}

export function useSpeechRecognition(
  onResult: (text: string, alternatives: string[]) => void,
  options?: {
    onInterim?: (text: string) => void;
    isComplete?: (text: string) => boolean;
  },
): {
  supported: boolean;
  listening: boolean;
  stopping: boolean;
  phase: MicPhase;
  heardSound: boolean;
  retrying: boolean;
  micWarm: boolean;
  error: SpeechRecognitionErrorKind | null;
  clearError: () => void;
  start: () => boolean;
  stop: () => void;
  toggle: () => void;
  closeMic: () => void;
} {
  const [supported] = useState(() => recognitionConstructor() != null);
  const [error, setError] = useState<SpeechRecognitionErrorKind | null>(null);
  const idRef = useRef<symbol | null>(null);
  if (!idRef.current) idRef.current = Symbol("mic-consumer");
  const callbacksRef = useRef({ onResult, options });
  useEffect(() => {
    callbacksRef.current = { onResult, options };
  });
  const status = useMicStatus();
  const isActive = status.consumerId === idRef.current;
  const phase: MicPhase = isActive
    ? status.phase
    : status.phase === "warm"
      ? "warm"
      : "off";
  const listening =
    isActive &&
    (phase === "starting" || phase === "listening" || phase === "stopping");

  useEffect(() => {
    const id = idRef.current;
    return () => {
      if (id) detachConsumer(id);
    };
  }, []);

  function start(): boolean {
    if (!supported) {
      setError("unknown");
      return false;
    }
    // Never let the demo voice talk over the learner.
    if ("speechSynthesis" in window) window.speechSynthesis.cancel();
    setError(null);
    const id = idRef.current;
    if (!id) return false;
    attachConsumer({
      id,
      onResult: (text, alternatives) =>
        callbacksRef.current.onResult(text, alternatives),
      onInterim: (text) => callbacksRef.current.options?.onInterim?.(text),
      onError: (kind) => setError(kind),
      isComplete: (text) =>
        callbacksRef.current.options?.isComplete?.(text) ?? false,
    });
    return true;
  }

  function stop() {
    const id = idRef.current;
    if (id) stopConsumer(id);
  }

  return {
    supported,
    listening,
    stopping: phase === "stopping",
    phase,
    heardSound: isActive && status.heardSound,
    retrying: isActive && status.retrying,
    micWarm: status.phase === "warm",
    error,
    clearError: () => setError(null),
    start,
    stop,
    toggle: () => {
      if (listening) stop();
      else start();
    },
    closeMic: closeMicSession,
  };
}

// ---------------- lenient pronunciation judging ----------------
// Compare what the recognizer heard with the target sentence, word by word,
// in order. The bar is deliberately low: an accent the recognizer can still
// understand passes. Contractions, homophones, number words, dropped
// function words and small ending differences (like/likes, want/wanted)
// never block the learner.

const CONTRACTIONS: Record<string, string[]> = {
  "i'm": ["i", "am"],
  "i've": ["i", "have"],
  "i'll": ["i", "will"],
  "i'd": ["i", "would"],
  "you're": ["you", "are"],
  "you've": ["you", "have"],
  "you'll": ["you", "will"],
  "you'd": ["you", "would"],
  "he's": ["he", "is"],
  "she's": ["she", "is"],
  "it's": ["it", "is"],
  "we're": ["we", "are"],
  "we've": ["we", "have"],
  "we'll": ["we", "will"],
  "they're": ["they", "are"],
  "they've": ["they", "have"],
  "they'll": ["they", "will"],
  "that's": ["that", "is"],
  "there's": ["there", "is"],
  "here's": ["here", "is"],
  "what's": ["what", "is"],
  "where's": ["where", "is"],
  "who's": ["who", "is"],
  "let's": ["let", "us"],
  "don't": ["do", "not"],
  "doesn't": ["does", "not"],
  "didn't": ["did", "not"],
  "isn't": ["is", "not"],
  "aren't": ["are", "not"],
  "wasn't": ["was", "not"],
  "weren't": ["were", "not"],
  "can't": ["can", "not"],
  cannot: ["can", "not"],
  "couldn't": ["could", "not"],
  "wouldn't": ["would", "not"],
  "shouldn't": ["should", "not"],
  "won't": ["will", "not"],
  "haven't": ["have", "not"],
  "hasn't": ["has", "not"],
};

const NUMBER_WORDS: Record<string, string> = {
  zero: "0",
  one: "1",
  two: "2",
  three: "3",
  four: "4",
  five: "5",
  six: "6",
  seven: "7",
  eight: "8",
  nine: "9",
  ten: "10",
  eleven: "11",
  twelve: "12",
  thirteen: "13",
  fourteen: "14",
  fifteen: "15",
  sixteen: "16",
  seventeen: "17",
  eighteen: "18",
  nineteen: "19",
  twenty: "20",
  thirty: "30",
  forty: "40",
  fifty: "50",
  sixty: "60",
  seventy: "70",
  eighty: "80",
  ninety: "90",
  hundred: "100",
};

// Words the recognizer commonly swaps for a same-sounding word.
const HOMOPHONES: Record<string, string> = {
  too: "to",
  two: "to",
  "2": "to",
  for: "for",
  four: "for",
  "4": "for",
  eight: "eight",
  ate: "eight",
  "8": "eight",
  see: "see",
  sea: "see",
  right: "right",
  write: "right",
  here: "here",
  hear: "here",
  there: "there",
  their: "there",
  your: "your",
  by: "by",
  buy: "by",
  bye: "by",
  one: "one",
  won: "one",
  "1": "one",
  no: "no",
  know: "no",
  new: "new",
  knew: "new",
  week: "week",
  weak: "week",
  meet: "meet",
  meat: "meet",
  wait: "wait",
  weight: "wait",
  weather: "weather",
  whether: "weather",
  our: "our",
  hour: "our",
  flour: "flour",
  flower: "flour",
  piece: "piece",
  peace: "piece",
  where: "where",
  wear: "where",
  which: "which",
  witch: "which",
  son: "son",
  sun: "son",
  read: "read",
  red: "read",
};

const FUNCTION_WORDS = new Set([
  "a", "an", "the", "is", "are", "am", "was", "were", "be", "been", "being",
  "to", "of", "in", "on", "at", "for", "with", "and", "or", "but", "if",
  "do", "does", "did", "can", "could", "will", "would", "should", "may",
  "might", "must", "have", "has", "had", "this", "that", "these", "those",
  "it", "its", "there", "here", "very", "really", "so", "just", "also",
]);
const PRONOUNS = new Set([
  "i", "you", "he", "she", "we", "they", "me", "him", "her", "us", "them",
  "my", "your", "his", "our", "their", "mine", "yours",
]);

export function spokenTokens(text: string): string[] {
  const tokens: string[] = [];
  for (const raw of text.toLowerCase().replace(/[’‘]/g, "'").split(/[^a-z0-9']+/)) {
    if (!raw) continue;
    const expanded = CONTRACTIONS[raw];
    if (expanded) {
      tokens.push(...expanded);
      continue;
    }
    const clean = raw.replace(/'s$/, "").replace(/'/g, "");
    if (clean) tokens.push(clean);
  }
  return tokens;
}

function canonical(word: string): string {
  return HOMOPHONES[word] ?? NUMBER_WORDS[word] ?? word;
}

function stem(word: string): string {
  if (word.length > 5 && word.endsWith("ing")) return word.slice(0, -3);
  if (word.length > 4 && word.endsWith("ied")) return `${word.slice(0, -3)}y`;
  if (word.length > 4 && word.endsWith("ed")) return word.slice(0, -2);
  if (word.length > 3 && word.endsWith("es")) return word.slice(0, -2);
  if (word.length > 3 && word.endsWith("s")) return word.slice(0, -1);
  return word;
}

function editDistance(a: string, b: string): number {
  const rows = Array.from({ length: a.length + 1 }, (_, i) => [i]);
  for (let j = 1; j <= b.length; j++) rows[0]?.push(j);
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      const row = rows[i];
      const prev = rows[i - 1];
      if (!row || !prev) continue;
      row[j] = Math.min((prev[j] ?? 0) + 1, (row[j - 1] ?? 0) + 1, (prev[j - 1] ?? 0) + cost);
    }
  }
  return rows[a.length]?.[b.length] ?? Math.max(a.length, b.length);
}

// Endings the recognizer commonly drops; the word itself was still said.
const WORD_VARIANTS: Record<string, string> = {
  eaten: "eat",
};

function wordsMatch(target: string, heard: string): boolean {
  const a = canonical(target);
  const b = canonical(heard);
  if (a === b) return true;
  if ((WORD_VARIANTS[a] ?? a) === (WORD_VARIANTS[b] ?? b)) return true;
  if (stem(a) === stem(b)) return true;
  // Near misses the recognizer often produces for accented speech.
  if (a.length >= 4 && b.length >= 4) {
    const allowed = a.length >= 7 ? 2 : 1;
    if (editDistance(a, b) <= allowed) return true;
  }
  return false;
}

function wordWeight(word: string): number {
  if (FUNCTION_WORDS.has(word)) return 0.6;
  if (PRONOUNS.has(word)) return 0.8;
  if (word === "please" || word === "thanks" || word === "thank") return 1;
  return 2;
}

export interface SpokenWordResult {
  word: string;
  matched: boolean;
  heardAs?: string;
}

export interface PronunciationResult {
  transcript: string;
  /** 0-100, weighted by how much of the target was heard. */
  score: number;
  passed: boolean;
  words: SpokenWordResult[];
  matchedCount: number;
  totalCount: number;
  missing: string[];
}

function judgeOne(target: string, transcript: string): PronunciationResult {
  const targetWords = spokenTokens(target);
  const heardWords = spokenTokens(transcript).filter(
    (w) => w !== "um" && w !== "uh" && w !== "hmm",
  );
  const n = targetWords.length;
  const m = heardWords.length;

  // Alignment: match target words to heard words in order, maximizing the
  // weighted match so dropped small words hurt much less than dropped
  // content words.
  const dp: number[][] = Array.from({ length: n + 1 }, () =>
    Array.from({ length: m + 1 }, () => 0),
  );
  for (let i = n - 1; i >= 0; i--) {
    for (let j = m - 1; j >= 0; j--) {
      const targetWord = targetWords[i] ?? "";
      const heardWord = heardWords[j] ?? "";
      const skipTarget = dp[i + 1]?.[j] ?? 0;
      const skipHeard = dp[i]?.[j + 1] ?? 0;
      const match = wordsMatch(targetWord, heardWord)
        ? wordWeight(targetWord) + (dp[i + 1]?.[j + 1] ?? 0)
        : -Infinity;
      const row = dp[i];
      if (row) row[j] = Math.max(skipTarget, skipHeard, match);
    }
  }
  const words: SpokenWordResult[] = targetWords.map((word) => ({
    word,
    matched: false,
  }));
  let i = 0;
  let j = 0;
  while (i < n && j < m) {
    const targetWord = targetWords[i] ?? "";
    const heardWord = heardWords[j] ?? "";
    const here = dp[i]?.[j] ?? 0;
    if (
      wordsMatch(targetWord, heardWord) &&
      here === wordWeight(targetWord) + (dp[i + 1]?.[j + 1] ?? 0)
    ) {
      const entry = words[i];
      if (entry) {
        entry.matched = true;
        if (heardWord !== targetWord) entry.heardAs = heardWord;
      }
      i++;
      j++;
    } else if (here === (dp[i + 1]?.[j] ?? 0)) {
      i++;
    } else {
      j++;
    }
  }

  const totalWeight = targetWords.reduce((sum, w) => sum + wordWeight(w), 0);
  const matchedWeight = words.reduce(
    (sum, w) => sum + (w.matched ? wordWeight(w.word) : 0),
    0,
  );
  const score =
    totalWeight > 0 ? Math.round((matchedWeight / totalWeight) * 100) : 0;
  const contentWords = words.filter(
    (w) => !FUNCTION_WORDS.has(w.word) && !PRONOUNS.has(w.word),
  );
  const contentMatched = contentWords.filter((w) => w.matched).length;
  const contentRatio =
    contentWords.length > 0 ? contentMatched / contentWords.length : 1;
  const passed =
    n <= 1 ? score >= 100 : score >= 60 || (score >= 55 && contentRatio >= 0.75);

  return {
    transcript,
    score,
    passed,
    words,
    matchedCount: words.filter((w) => w.matched).length,
    totalCount: n,
    missing: words.filter((w) => !w.matched).map((w) => w.word),
  };
}

/** Judge a spoken attempt; when the recognizer offers alternatives, the
 *  closest one counts, so a understandable accent is not punished. */
export function judgePronunciation(
  target: string,
  transcript: string,
  alternatives: string[] = [],
): PronunciationResult {
  const candidates = [transcript, ...alternatives].filter(
    (text, index, all) => text.trim() && all.indexOf(text) === index,
  );
  let best = judgeOne(target, transcript);
  for (const candidate of candidates.slice(1)) {
    const judged = judgeOne(target, candidate);
    if (
      judged.score > best.score ||
      (judged.score === best.score && judged.matchedCount > best.matchedCount)
    ) {
      best = judged;
    }
  }
  return best;
}

export function similarity(a: string, b: string): number {
  return judgePronunciation(a, b).score;
}

// ---------------- speaking practice panel ----------------

const ERROR_TEXT: Record<SpeechRecognitionErrorKind, string> = {
  denied:
    "麥克風被拒絕了，所以系統聽不到你唸。到手機的設定裡允許 Muse（或瀏覽器）使用麥克風，再回來按「再試一次」；不想開也沒關係，自己唸一次、按下面繼續，一樣過關拿獎勵。",
  "no-speech":
    "剛才沒有聽到聲音。按「再試一次」，看到「現在唸」再開始唸，靠近一點、唸大聲一點就好。",
  "no-mic":
    "找不到麥克風，所以系統沒辦法聽。自己唸一次、按下面繼續，一樣過關拿獎勵，不會卡住。",
  network:
    "語音辨識連線失敗，這次沒辦法判斷。按「再試一次」，或自己唸一次按下面繼續，一樣過關。",
  aborted: "剛才中斷了，沒有聽清楚。按「再試一次」，看到「現在唸」再慢慢唸一次。",
  unknown:
    "這次沒有聽清楚。按「再試一次」，看到「現在唸」再唸；或自己唸一次按下面繼續，一樣過關拿獎勵。",
};

/**
 * 口說練習：系統聽你唸、跟目標句比對、直接告訴你哪裡唸對哪裡沒聽到。
 * 不用自己猜發音對不對；不支援／被拒絕／安靜模式時保留自己確認的備案，
 * 一樣能過關拿獎勵，永遠不會卡住。
 */
export function SpeakingPractice({
  target,
  tone = "card",
  onPass,
  onRetry,
}: {
  target: string;
  tone?: "card" | "feedback";
  onPass?: () => void;
  /** Practising again (mic or slow demo): cancels a pending auto-advance. */
  onRetry?: () => void;
}) {
  const [quiet] = useQuietMode();
  const [result, setResult] = useState<PronunciationResult | null>(null);
  const [attempts, setAttempts] = useState(0);
  const [interim, setInterim] = useState("");
  const [demoHint, setDemoHint] = useState(false);
  const onPassRef = useRef(onPass);
  useEffect(() => {
    onPassRef.current = onPass;
  });

  const recognition = useSpeechRecognition(
    (text, alternatives) => {
      const judged = judgePronunciation(target, text, alternatives);
      setResult(judged);
      setAttempts((count) => count + 1);
      setInterim("");
      setDemoHint(false);
      if (judged.passed) onPassRef.current?.();
    },
    {
      onInterim: setInterim,
      // A passing attempt is judged immediately; a partial one waits a
      // beat in case the rest of the sentence is still coming.
      isComplete: (text) => judgePronunciation(target, text).passed,
    },
  );

  // A new target starts fresh (parents also key this component).
  useEffect(() => {
    setResult(null);
    setAttempts(0);
    setInterim("");
    setDemoHint(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [target]);

  const panelClass =
    tone === "feedback"
      ? "bg-white/60 text-[#2b5c00]"
      : "bg-[var(--surface-alt)] text-[var(--text)]";

  if (quiet) {
    return (
      <div className={`mt-3 rounded-2xl p-3 text-left ${panelClass}`} role="status">
        <p className="text-sm font-black">🤫 安靜模式：不用開口</p>
        <p className="mt-1 text-sm font-semibold opacity-85">
          在心裡唸一次就好，按下面繼續，一樣過關拿獎勵。方便說話時切回一般模式，系統會聽你唸、幫你判斷發音。
        </p>
      </div>
    );
  }

  if (!recognition.supported) {
    return (
      <div className={`mt-3 rounded-2xl p-3 text-left ${panelClass}`} role="status">
        <p className="text-sm font-black">🎤 這個瀏覽器不支援語音辨識</p>
        <p className="mt-1 text-sm font-semibold opacity-85">
          系統沒辦法聽你唸。先聽示範、自己跟著唸一次，按下面繼續，一樣過關拿獎勵，不會卡住。
        </p>
      </div>
    );
  }

  function beginSpeaking() {
    onRetry?.();
    setInterim("");
    setResult(null);
    setDemoHint(false);
    recognition.start();
  }

  function pressMic() {
    if (recognition.listening) {
      recognition.stop();
      return;
    }
    beginSpeaking();
  }

  function playSlowDemo() {
    onRetry?.();
    if (recognition.listening) recognition.stop();
    recognition.clearError();
    speak(target, 0.55);
    setDemoHint(true);
  }

  return (
    <div className={`mt-3 rounded-2xl p-3 text-left ${panelClass}`}>
      <p className="text-sm font-black">
        🎤 口說練習：唸給系統聽，我幫你判斷
      </p>
      <p className="font-en mt-1 text-base font-bold leading-snug">{target}</p>

      {recognition.listening ? (
        <div className="mt-3" role="status" aria-live="polite">
          {recognition.phase === "starting" ? (
            <>
              <p className="flex items-center gap-2 text-base font-black text-[#9a6a00]">
                <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--gold)] text-[#7a5800]">
                  <Mic size={18} />
                </span>
                {recognition.retrying
                  ? "剛才沒聽到，我再聽一次…"
                  : "麥克風開啟中…先不要唸"}
              </p>
              <button
                type="button"
                onClick={recognition.stop}
                className="mt-3 rounded-full bg-[var(--surface)] px-4 py-2.5 text-sm font-bold shadow-sm"
              >
                取消
              </button>
            </>
          ) : (
            <>
              <p className="flex items-center gap-2 text-lg font-black text-[#c92a2a]">
                <span className="anim-pulse-ring inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#ff4b4b] text-white">
                  <Mic size={20} />
                </span>
                {recognition.stopping
                  ? "唸完了，我判斷一下…"
                  : recognition.heardSound
                    ? "有聽到聲音了，唸完整句"
                    : "現在唸！"}
              </p>
              {!recognition.stopping && !recognition.heardSound && (
                <p className="mt-1 text-sm font-semibold opacity-85">
                  麥克風已經開了，唸完整句，停一下就好。
                </p>
              )}
              {interim && (
                <p className="font-en mt-2 text-sm font-semibold opacity-80">
                  我聽到：{interim}
                </p>
              )}
              {!recognition.stopping && (
                <button
                  type="button"
                  onClick={recognition.stop}
                  className="btn-game mt-3 rounded-full bg-[var(--ink)] px-4 py-2.5 text-sm font-black text-[var(--on-ink)]"
                >
                  唸完了，看結果
                </button>
              )}
            </>
          )}
        </div>
      ) : (
        (
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <button
              type="button"
              aria-label={`用麥克風唸：${target}`}
              onClick={pressMic}
              className="btn-game flex items-center gap-1.5 rounded-full bg-[#ff4b4b] px-4 py-2.5 text-sm font-black text-white"
            >
              <Mic size={16} />
              {attempts > 0
                ? "再唸一次"
                : recognition.micWarm
                  ? "按麥克風唸（不用再授權）"
                  : "按麥克風，我唸給系統聽"}
            </button>
            <button
              type="button"
              onClick={playSlowDemo}
              className="flex items-center gap-1 rounded-full bg-white/70 px-4 py-2.5 text-sm font-bold text-[#2b5c00]"
            >
              <Turtle size={16} /> 聽慢速示範
            </button>
          </div>
        )
      )}

      {recognition.micWarm && !recognition.listening && (
        <p className="mt-2 text-xs font-bold opacity-80" role="status">
          🎤 麥克風保持開啟中，下一題不用再授權（90 秒沒用會自動關閉，上方可以手動關）
        </p>
      )}

      {demoHint && !recognition.listening && (
        <p className="mt-2 text-sm font-semibold opacity-85" role="status">
          🐢 聽完慢速示範，再按麥克風唸一次就好。
        </p>
      )}

      {recognition.error && !recognition.listening && (
        <div
          className="anim-pop mt-3 rounded-2xl bg-[#fff3cd] p-3 text-[#6b4e00]"
          role="alert"
        >
          <p className="text-sm font-bold leading-relaxed">
            {ERROR_TEXT[recognition.error]}
          </p>
          <button
            type="button"
            onClick={beginSpeaking}
            className="btn-game mt-2 rounded-full bg-[#ff4b4b] px-4 py-2 text-sm font-black text-white"
          >
            {recognition.error === "denied"
              ? "我已允許麥克風，再試一次"
              : "再試一次"}
          </button>
        </div>
      )}

      {result && !recognition.listening && (
        <div
          className={`anim-pop mt-3 rounded-2xl p-3 ${
            result.passed ? "bg-[#d7ffb8] text-[#2b5c00]" : "bg-[#fff3cd] text-[#6b4e00]"
          }`}
          role="status"
          aria-live="polite"
        >
          <p className="text-base font-black">
            {result.passed
              ? result.score >= 85
                ? `✅ 通過！唸得很清楚（${result.score}%）`
                : `✅ 通過！口音沒關係，聽得懂就好（${result.score}%）`
              : `💪 差一點（${result.score}%），再唸一次就好`}
          </p>
          <p className="mt-1 text-sm font-semibold">
            我聽到你唸：
            <span className="font-en font-bold">“{result.transcript}”</span>
          </p>
          <div className="mt-2 flex flex-wrap gap-1.5" aria-label="每個單詞的判斷結果">
            {result.words.map((entry, index) => (
              <span
                key={`${entry.word}-${index}`}
                className={`font-en inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-sm font-black ${
                  entry.matched
                    ? "bg-[var(--green)] text-white"
                    : "bg-white/80 text-[#b42318] underline decoration-dotted decoration-2 underline-offset-4"
                }`}
              >
                {entry.matched ? <Check size={14} strokeWidth={3} /> : <X size={14} strokeWidth={3} />}
                {entry.word}
              </span>
            ))}
          </div>
          <p className="mt-2 text-sm font-semibold leading-relaxed">
            {result.missing.length === 0
              ? "每個單詞都聽到了，唸得很好！"
              : result.passed
                ? `綠色是唸對的；「${result.missing.join("、")}」這次沒聽到，不影響通過，想練再唸一次。`
                : `綠色是唸對的；紅色「${result.missing.join("、")}」沒聽到或唸得不像，先聽慢速示範，再唸一次。`}
          </p>
          {!result.passed && attempts >= 2 && (
            <p className="mt-1 text-sm font-black">
              已經唸 {attempts} 次了，不用卡在這裡：按下面繼續一樣過關拿獎勵，之後還會再複習這句。
            </p>
          )}
        </div>
      )}

      {!result && !recognition.listening && (
        <p className="mt-2 text-xs font-semibold opacity-75">
          不用自己猜發音對不對，系統會告訴你。不想開麥克風也沒關係，自己唸一次按下面繼續，一樣過關。
        </p>
      )}
    </div>
  );
}
