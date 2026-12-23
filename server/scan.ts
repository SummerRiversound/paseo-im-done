import type { SubscriptionEvent, SubscriptionInput } from "@getpaseo/plugin";
import type { PluginSettings, PluginSubscriptionContext } from "@getpaseo/plugin/server";
import { sentenceBlock } from "../shared/heuristics";
import { type JudgeItem, type JudgeVerdict, MAX_JUDGED, pickForJudge } from "../shared/judge";
import { ALL_SHOWN, needsReading, type Placed, placeSessions, type SessionInput, type Show, sessionRow, visibleRows, workspaceRow } from "../shared/plan";
import type { Row, scanSubscription } from "../shared/rpc";
import { agentBlock, openPr } from "../shared/rules";
import type { prefSettings } from "../shared/settings";
import type { LastTurn } from "../shared/turn";
import { findPaseo } from "./cli";
import { recallVerdict, rememberVerdict, runJudge, sweepJudges } from "./judge";
import { type Agent, lastTurn, queueLength, workspaceAgents } from "./read";

type Input = SubscriptionInput<typeof scanSubscription>;
type Ctx = PluginSubscriptionContext<SubscriptionEvent<typeof scanSubscription>>;

/** This session or a sibling that passed stages 1 and 2: its last turn goes to the judge. */
interface ToJudge {
  placed: Placed<Agent>;
  turn: LastTurn;
  cursor: string;
}

const rowVerdict = (v: JudgeVerdict): NonNullable<SessionInput["verdict"]> => ({ verdict: v.verdict, reason: v.reason ? { code: "ai", text: v.reason } : { code: "ai" } });

/**
 * Reads this session, its subagents, the other sessions of the workspace and the workspace, applies
 * the snapshot rules (stage 1) and the last-turn sentence rules (stage 2), and pushes one list.
 * This session and the siblings that pass both show as reading; a judge (stage 3) then reads them,
 * and their rows and the recomputed workspace row follow as `row` events, then one `judged` event.
 */
export async function serveScan(input: Input, ctx: Ctx, prefs: PluginSettings<typeof prefSettings.schema>) {
  try {
    return await scan(input, ctx, prefs);
  } catch (e) {
    // The card shows only the first line; the log keeps the reason for later.
    console.log(`[im-done] scan failed: ${(e instanceof Error ? e.message : String(e)).split("\n")[0]}`);
    throw e;
  }
}

async function scan(input: Input, { paseo, push, signal }: Ctx, prefs: PluginSettings<typeof prefSettings.schema>) {
  void sweepJudges(paseo);
  // Looked up alongside the reads, not after them: the first lookup runs `paseo --version`.
  const cli = findPaseo();
  const [found, ws] = await Promise.all([paseo.agents.ref(input.agentId).refresh(), paseo.workspaces.ref(input.workspaceId).refresh()]);
  const current = found?.agent;
  if (!current || !ws?.projectId || current.workspaceId !== input.workspaceId) throw new Error("This session or its workspace is no longer there.");
  const { projectId } = ws;

  const [{ agents, truncated }, terminals] = await Promise.all([
    workspaceAgents(paseo, input.workspaceId),
    // Unknown is not worth failing the scan for: the row then does not mention terminals.
    paseo.workspaces.ref(input.workspaceId).terminals.list().then((r) => r.entries.length, () => 0),
  ]);
  const sessions = placeSessions([current, ...agents.filter((a) => a.id !== current.id)], current.id);

  // Off in the plugin settings: this session is not read; only its live state (a turn, a permission) warns.
  const saved = await prefs.read();
  const judgeThisSession = saved.status !== "ready" || saved.values.judgeThisSession;
  // Rows the user chose to see; hidden ones are still read when they decide a row shown.
  const show: Show = saved.status === "ready" ? saved.values.show : ALL_SHOWN;
  const now = new Date();
  const prOpen = openPr(ws);
  const queues = await Promise.all(sessions.map((s) => queueLength(paseo, s.agent.id)));
  const toJudge: ToJudge[] = [];
  const rows: Row[] = await Promise.all(
    sessions.map(async (placed, i): Promise<Row> => {
      const { agent, role } = placed;
      const block = agentBlock(agent, { queue: queues[i], prOpen, now, timeZone: input.timeZone, role });
      if (block || !needsReading(role, show, judgeThisSession)) return sessionRow({ ...placed, block });
      // Stage 2: read the last turn; one that cannot be read blocks this row, not the scan.
      try {
        const { turn, cursor } = await lastTurn(paseo, agent.id);
        const sentence = sentenceBlock(turn);
        const known = sentence ? undefined : recallVerdict(agent.id, cursor, input.locale);
        const reading = !sentence && !known;
        if (reading) toJudge.push({ placed, turn, cursor });
        return sessionRow({ ...placed, block: sentence, cursor, quote: turn.quote || undefined, reading, verdict: known && rowVerdict(known) });
      } catch {
        return sessionRow({ ...placed, block: { code: "read_failed" } });
      }
    }),
  );

  const wsRow = (sessionRows: readonly Row[]) => workspaceRow({ ws, sessionRows, prOpen, sessions: agents, truncated, terminals });
  rows.push(wsRow(rows));

  const canDelete = (await cli) !== null;
  if (signal.aborted) return;
  await push({ type: "list", rows: visibleRows(rows, show), canDelete });
  const blocked = rows.filter((r) => r.state === "blocked").length;
  console.log(`[im-done] scan: ${rows.length - 1} sessions, ${blocked} blocked, ${toJudge.length} to read`);

  if (toJudge.length > 0) {
    // Not awaited: the subscription is open now, and the rows follow as the judge answers.
    void judge(input, { paseo, push, signal }, projectId, rows, toJudge, wsRow, show).catch((e) =>
      console.log(`[im-done] judge step failed: ${(e instanceof Error ? e.message : String(e)).split("\n")[0]}`),
    );
  }
  // Stay open until the card folds; folding aborts `signal`, which archives a judge still reading.
  return () => {};
}

async function judge(
  input: Input,
  { paseo, push, signal }: Pick<Ctx, "paseo" | "push" | "signal">,
  projectId: string,
  listed: readonly Row[],
  toJudge: readonly ToJudge[],
  wsRow: (sessionRows: readonly Row[]) => Row,
  show: Show,
) {
  const items = toJudge.map(
    (s): JudgeItem => ({
      id: s.placed.agent.id,
      title: s.placed.agent.title ?? "",
      user: s.turn.user,
      assistant: s.turn.assistant,
      lastUserMessageAt: s.placed.agent.lastUserMessageAt ?? null,
    }),
  );
  const rows = [...listed]; // the pushed list stays as it was sent
  // Pushes a changed row as the card shows it (with its notes), or nothing when the settings hide it.
  const pushShown = async (row: Row) => {
    const i = rows.findIndex((r) => r.key === row.key);
    if (i >= 0) rows[i] = row;
    const shown = visibleRows(rows, show).find((r) => r.key === row.key);
    if (shown && !signal.aborted) await push({ type: "row", row: shown });
  };
  // This session is always read: its verdict is the line the user looks at first.
  const isCurrent = (i: JudgeItem) => i.id === input.agentId;
  const picked = pickForJudge(items.filter((i) => !isCurrent(i)), MAX_JUDGED - (items.some(isCurrent) ? 1 : 0));
  const judged = [...items.filter(isCurrent), ...picked.judged];
  const tooMany = picked.tooMany;
  const verdicts = await runJudge(paseo, projectId, judged, input.locale, signal);
  if (signal.aborted) return;

  const failed = verdicts === "ai_failed";
  const over = new Set(tooMany.map((i) => i.id));
  for (const { placed, turn, cursor } of toJudge) {
    const { id } = placed.agent;
    let verdict: NonNullable<SessionInput["verdict"]>;
    if (over.has(id)) verdict = { verdict: "unclear", reason: { code: "too_many" } };
    else if (failed) verdict = { verdict: "unclear", reason: { code: "ai_failed" } };
    else {
      const v = verdicts.get(id) ?? { verdict: "unclear" as const, reason: "" };
      rememberVerdict(id, cursor, input.locale, v);
      verdict = rowVerdict(v);
    }
    if (signal.aborted) return;
    await pushShown(sessionRow({ ...placed, block: null, cursor, quote: turn.quote || undefined, verdict }));
  }
  if (signal.aborted) return;
  await pushShown(wsRow(rows.filter((r) => r.kind === "agent")));
  await push({ type: "judged", failed });
}
