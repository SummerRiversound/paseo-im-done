// Rows and their default checks, what the client may change, how many presses a run needs, the
// order steps run in, and the stamps that tell the server nothing changed since the scan.
import { agentBlock, agentEffects, type AgentFacts, type OpenPr, type SessionRole, workspaceBlock, workspaceEffects, type WorkspaceFacts } from "./rules.ts";
import type { Reason, Row, Step, Verdict } from "./rpc";

const STAMP_FIELDS = 7;

/**
 * Only values a decision used: no updatedAt or activityAt, which the judge's own work changes.
 * Background work and waiting on other agents are in, since a rule blocks on them.
 */
export function agentStamp(a: AgentFacts, cursor?: string): string {
  const bg = a.backgroundWork;
  const base = [
    a.status,
    a.activeTurn?.turnId ?? "",
    a.pendingPermissions.length,
    a.lastUserMessageAt ?? "",
    a.archivedAt ?? "",
    bg?.runningCount ?? bg?.count ?? 0,
    a.waitingOn ?? 0,
  ].join("|");
  return cursor === undefined ? base : `${base}|${cursor}`;
}

/** Whether a sibling's stamp carries a timeline cursor, so a re-check must read the timeline too. */
export const stampHasCursor = (stamp: string) => stamp.split("|").length > STAMP_FIELDS;

/** The stamp without its timeline cursor: what a snapshot alone can re-check. */
export const stampBase = (stamp: string) => stamp.split("|").slice(0, STAMP_FIELDS).join("|");

const BACKGROUND_FIELD = 5;

/**
 * Whether a session still matches the stamp the user confirmed. For this session, background work
 * that ended since the scan is not a change: the button unblocked live when it did. Work that is
 * running now still is.
 */
export function stampMatches(role: Step["role"], now: string, scanned: string): boolean {
  if (now === scanned) return true;
  if (role !== "current") return false;
  const n = now.split("|");
  const s = scanned.split("|");
  if (n[BACKGROUND_FIELD] !== "0") return false;
  s[BACKGROUND_FIELD] = "0";
  return n.join("|") === s.join("|");
}

/** A new visible session changes it; a background judge (not visible) does not. */
export function workspaceStamp(pinnedAt: string | null | undefined, prOpen: OpenPr | null, visibleAgentIds: readonly string[]): string {
  return [pinnedAt ?? "", prOpen ? 1 : 0, [...visibleAgentIds].sort().join(",")].join("|");
}

export interface SessionInput {
  agent: AgentFacts & { id: string; title: string | null };
  role: SessionRole;
  block: Reason | null;
  parentKey?: string;
  /** Siblings whose last turn was read: the timeline cursor and the closing sentence. */
  cursor?: string;
  quote?: string;
  /** The AI's verdict on a sibling that passed every rule; absent when no AI read it. */
  verdict?: { verdict: Verdict; reason: Reason };
  /** Passed every rule and the judge is reading it now. */
  reading?: boolean;
}

export const agentKey = (id: string) => `agent:${id}`;
export const workspaceKey = (id: string) => `workspace:${id}`;

/**
 * One session row with its default check. Only siblings the AI judged done are pre-checked. This
 * session stays checked whatever the rules or the AI say: pressing its chip says the user is done, so
 * a verdict only warns (archive asks for a second press); archiving can be undone by messaging it.
 */
export function sessionRow(s: SessionInput): Row {
  const a = s.agent;
  const base = {
    key: agentKey(a.id),
    kind: "agent" as const,
    id: a.id,
    title: (a.title ?? "").slice(0, 200),
    role: s.role,
    ...(s.parentKey ? { parentKey: s.parentKey } : {}),
    running: a.status === "running" || a.status === "initializing" || !!a.activeTurn,
    effects: agentEffects(a),
    stamp: agentStamp(a, s.cursor),
    ...(s.quote ? { quote: s.quote.slice(0, 80) } : {}),
  };
  const keep = s.role === "current";
  if (s.block) return { ...base, state: "blocked", checked: keep, reason: s.block };
  if (s.role === "subagent") return { ...base, state: "ready", checked: true };
  if (s.reading) return { ...base, state: "reading", checked: keep };
  if (!s.verdict) return keep ? { ...base, state: "ready", checked: true } : { ...base, state: "ready", checked: false, verdict: "unclear", reason: { code: "no_ai" } };
  return { ...base, state: "ready", checked: keep || s.verdict.verdict === "done", verdict: s.verdict.verdict, reason: s.verdict.reason };
}

export interface WorkspaceInput {
  ws: WorkspaceFacts & { id: string; name: string; title?: string | null };
  sessionRows: readonly Row[];
  prOpen: OpenPr | null;
  visibleAgentIds: readonly string[];
}

/** The workspace row, pre-checked only when every rule passes and every session row is checked. */
export function workspaceRow({ ws, sessionRows, prOpen, visibleAgentIds }: WorkspaceInput): Row {
  // A row checked against its verdict (this session not found done) is not settled either.
  const block = workspaceBlock(ws, sessionRows.map((r) => ({ checked: r.checked && !againstVerdict(r) })), prOpen);
  return {
    key: workspaceKey(ws.id),
    kind: "workspace",
    id: ws.id,
    title: (ws.title || ws.name).slice(0, 200),
    role: "workspace",
    state: block ? "blocked" : "ready",
    checked: !block,
    running: false,
    ...(block ? { reason: block } : {}),
    effects: workspaceEffects(ws),
    stamp: workspaceStamp(ws.pinnedAt, prOpen, visibleAgentIds),
  };
}

export interface Check {
  checked: boolean;
  /** Checked because the workspace row is: archiving a workspace archives its sessions. */
  locked: boolean;
}

/**
 * The checks the user sees: server defaults, the user's overrides, and the workspace lock. A session
 * the user unchecked keeps the workspace's default off, so a verdict that arrives later cannot check
 * the workspace (and lock that session back on) behind the user's back.
 */
export function effectiveChecks(rows: readonly Row[], overrides: ReadonlyMap<string, boolean>): Map<string, Check> {
  const userUnchecked = rows.some((r) => r.kind === "agent" && overrides.get(r.key) === false);
  const own = (r: Row) => overrides.get(r.key) ?? (r.kind === "workspace" && userUnchecked ? false : r.checked);
  const wsChecked = rows.some((r) => r.kind === "workspace" && own(r));
  return new Map(rows.map((r) => [r.key, r.kind === "agent" && wsChecked ? { checked: true, locked: true } : { checked: own(r), locked: false }]));
}

/** A checked row the rules or the AI did not clear: the user checked it against the verdict. */
export const againstVerdict = (r: Row) => r.state !== "ready" || (r.verdict !== undefined && r.verdict !== "done");

export type Confirm = { key: "archiveConfirmWorkspace" } | { key: "archiveConfirm"; count: number } | { key: "archiveConfirmDraft" };

/** Whether the run needs a second press, and which label asks for it (first match wins). */
export function needsConfirm(checked: readonly Row[], draft: boolean): Confirm | null {
  if (checked.some((r) => r.kind === "workspace")) return { key: "archiveConfirmWorkspace" };
  const against = checked.filter(againstVerdict).length;
  if (against > 0) return { key: "archiveConfirm", count: against };
  if (draft && checked.some((r) => r.role === "current")) return { key: "archiveConfirmDraft" };
  return null;
}

// Blocks that mean work is still in flight (a turn, a permission, queued messages, background work):
// a delete would destroy it, so such a session cannot be picked at all.
const IN_FLIGHT = new Set(["running", "permission", "queued", "background"]);

/** Why a session cannot be deleted from the list as scanned (work still in flight), or null. */
export function deleteHold(r: Row): Reason | null {
  if (r.running) return { code: "running" };
  return r.state === "blocked" && r.reason && IN_FLIGHT.has(r.reason.code) ? r.reason : null;
}

/**
 * The delete step's first picks: this session and its subagents, only when the rules (and, for this
 * session, the AI) found them done. Siblings start unpicked (deleting another session is chosen by hand), and a blocked row
 * (error, queued, background, ...) is never pre-picked.
 */
export function deleteDefaults(rows: readonly Row[]): Map<string, boolean> {
  return new Map(
    rows.filter((r) => r.kind === "agent").map((r) => [r.key, r.state === "ready" && !r.running && (r.verdict === undefined || r.verdict === "done") && (r.role === "current" || r.role === "subagent")]),
  );
}

/** Refuses a plan that mixes actions: archive never removes a project, delete never a workspace. */
export function checkPlan(action: "archive" | "delete", steps: readonly Pick<Step, "kind">[]) {
  if (action === "archive" && steps.some((s) => s.kind === "project")) throw new Error("An archive cannot include a project step.");
  if (action === "delete" && steps.some((s) => s.kind === "workspace")) throw new Error("A delete cannot include a workspace step.");
}

const ARCHIVE_ORDER = ["workspace", "subagent", "sibling", "current"];
const DELETE_ORDER = ["project", "subagent", "sibling", "current"];

/** Archive: workspace, subagents, siblings, this session last. Delete: the same without the workspace. */
export function orderSteps<S extends Pick<Step, "role">>(action: "archive" | "delete", steps: readonly S[]): S[] {
  const order = action === "archive" ? ARCHIVE_ORDER : DELETE_ORDER;
  return [...steps].sort((a, b) => order.indexOf(a.role) - order.indexOf(b.role));
}

/** Which rows the card shows, from the plugin settings. */
export interface Show {
  thisSession: boolean;
  subagents: boolean;
  siblings: boolean;
  workspace: boolean;
}
export const ALL_SHOWN: Show = { thisSession: true, subagents: true, siblings: true, workspace: true };

const shownBy: Record<Row["role"], keyof Show | null> = { current: "thisSession", subagent: "subagents", sibling: "siblings", workspace: "workspace", member: null };

/**
 * The rows the settings show. A hidden row still goes with what is archived, so the rows shown say
 * so: this session takes its subagents along, and the workspace takes every session in it.
 */
export function visibleRows(rows: readonly Row[], show: Show): Row[] {
  const isShown = (r: Row) => {
    const k = shownBy[r.role];
    return k === null || show[k];
  };
  const hiddenSubs = rows.filter((r) => r.role === "subagent" && !isShown(r)).length;
  const hiddenAgents = rows.filter((r) => r.kind === "agent" && !isShown(r)).length;
  return rows.filter(isShown).map((r) => {
    if (r.role === "current" && hiddenSubs > 0) return { ...r, effects: [...r.effects, { code: "subagents_too", params: { count: hiddenSubs } }] };
    if (r.kind === "workspace" && hiddenAgents > 0) return { ...r, effects: [...r.effects, { code: "hidden_sessions", params: { count: hiddenAgents } }] };
    return r;
  });
}

/**
 * Whether a session's last turn is read (sentence rules and AI): only when its row is shown or it
 * decides the workspace row's default. Subagents are never read; this session not when it is off.
 */
export function needsReading(role: SessionRole, show: Show, judgeThisSession: boolean): boolean {
  if (role === "current") return judgeThisSession && (show.thisSession || show.workspace);
  if (role === "sibling") return show.siblings || show.workspace;
  return false;
}
