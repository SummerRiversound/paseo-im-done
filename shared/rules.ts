// Stage 1: what the snapshots alone say. Each rule only blocks; passing them proves nothing yet.
import type { Reason } from "./rpc";

/** The agent snapshot fields the rules read (a subset of the daemon's agent snapshot). */
export interface AgentFacts {
  status: string;
  activeTurn?: { turnId: string } | null;
  pendingPermissions: readonly unknown[];
  attentionReason?: string | null;
  backgroundWork?: { count: number; runningCount?: number; heartbeatCount?: number };
  waitingOn?: number;
  lastUserMessageAt: string | null;
  archivedAt?: string | null;
}

/** The workspace descriptor fields the rules read. */
export interface WorkspaceFacts {
  workspaceKind: string;
  pinnedAt?: string | null;
  heartbeatCount?: number;
  gitRuntime?: { isPaseoOwnedWorktree?: boolean; isDirty?: boolean | null; aheadOfOrigin?: number | null } | null;
  githubRuntime?: { pullRequest?: { number?: number; state: string; isMerged: boolean } | null } | null;
}

export type SessionRole = "current" | "subagent" | "sibling";

/** An open, unmerged PR of the workspace, or null. */
export interface OpenPr {
  number?: number;
}

export function openPr(ws: WorkspaceFacts): OpenPr | null {
  const pr = ws.githubRuntime?.pullRequest;
  if (!pr || pr.isMerged || pr.state.toLowerCase() === "closed") return null;
  return pr.number === undefined ? {} : { number: pr.number };
}

/** The zone if Intl knows it, else UTC. */
export function safeZone(timeZone: string) {
  try {
    new Intl.DateTimeFormat("en-US", { timeZone });
    return timeZone;
  } catch {
    return "UTC";
  }
}

const day = (d: Date, timeZone: string) =>
  new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(d);

/** Whether `iso` falls on the same calendar day as `now` in the user's zone. */
export function isToday(iso: string | null | undefined, now: Date, timeZone: string): boolean {
  if (!iso) return false;
  const t = new Date(iso);
  if (Number.isNaN(t.getTime())) return false;
  const zone = safeZone(timeZone);
  return day(t, zone) === day(now, zone);
}

function clock(iso: string, timeZone: string) {
  return new Intl.DateTimeFormat("en-GB", { timeZone: safeZone(timeZone), hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(new Date(iso));
}

export interface BlockContext {
  /** Queued message count, or "failed" when the queue could not be read. */
  queue: number | "failed";
  prOpen: OpenPr | null;
  now: Date;
  timeZone: string;
  role: SessionRole;
}

/** The first rule that keeps this session from being called finished, or null. */
export function agentBlock(a: AgentFacts, ctx: BlockContext): Reason | null {
  if (a.pendingPermissions.length > 0 || a.attentionReason === "permission") return { code: "permission" };
  if (a.status === "running" || a.status === "initializing" || a.activeTurn) return { code: "running" };
  if (ctx.queue === "failed" || ctx.queue > 0) return { code: "queued" };
  // waitingOn counts the background work and the agents it waits for. `on` tells the client which live
  // value can clear it: its snapshot has the work count, not waitingOn.
  const work = a.backgroundWork?.runningCount ?? a.backgroundWork?.count ?? 0;
  if ((a.waitingOn ?? 0) > work) return { code: "background", params: { on: "agents" } };
  if (work > 0) return { code: "background", params: { on: "work" } };
  if (ctx.role === "current") return null;
  if (a.status === "error" || a.attentionReason === "error") return { code: "error" };
  if (ctx.role !== "sibling") return null;
  if (a.lastUserMessageAt && isToday(a.lastUserMessageAt, ctx.now, ctx.timeZone)) {
    return { code: "today", params: { time: clock(a.lastUserMessageAt, ctx.timeZone) } };
  }
  if (ctx.prOpen) return ctx.prOpen.number === undefined ? { code: "pr_open" } : { code: "pr_open", params: { number: ctx.prOpen.number } };
  return null;
}

/** What archiving this session also does, without blocking it. */
export function agentEffects(a: AgentFacts): Reason[] {
  return (a.backgroundWork?.heartbeatCount ?? 0) > 0 ? [{ code: "heartbeat" }] : [];
}

export interface SessionCounts {
  /** Not found done, once read. */
  unfinished: number;
  /** Still being read: no verdict yet, so neither done nor not. */
  reading: number;
  /** There are more sessions than were listed. */
  truncated?: boolean;
}

/** The first rule that keeps the workspace from being pre-checked, or null. */
export function workspaceBlock(ws: WorkspaceFacts, sessions: SessionCounts, prOpen: OpenPr | null): Reason | null {
  if (ws.pinnedAt) return { code: "pinned" };
  if (ws.workspaceKind !== "worktree") return { code: "not_worktree" };
  if ((ws.heartbeatCount ?? 0) > 0) return { code: "heartbeat" };
  if (prOpen) return prOpen.number === undefined ? { code: "pr_open" } : { code: "pr_open", params: { number: prOpen.number } };
  if (sessions.truncated) return { code: "too_many_sessions" };
  if (sessions.reading > 0) return { code: "reading_sessions", params: { count: sessions.reading } };
  if (sessions.unfinished > 0) return { code: "busy_sessions", params: { count: sessions.unfinished } };
  return null;
}

/** What archiving the workspace does to its folder, branch and terminals; always listed. */
export function workspaceEffects(ws: WorkspaceFacts, terminals = 0): Reason[] {
  const git = ws.gitRuntime;
  const out: Reason[] = [{ code: git?.isPaseoOwnedWorktree === true ? "worktree_removed" : "folder_kept" }];
  if (terminals > 0) out.push({ code: "terminals", params: { count: terminals } });
  if (git?.isDirty === true) out.push({ code: "dirty" });
  if ((git?.aheadOfOrigin ?? 0) > 0) out.push({ code: "unpushed", params: { count: git!.aheadOfOrigin! } });
  return out;
}
