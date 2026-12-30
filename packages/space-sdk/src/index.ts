// Minimal standalone compatibility shim for the subset of the Muse
// `@hatch/space-sdk` API this app uses. On the Muse platform the real SDK
// provides these; here `defineAction` just records the config and the
// standalone server (server/src/standalone.ts) dispatches to the handlers.
//
// This is NOT the Muse SDK and is not affiliated with it beyond matching
// the call shapes this app was written against.

import type { BunSQLiteDatabase } from "drizzle-orm/bun-sqlite";
import type { BatchItem } from "drizzle-orm/batch";
import { z } from "zod";

export { z };

/** Drizzle database plus the `batch` helper the platform ctx provides. */
export type SpaceDb<TSchema extends Record<string, unknown>> =
  BunSQLiteDatabase<TSchema> & {
    batch: (statements: [BatchItem<"sqlite">, ...BatchItem<"sqlite">[]]) => Promise<void>;
  };

export interface InferenceOptions<T> {
  schema: z.ZodType<T>;
  system?: string;
  timeout_secs?: number;
}

export interface Ctx {
  db<TSchema extends Record<string, unknown>>(): SpaceDb<TSchema>;
  inference: {
    complete<T>(prompt: string, options: InferenceOptions<T>): Promise<T>;
  };
  /** On Muse this invalidates client queries; standalone it is a no-op
   *  (the client refetches after mutations). */
  invalidateQueries(): void;
}

export interface ActionDef<
  TRequest extends z.ZodType = z.ZodType,
  TResponse extends z.ZodType = z.ZodType,
> {
  description: string;
  request: TRequest;
  response: TResponse;
  handler: (ctx: Ctx, args: z.output<TRequest>) => Promise<z.output<TResponse>>;
}

/** Type-erased action definition, for dispatch tables. */
export interface AnyActionDef {
  description: string;
  request: z.ZodType;
  response: z.ZodType;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  handler: (ctx: Ctx, args: any) => Promise<any>;
}

export type ActionsModule = Record<string, AnyActionDef>;

export function defineAction<
  TRequest extends z.ZodType,
  TResponse extends z.ZodType,
>(config: ActionDef<TRequest, TResponse>): ActionDef<TRequest, TResponse> {
  return config;
}

export class InferenceSchemaError extends Error {
  static is(error: unknown): error is InferenceSchemaError {
    return error instanceof Error && error.name === "InferenceSchemaError";
  }
  constructor(message: string) {
    super(message);
    this.name = "InferenceSchemaError";
  }
}
