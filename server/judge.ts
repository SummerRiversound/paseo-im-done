import { mkdir } from "node:fs/promises";
import { homedir } from "node:os";
import { join } from "node:path";
import { JUDGE_SCHEMA, type JudgeItem, type JudgeVerdict, judgePrompt, pickModel, readTurnVerdicts, readVerdicts } from "../shared/judge.ts";
import type { Paseo } from "./read";

const TIMEOUT = 60_000;
const CACHE_MAX = 500;

type JudgeWorkspace = Awaited<ReturnType<Paseo["workspaces"]["create"]>>;
type Judge = Awaited<ReturnType<JudgeWorkspace["agents"]["create"]>>;

/** The empty folder every judge runs in: no project instructions to load, no files to read. */
const judgeDir = () => join(process.env.PASEO_HOME || join(homedir(), ".paseo"), "plugin-data", "paseo-im-done", "judge");

let swept: Promise<void> | null = null;

/**
 * Once per plugin start: archives judge workspaces left behind when the plugin or the daemon stopped
 * mid-read. A plugin gets no `paseo` before its first call, so the first scan starts it, and judges wait
 * for it, so it cannot take a new one for a leftover.
 */
export function sweepJudges(paseo: Paseo): Promise<void> {
  swept ??= (async () => {
    try {
      const { entries } = await paseo.workspaces.list({ filter: { cwd: judgeDir(), includeBackground: true } });
      await Promise.all(entries.map((w) => paseo.workspaces.ref(w.id).archive({ force: true })));
    } catch (e) {
      console.log(`[im-done] judge: leftovers not archived (${firstLine(e)})`);
    }
  })();
  return swept;
}

/**
 * One background agent reads every item and gives a verdict per session. It runs in a workspace of its
 * own, archived whatever happens: in the user's workspace, a judge that finishes starting after that
 * workspace is archived would come alive in it. Fail closed: no provider, a refused tool policy, a
 * timeout or an answer that is not JSON make every row "ai_failed". Session text is never logged.
 * `projectId` is the user's project: without one Paseo registers the folder as a project of its own,
 * which stays in the sidebar.
 */
export async function runJudge(
  paseo: Paseo,
  projectId: string,
  items: readonly JudgeItem[],
  locale: string,
  signal: AbortSignal,
): Promise<Map<string, JudgeVerdict> | "ai_failed"> {
  if (items.length === 0) return new Map();
  let workspace: JudgeWorkspace | undefined;
  try {
    await sweepJudges(paseo);
    const pick = pickModel((await paseo.providers.snapshot()).entries);
    if (!pick) {
      console.log("[im-done] judge: no ready provider with a read-only mode");
      return "ai_failed";
    }
    await mkdir(judgeDir(), { recursive: true });
    if (signal.aborted) return "ai_failed";
    workspace = await paseo.workspaces.create({ source: { kind: "directory", path: judgeDir(), projectId }, background: true, title: "im done" });
    if (signal.aborted) return "ai_failed";
    const judge = await workspace.agents.create({
      config: {
        provider: pick.model,
        modeId: pick.modeId,
        ...(pick.options ? { options: pick.options } : {}),
        // Refuses every request the mode still asks about.
        toolPolicy: { preapproved: [], unmatched: "deny", denyMessage: "No tools. Answer with the structured output only." },
      },
      title: "im done: read last messages",
      prompt: judgePrompt(items, locale),
      outputSchema: JUDGE_SCHEMA as unknown as Record<string, unknown>,
      background: true,
    });
    const result = await untilAborted(judge.waitForFinish(TIMEOUT), signal);
    // Folded or rescanned: nobody waits for the answer.
    if (!result) return "ai_failed";
    if (result.status !== "idle") {
      console.log(`[im-done] judge: ended ${result.status}`);
      return "ai_failed";
    }
    const ids = items.map((i) => i.id);
    const verdicts = readVerdicts(result.lastMessage, ids) ?? (await turnVerdicts(judge, ids));
    console.log(`[im-done] judge: ${items.length} read, ${verdicts ? "answered" : "answer not JSON"}`);
    return verdicts ?? "ai_failed";
  } catch (e) {
    // tool_policy_unsupported lands here too: never retry without the policy.
    console.log(`[im-done] judge: failed (${firstLine(e)})`);
    return "ai_failed";
  } finally {
    // Not awaited, so the verdict shows at once. Forced: a judge still reading is a warning otherwise.
    workspace?.archive({ force: true }).then(
      (r) => r.error && console.log(`[im-done] judge: workspace not archived (${firstLine(r.error)})`),
      (e) => console.log(`[im-done] judge: workspace not archived (${firstLine(e)})`),
    );
  }
}

/** The promise's value, or null as soon as `signal` aborts. */
function untilAborted<V>(promise: Promise<V>, signal: AbortSignal): Promise<V | null> {
  return new Promise((resolve, reject) => {
    if (signal.aborted) resolve(null);
    signal.addEventListener("abort", () => resolve(null), { once: true });
    promise.then(resolve, reject);
  });
}

/** The judge's assistant messages in its last turn, read when the final one is not the answer. */
async function turnVerdicts(judge: Judge, ids: readonly string[]): Promise<Map<string, JudgeVerdict> | null> {
  const page = await judge.timeline.refetch({ direction: "tail", limit: 1, wholeTurns: true }).catch(() => null);
  const texts = (page?.entries ?? []).flatMap((e) => (e.item.type === "assistant_message" ? [e.item.text] : []));
  return readTurnVerdicts(texts, ids);
}

// Verdicts by session, timeline position and language, oldest first: an unchanged session is not read again.
const known = new Map<string, JudgeVerdict>();
const cacheKey = (id: string, cursor: string, locale: string) => `${id}|${cursor}|${locale}`;

export const recallVerdict = (id: string, cursor: string, locale: string) => known.get(cacheKey(id, cursor, locale));

export function rememberVerdict(id: string, cursor: string, locale: string, v: JudgeVerdict) {
  // Unclear without a reason is how a session missing from the answer reads: ask again next time.
  if (v.verdict === "unclear" && !v.reason) return;
  known.set(cacheKey(id, cursor, locale), v);
  if (known.size > CACHE_MAX) known.delete(known.keys().next().value!);
}

const firstLine = (e: unknown) => ((e instanceof Error ? e.message : String(e)).split("\n")[0] ?? "").slice(0, 200);
