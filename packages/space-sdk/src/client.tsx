// Minimal standalone compatibility shim for `@hatch/space-sdk/client`:
// a typed RPC client that POSTs `{ action, args }` to `./actions`, a shared
// React Query client, and a safe-area scrim. See README.md.

import { QueryClient } from "@tanstack/react-query";
import type { CSSProperties } from "react";
import type { z } from "zod";
import type { AnyActionDef } from "./index";

export const spaceQueryClient = new QueryClient();

// `ApiResponse<typeof api, "getHome">` — derived from the client itself.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AnyClient = Record<string, (...args: any[]) => Promise<any>>;

export type ApiRequest<TClient extends AnyClient, TName extends keyof TClient> =
  Parameters<TClient[TName]>[0];

export type ApiResponse<TClient extends AnyClient, TName extends keyof TClient> =
  Awaited<ReturnType<TClient[TName]>>;

type ActionClient<TActions extends Record<keyof TActions, AnyActionDef>> = {
  [K in keyof TActions]: (
    args: z.input<TActions[K]["request"]>,
  ) => Promise<z.output<TActions[K]["response"]>>;
};

export function createActionClient<
  TActions extends Record<keyof TActions, AnyActionDef>,
>(): ActionClient<TActions> {
  return new Proxy({} as ActionClient<TActions>, {
    get(_target, prop) {
      if (typeof prop !== "string") return undefined;
      return async (args: unknown) => {
        const res = await fetch("./actions", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ action: prop, args: args ?? {} }),
        });
        const body = (await res.json().catch(() => null)) as
          | { result?: unknown; error?: { message?: string } }
          | null;
        if (!res.ok || body?.error) {
          throw new Error(body?.error?.message ?? `請求失敗（${res.status}），請再試一次`);
        }
        return body?.result;
      };
    },
  });
}

/** Fills the top safe area (notch / status bar) with the page background. */
export function SafeAreaTopScrim({
  backgroundColor,
  style,
}: {
  backgroundColor?: string;
  style?: CSSProperties;
}) {
  return (
    <div
      aria-hidden
      style={{
        height: "env(safe-area-inset-top, 0px)",
        backgroundColor,
        ...style,
      }}
    />
  );
}
