import { useEffect, useRef } from "react";

// ---------------- in-progress session persistence ----------------
// On a phone, idling on a question often means the screen locks, the user
// switches to chat, a microphone permission sheet appears, or the shell
// reclaims the webview — and the page reloads. Everything about "which
// stage, which question" used to live only in memory, so a reload dumped
// the player back on the home screen and lost the run. Snapshots below keep
// the current screen and per-stage progress in localStorage so coming back
// (after idle, leaving, or refreshing) resumes exactly where they left off.
// Player progress/XP/gems live server-side and are never touched here.

const PREFIX = "english-adventure-session-v1:";

export function readSnapshot<T>(key: string): T | null {
  try {
    const raw = localStorage.getItem(PREFIX + key);
    if (!raw) return null;
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

export function writeSnapshot(key: string, value: unknown): void {
  try {
    localStorage.setItem(PREFIX + key, JSON.stringify(value));
  } catch {
    // storage full/unavailable: the game still works, it just won't resume
  }
}

export function clearSnapshot(key: string): void {
  try {
    localStorage.removeItem(PREFIX + key);
  } catch {
    // ignore
  }
}

/**
 * Drops every session snapshot (nav position, per-stage runs, lesson
 * progress). Used by the full reset so a reload afterwards can't resume
 * an old stage or write cleared progress back. Preferences (quiet mode,
 * mic) live under other keys and are kept.
 */
export function clearAllSnapshots(): void {
  try {
    const keys: string[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (key?.startsWith(PREFIX)) keys.push(key);
    }
    for (const key of keys) localStorage.removeItem(key);
  } catch {
    // ignore
  }
}

/** Unique key for one run of a stage / one chat send, so a retry after a
 * lost response never double-awards XP server-side. */
export function newAttemptKey(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random()
    .toString(36)
    .slice(2, 8)}`;
}

/**
 * A finished run's snapshot is only restored onto its result screen briefly
 * (reload during reward settlement). After that, re-entering the stage
 * starts a fresh replay instead of landing on an old result.
 */
export function isRecentResult(finishedAt: number | undefined): boolean {
  return finishedAt != null && Date.now() - finishedAt < 10 * 60 * 1000;
}

/**
 * Writes the snapshot on every change, and once more on pagehide /
 * visibility-hidden so the very last state survives a sudden reload.
 */
export function useWriteSnapshot(
  key: string,
  value: unknown,
  active = true,
): void {
  const serialized = active ? JSON.stringify(value) : null;
  const latestRef = useRef<string | null>(serialized);
  latestRef.current = serialized;

  useEffect(() => {
    if (serialized != null) {
      try {
        localStorage.setItem(PREFIX + key, serialized);
      } catch {
        // ignore
      }
    }
  }, [key, serialized]);

  useEffect(() => {
    const flush = () => {
      const latest = latestRef.current;
      if (latest == null) return;
      try {
        localStorage.setItem(PREFIX + key, latest);
      } catch {
        // ignore
      }
    };
    const onVisibility = () => {
      if (document.visibilityState === "hidden") flush();
    };
    window.addEventListener("pagehide", flush);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      window.removeEventListener("pagehide", flush);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [key]);
}
