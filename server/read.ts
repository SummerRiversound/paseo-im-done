import type { PluginHandlerContext } from "@getpaseo/plugin/server";
import { openPr } from "../shared/rules.ts";
import { agentStamp, workspaceStamp } from "../shared/plan.ts";
import { cursorStamp, readLastTurn } from "../shared/turn.ts";

export type Paseo = PluginHandlerContext["paseo"];
export type Agent = Awaited<ReturnType<Paseo["agents"]["list"]>>["entries"][number]["agent"];
export type Workspace = NonNullable<Awaited<ReturnType<ReturnType<Paseo["workspaces"]["ref"]>["refresh"]>>>;

const PAGE = 100;
const MAX = 200;

/** The workspace's live agents, background ones included, newest first, at most 200; `truncated` when there are more. */
export async function workspaceAgents(paseo: Paseo, workspaceId: string): Promise<{ agents: Agent[]; truncated: boolean }> {
  const out: Agent[] = [];
  let cursor: string | undefined;
  while (out.length < MAX) {
    const page = await paseo.agents.list({
      includeBackground: true,
      filter: { workspaceId, includeBackground: true },
      sort: [{ key: "created_at", direction: "desc" }],
      page: { limit: PAGE, ...(cursor ? { cursor } : {}) },
    });
    out.push(...page.entries.map((e) => e.agent));
    if (!page.pageInfo.hasMore || !page.pageInfo.nextCursor) return { agents: out, truncated: false };
    cursor = page.pageInfo.nextCursor;
  }
  return { agents: out.slice(0, MAX), truncated: true };
}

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
  return workspaceStamp(ws.pinnedAt, openPr(ws), (await workspaceAgents(paseo, ws.id)).agents);
}
