import { JUDGE_SCHEMA, type JudgeItem, type JudgeVerdict, judgePrompt, pickModel, readTurnVerdicts, readVerdicts } from "../shared/judge";
import { JUDGE_LABEL, listAgents, type Paseo } from "./read";

const TIMEOUT = 60_000;

type Judge = Awaited<ReturnType<ReturnType<Paseo["workspaces"]["ref"]>["agents"]["create"]>>;

/** Judges still reading, with their workspace, so a run can archive them before it starts (beside the label sweep). */
const running = new Map<Judge, string>();

/**
 * One background agent reads every item and gives a verdict per session. Fail closed: no provider,
 * a refused tool policy, a timeout or an answer that is not JSON make every row "ai_failed".
 * Session text goes only to the provider the user already runs, and is never logged.
 */
export async function runJudge(
  paseo: Paseo,
  workspaceId: string,
  items: readonly JudgeItem[],
  locale: string,
  signal: AbortSignal,
): Promise<Map<string, JudgeVerdict> | "ai_failed"> {
  if (items.length === 0) return new Map();
  if (signal.aborted) return "ai_failed";
  let judge: Judge;
  try {
    const pick = pickModel((await paseo.providers.snapshot()).entries);
    if (!pick) {
      console.log("[im-done] judge: no ready provider with a read-only mode");
      return "ai_failed";
    }
    judge = await paseo.workspaces.ref(workspaceId).agents.create({
      // The read-only mode keeps it from editing or running commands; the policy refuses every request
      // the mode still asks about. Reading files in the workspace without asking stays possible.
      config: {
        provider: pick.model,
        modeId: pick.modeId,
        toolPolicy: { preapproved: [], unmatched: "deny", denyMessage: "No tools. Answer with the structured output only." },
      },
      title: "im done: read last messages",
      prompt: judgePrompt(items, locale),
      outputSchema: JUDGE_SCHEMA as unknown as Record<string, unknown>,
      background: true,
      autoArchive: true,
      labels: { [JUDGE_LABEL]: "judge" },
    });
  } catch (e) {
    // tool_policy_unsupported lands here too: never retry without the policy.
    console.log(`[im-done] judge: not created (${firstLine(e)})`);
    return "ai_failed";
  }

  running.set(judge, workspaceId);
  const stop = () => void judge.archive().catch(() => {});
  signal.addEventListener("abort", stop, { once: true });
  try {
    // Folded while the judge was being created: the listener above never fires for a past abort.
    if (signal.aborted) {
      stop();
      return "ai_failed";
    }
    const result = await judge.waitForFinish(TIMEOUT);
    if (signal.aborted) {
      stop(); // folded or rescanned: nobody waits for the answer
      return "ai_failed";
    }
    if (result.status !== "idle") {
      console.log(`[im-done] judge: ended ${result.status}`);
      if (result.status === "timeout" || result.status === "permission") stop();
      return "ai_failed";
    }
    const ids = items.map((i) => i.id);
    const verdicts = readVerdicts(result.lastMessage, ids) ?? (await turnVerdicts(judge, ids));
    console.log(`[im-done] judge: ${items.length} read, ${verdicts ? "answered" : "answer not JSON"}`);
    return verdicts ?? "ai_failed";
  } catch (e) {
    console.log(`[im-done] judge: wait failed (${firstLine(e)})`);
    stop();
    return "ai_failed";
  } finally {
    signal.removeEventListener("abort", stop);
    running.delete(judge);
  }
}

/** The judge's assistant messages in its last turn, read when the final one is not the answer. */
async function turnVerdicts(judge: Judge, ids: readonly string[]): Promise<Map<string, JudgeVerdict> | null> {
  const page = await judge.timeline.refetch({ direction: "tail", limit: 1, wholeTurns: true }).catch(() => null);
  const texts = (page?.entries ?? []).flatMap((e) => (e.item.type === "assistant_message" ? [e.item.text] : []));
  return readTurnVerdicts(texts, ids);
}

/** Archives every judge in the workspace, found by label and in this process, so none is left reading. */
export async function sweepJudges(paseo: Paseo, workspaceId: string): Promise<void> {
  const known = [...running].filter(([, ws]) => ws === workspaceId).map(([j]) => j);
  const labelled = await listAgents(paseo, {
    includeBackground: true,
    filter: { workspaceId, labels: { [JUDGE_LABEL]: "judge" }, includeBackground: true },
  }).catch(() => []);
  await Promise.all([
    ...known.map((j) => j.archive().catch(() => {})),
    ...labelled.filter((a) => !a.archivedAt).map((a) => paseo.agents.ref(a.id).archive().catch(() => {})),
  ]);
}

const firstLine = (e: unknown) => ((e instanceof Error ? e.message : String(e)).split("\n")[0] ?? "").slice(0, 200);
