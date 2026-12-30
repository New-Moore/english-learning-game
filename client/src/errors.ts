/**
 * The server explains some failures in Chinese (for example a missing AI
 * key). Show those; hide raw technical messages the player can't act on.
 */
export function readableError(error: unknown): string | null {
  const message = error instanceof Error ? error.message : "";
  return /[\u4e00-\u9fff]/.test(message) ? message : null;
}
