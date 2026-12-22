import type { PluginHandlerContext } from "@getpaseo/plugin/server";
import { openPr } from "../shared/rules";
import { agentStamp, workspaceStamp } from "../shared/plan";
import { cursorStamp, readLastTurn } from "../shared/turn";

export type Paseo = PluginHandlerContext["paseo"];
type AgentListOptions = NonNullable<Parameters<Paseo["agents"]["list"]>[0]>;
export type Agent = Awaited<ReturnType<Paseo["agents"]["list"]>>["entries"][number]["agent"];
export type Workspace = NonNullable<Awaited<ReturnType<ReturnType<Paseo["workspaces"]["ref"]>["refresh"]>>>;

const PAGE = 100;
const MAX = 200;

/** Every agent matching `options`, page by page, at most 200. */
export async function listAgents(paseo: Paseo, options: AgentListOptions): Promise<Agent[]> {
  const out: Agent[] = [];
  let cursor: string | undefined;
  while (out.length < MAX) {
    const page = await paseo.agents.list({ ...options, page: { limit: PAGE, ...(cursor ? { cursor } : {}) } });
    out.push(...page.entries.map((e) => e.agent));
    if (!page.pageInfo.hasMore || !page.pageInfo.nextCursor) break;
    cursor = page.pageInfo.nextCursor;
  }
  return out.slice(0, MAX);
}

/** Visible (non-background) sessions of the workspace; a background judge never shows up here. */
export const visibleAgents = (paseo: Paseo, workspaceId: string) => listAgents(paseo, { filter: { workspaceId } });

/**
 * This session's subagents in this workspace, background ones included. A subagent created in
 * another worktree lives in another workspace: it is not shown, since a run may not reach it.
 */
export const subagentsOf = async (paseo: Paseo, agentId: string, workspaceId: string) =>
  (
    await listAgents(paseo, { includeBackground: true, filter: { labels: { "paseo.parent-agent-id": agentId }, includeBackground: true } })
  ).filter((a) => a.workspaceId === workspaceId);

export const JUDGE_LABEL = "paseo-im-done.role";
export const isJudge = (a: Agent) => a.labels?.[JUDGE_LABEL] === "judge";

/** Queued message count, or "failed" when the queue could not be read (which blocks). */
export const queueLength = (paseo: Paseo, id: string): Promise<number | "failed"> =>
  paseo.agents
    .ref(id)
    .queue.list()
    .then(
      (q) => q.items.length,
      () => "failed" as const,
    );

/** The latest turn of a session, read from one whole-turn tail page. */
export async function lastTurn(paseo: Paseo, id: string) {
  const page = await paseo.agents.ref(id).timeline.refetch({ direction: "tail", limit: 1, wholeTurns: true });
  return { turn: readLastTurn(page.entries), cursor: cursorStamp(page.endCursor) };
}

/** The agent's stamp now, read the same way the scan read it (with the timeline when `withCursor`). */
export async function currentAgentStamp(paseo: Paseo, agent: Agent, withCursor: boolean): Promise<string> {
  if (!withCursor) return agentStamp(agent);
  const { cursor } = await lastTurn(paseo, agent.id);
  return agentStamp(agent, cursor);
}

/** The workspace's stamp now. */
export async function currentWorkspaceStamp(paseo: Paseo, ws: Workspace): Promise<string> {
  const visible = (await visibleAgents(paseo, ws.id)).filter((a) => !isJudge(a));
  return workspaceStamp(ws.pinnedAt, openPr(ws), visible.map((a) => a.id));
}
