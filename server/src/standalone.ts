// Standalone server for running this app outside the Muse platform.
//
//   bun run dev        # build the client, then serve on http://localhost:3000
//
// It serves the built client (client/dist), dispatches POST /actions to the
// same action handlers the Muse host runs, stores progress in a local
// SQLite file (data/app.db, created empty on first run), and provides
// ctx.inference.complete via any OpenAI-compatible chat API:
//
//   OPENAI_API_KEY   required only for the AI features (daily lesson
//                    generation, conversation role-play, auto-filling a
//                    new word's meaning). The adventure map, quizzes,
//                    listening/shadowing, word book and mistake book all
//                    work without it.
//   OPENAI_BASE_URL  default https://api.openai.com/v1
//   OPENAI_MODEL     default gpt-4o-mini
//   DATABASE_PATH    default ./data/app.db
//   PORT             default 3000

import { Database } from "bun:sqlite";
import { existsSync, mkdirSync, readdirSync, readFileSync } from "node:fs";
import { dirname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";
import { drizzle } from "drizzle-orm/bun-sqlite";
import type { BatchItem } from "drizzle-orm/batch";
import { z, type AnyActionDef, type Ctx, type SpaceDb } from "@hatch/space-sdk";
import { Actions } from "./actions";
import * as schema from "./schema";

const rootDir = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const distDir = join(rootDir, "client", "dist");

// ---------- database (starts empty; no seed data) ----------

const dbPath = process.env.DATABASE_PATH ?? join(rootDir, "data", "app.db");
mkdirSync(dirname(dbPath), { recursive: true });
const sqlite = new Database(dbPath, { create: true });
sqlite.exec("PRAGMA journal_mode = WAL;");

function applyMigrations() {
  sqlite.exec(
    "CREATE TABLE IF NOT EXISTS _standalone_migrations (name TEXT PRIMARY KEY, applied_at INTEGER NOT NULL)",
  );
  const applied = new Set(
    sqlite
      .query("SELECT name FROM _standalone_migrations")
      .all()
      .map((r) => (r as { name: string }).name),
  );
  const dir = join(rootDir, "drizzle");
  for (const file of readdirSync(dir).filter((f) => f.endsWith(".sql")).sort()) {
    if (applied.has(file)) continue;
    const sql = readFileSync(join(dir, file), "utf8").replaceAll(
      "--> statement-breakpoint",
      "",
    );
    sqlite.transaction(() => {
      sqlite.exec(sql);
      sqlite
        .query("INSERT INTO _standalone_migrations (name, applied_at) VALUES (?, ?)")
        .run(file, Date.now());
    })();
    console.log(`applied migration ${file}`);
  }
}
applyMigrations();

const db = drizzle(sqlite, { schema }) as unknown as SpaceDb<typeof schema>;
// drizzle-orm/bun-sqlite has no batch(); run the statements in order
// (awaiting a sync query builder executes it).
db.batch = async (statements: [BatchItem<"sqlite">, ...BatchItem<"sqlite">[]]) => {
  for (const statement of statements) await statement;
};

// ---------- inference (OpenAI-compatible) ----------

async function inferenceComplete<T>(
  prompt: string,
  options: { schema: z.ZodType<T>; system?: string; timeout_secs?: number },
): Promise<T> {
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) {
    throw new Error(
      "這個功能需要 AI：請設定 OPENAI_API_KEY 環境變數後重新啟動（見 README）。闖關地圖、測驗、聽力跟讀、單詞本不需要金鑰就能玩。",
    );
  }
  const baseUrl = (process.env.OPENAI_BASE_URL ?? "https://api.openai.com/v1").replace(/\/$/, "");
  const model = process.env.OPENAI_MODEL ?? "gpt-4o-mini";
  const jsonSchema = JSON.stringify(z.toJSONSchema(options.schema));
  const system =
    (options.system ? `${options.system}\n` : "") +
    "Respond with a single JSON object matching this JSON Schema exactly. No markdown, no code fence, no extra text.\n" +
    jsonSchema;

  let lastError: unknown;
  for (let attempt = 0; attempt < 2; attempt++) {
    const res = await fetch(`${baseUrl}/chat/completions`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model,
        response_format: { type: "json_object" },
        messages: [
          { role: "system", content: system },
          {
            role: "user",
            content:
              attempt === 0
                ? prompt
                : `${prompt}\n\nYour previous reply did not match the schema (${String(lastError)}). Reply again with valid JSON only.`,
          },
        ],
      }),
      signal: AbortSignal.timeout((options.timeout_secs ?? 90) * 1000),
    });
    if (!res.ok) {
      throw new Error(`AI 服務回應錯誤（${res.status}），請稍後再試`);
    }
    const body = (await res.json()) as {
      choices?: { message?: { content?: string } }[];
    };
    const content = body.choices?.[0]?.message?.content ?? "";
    try {
      return options.schema.parse(JSON.parse(content));
    } catch (error) {
      lastError = error;
    }
  }
  throw new Error("AI 回覆格式不正確，請再試一次");
}

const ctx: Ctx = {
  db: <TSchema extends Record<string, unknown>>() =>
    db as unknown as SpaceDb<TSchema>,
  inference: { complete: inferenceComplete },
  invalidateQueries: () => {},
};

// ---------- HTTP server ----------

async function handleAction(req: Request): Promise<Response> {
  let payload: { action?: unknown; args?: unknown };
  try {
    payload = (await req.json()) as typeof payload;
  } catch {
    return Response.json({ error: { message: "請求格式不正確" } }, { status: 400 });
  }
  const name = typeof payload.action === "string" ? payload.action : "";
  const def = Actions[name as keyof typeof Actions] as AnyActionDef | undefined;
  if (!def) {
    return Response.json({ error: { message: `未知動作：${name}` } }, { status: 404 });
  }
  try {
    const args = def.request.parse(payload.args ?? {});
    const result = await def.handler(ctx, args);
    return Response.json({ result: def.response.parse(result) });
  } catch (error) {
    const message =
      error instanceof z.ZodError
        ? "輸入內容不正確，請檢查後再試"
        : error instanceof Error
          ? error.message
          : "發生錯誤，請再試一次";
    return Response.json({ error: { message } }, { status: 400 });
  }
}

function serveStatic(pathname: string): Response {
  const relative = normalize(decodeURIComponent(pathname)).replace(/^(\.\.[/\\])+/, "");
  const filePath = join(distDir, relative === "/" ? "index.html" : relative);
  if (filePath.startsWith(distDir) && existsSync(filePath)) {
    return new Response(Bun.file(filePath));
  }
  // SPA fallback
  const index = join(distDir, "index.html");
  if (existsSync(index)) return new Response(Bun.file(index));
  return new Response("Client not built yet. Run: bun run build", { status: 503 });
}

const port = Number(process.env.PORT ?? 3000);
Bun.serve({
  port,
  async fetch(req) {
    const url = new URL(req.url);
    if (url.pathname === "/actions" && req.method === "POST") {
      return handleAction(req);
    }
    return serveStatic(url.pathname);
  },
});
console.log(`english-learning-game running at http://localhost:${port}`);
console.log(`database: ${dbPath} (starts empty — stage 1, 0 XP)`);
if (!process.env.OPENAI_API_KEY) {
  console.log("OPENAI_API_KEY not set: AI features (daily lesson, chat) are off; the game itself works.");
}
