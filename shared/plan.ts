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

// Background work, and waitingOn, which counts it too.
const WORK_FIELDS = [5, 6];

/**
 * Whether a session still matches the stamp the user confirmed. For this session, work that ended
 * since the scan is not a change: the button unblocked live when it did. Work that started is.
 */
export function stampMatches(role: Step["role"], now: string, scanned: string): boolean {
  if (now === scanned) return true;
  if (role !== "current") return false;
  const n = now.split("|");
  const s = scanned.split("|");
  for (const i of WORK_FIELDS) if (Number(n[i]) <= Number(s[i])) s[i] = n[i];
  return n.join("|") === s.join("|");
}

/**
 * A new visible session changes it, and so does a message to one: the workspace step is the only one
 * sent when the workspace goes, so it stands for the sessions in it too. Background helpers do not.
 */
export function workspaceStamp(pinnedAt: string | null | undefined, prOpen: OpenPr | null, sessions: readonly StampedSession[]): string {
  const visible = sessions.filter((s) => !s.background).map((s) => `${s.id}@${s.lastUserMessageAt ?? ""}`);
  return [pinnedAt ?? "", prOpen ? 1 : 0, visible.sort().join(",")].join("|");
}

export type StampedSession = { id: string; background?: boolean; lastUserMessageAt: string | null };

const PARENT_LABEL = "paseo.parent-agent-id";
const OPEN_TAB_LABEL = "paseo.open-agent-tab.";

export interface Placed<A> {
  agent: A;
  role: SessionRole;
  /** The session whose archive takes this one along. */
  parentKey?: string;
  /** A subagent of another session: it is not picked on its own by default. */
  ofSibling?: boolean;
}

/**
 * The workspace's sessions as the card lists them: this session, then the others, each followed by its
 * subagents. Background agents show only as subagents. Paseo archives a session's subagents with it,
 * except one open in a tab, which it lets go: that one has no parentKey and stays a choice of its own.
 */
export function placeSessions<A extends { id: string; labels?: Record<string, string>; background?: boolean }>(agents: readonly A[], currentId: string): Placed<A>[] {
  const byId = new Map(agents.map((a) => [a.id, a]));
  const parentOf = (a: A) => byId.get(a.labels?.[PARENT_LABEL] ?? "");
  const inTab = (a: A) => Object.entries(a.labels ?? {}).some(([k, v]) => k.startsWith(OPEN_TAB_LABEL) && v === "true");
  const out = new Map<string, Placed<A>>();
  const add = (agent: A, role: SessionRole, ofSibling: boolean) => {
    if (out.has(agent.id)) return;
    const parent = parentOf(agent);
    out.set(agent.id, { agent, role, ...(parent && !inTab(agent) ? { parentKey: agentKey(parent.id) } : {}), ...(ofSibling && role === "subagent" ? { ofSibling } : {}) });
    for (const child of agents) if (parentOf(child) === agent) add(child, "subagent", ofSibling);
  };
  const current = byId.get(currentId);
  if (current) add(current, "current", false);
  for (const a of agents) if (!a.background && !parentOf(a)) add(a, "sibling", true);
  return [...out.values()];
}

const isVerdict = (code: string): code is Verdict => ["waiting_user", "waiting_review", "deferred"].includes(code);

export interface SessionInput {
  agent: AgentFacts & { id: string; title: string | null };
  role: SessionRole;
  block: Reason | null;
  parentKey?: string;
  ofSibling?: boolean;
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
  // A sentence rule says what the AI would: the row shows it as a verdict.
  if (s.block && isVerdict(s.block.code)) return { ...base, state: "ready", checked: keep, verdict: s.block.code };
  if (s.block) return { ...base, state: "blocked", checked: keep, reason: s.block };
  if (s.role === "subagent") return { ...base, state: "ready", checked: !s.ofSibling };
  if (s.reading) return { ...base, state: "reading", checked: keep };
  if (!s.verdict) return keep ? { ...base, state: "ready", checked: true } : { ...base, state: "ready", checked: false, verdict: "unclear", reason: { code: "no_ai" } };
  return { ...base, state: "ready", checked: keep || s.verdict.verdict === "done", verdict: s.verdict.verdict, reason: s.verdict.reason };
}

export interface WorkspaceInput {
  ws: WorkspaceFacts & { id: string; name: string; title?: string | null };
  sessionRows: readonly Row[];
  prOpen: OpenPr | null;
  sessions: readonly StampedSession[];
  /** The workspace has more sessions than `sessionRows`. */
  truncated?: boolean;
  terminals?: number;
}

/** The workspace row, pre-checked only when every rule passes and every session row is checked. */
export function workspaceRow({ ws, sessionRows, prOpen, sessions, truncated, terminals }: WorkspaceInput): Row {
  // A row checked against its verdict (this session not found done) is not settled either. A subagent
  // goes with its session, so only its own block counts.
  const settled = (r: Row) => r.state === "ready" && (r.role === "subagent" || (r.checked && !againstVerdict(r)));
  const reading = sessionRows.filter((r) => r.state === "reading").length;
  const unfinished = sessionRows.filter((r) => r.state !== "reading" && !settled(r)).length;
  const block = workspaceBlock(ws, { reading, unfinished, truncated }, prOpen);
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
    effects: workspaceEffects(ws, terminals),
    stamp: workspaceStamp(ws.pinnedAt, prOpen, sessions),
  };
}

export interface Check {
  checked: boolean;
  /** Checked because the row that takes it along is: the workspace, or the session it is a subagent of. */
  locked: "workspace" | "session" | null;
}

/**
 * The checks the user sees: server defaults, the user's overrides, and what goes along with a checked
 * row. A checked row that is not locked is a step of the run; a locked one is covered by it. A session
 * the user unchecked keeps the workspace's default off, so a verdict that arrives later cannot check
 * the workspace (and lock that session back on) behind the user's back.
 */
export function effectiveChecks(rows: readonly Row[], overrides: ReadonlyMap<string, boolean>): Map<string, Check> {
  const userUnchecked = rows.some((r) => r.kind === "agent" && overrides.get(r.key) === false);
  const own = (r: Row) => overrides.get(r.key) ?? (r.kind === "workspace" && userUnchecked ? false : r.checked);
  const wsChecked = rows.some((r) => r.kind === "workspace" && own(r));
  const byKey = new Map(rows.map((r) => [r.key, r]));
  const taken = (r: Row): boolean => {
    const parent = r.parentKey === undefined ? undefined : byKey.get(r.parentKey);
    return !!parent && (own(parent) || taken(parent));
  };
  const lock = (r: Row): Check["locked"] => (r.kind !== "agent" ? null : wsChecked ? "workspace" : taken(r) ? "session" : null);
  return new Map(
    rows.map((r) => {
      const locked = lock(r);
      return [r.key, { checked: locked !== null || own(r), locked }];
    }),
  );
}

/**
 * A row the rules or the AI did not clear. This session while it is still being read is not one: there
 * is nothing to warn about yet.
 */
export const againstVerdict = (r: Row) =>
  r.state === "blocked" || (r.state === "reading" && r.role !== "current") || (r.verdict !== undefined && r.verdict !== "done");

/** Unfinished subagents the settings hide that go with this row. */
const hiddenUnfinished = (r: Row) => Number(r.effects.find((e) => e.code === "subagents_too")?.params?.unfinished ?? 0);

export type Confirm =
  | { key: "archiveConfirmWorkspace" | "archiveConfirmWorking" | "archiveConfirmNotDone" | "archiveConfirmDraft" }
  | { key: "archiveConfirm"; count: number };

/**
 * Whether the run needs a second press, and which label says why (first match wins). `working`: this
 * session has work going right now, read live.
 */
export function needsConfirm(checked: readonly Row[], draft: boolean, working = false): Confirm | null {
  if (checked.some((r) => r.kind === "workspace")) return { key: "archiveConfirmWorkspace" };
  const against = checked.filter((r) => againstVerdict(r) || (working && r.role === "current"));
  const count = against.length + checked.reduce((n, r) => n + hiddenUnfinished(r), 0);
  if (count === 1 && against[0]?.role === "current") return { key: working || deleteHold(against[0]) ? "archiveConfirmWorking" : "archiveConfirmNotDone" };
  if (count > 0) return { key: "archiveConfirm", count };
  if (draft && checked.some((r) => r.role === "current")) return { key: "archiveConfirmDraft" };
  return null;
}

/**
 * Whether pressing the button does the same before and after a row changed: the same rows checked and
 * the same confirm asked for. Then a verdict landing between two presses need not undo the first.
 */
export function sameRun(before: readonly Row[], after: readonly Row[], overrides: ReadonlyMap<string, boolean>): boolean {
  const run = (rows: readonly Row[]) => {
    const checks = effectiveChecks(rows, overrides);
    const checked = rows.filter((r) => checks.get(r.key)?.checked);
    return JSON.stringify([checked.map((r) => r.key), needsConfirm(checked, false)]);
  };
  return run(before) === run(after);
}

// Blocks that mean work is still in flight (a turn, a permission, queued messages, background work):
// a delete would destroy it, so such a session cannot be picked at all.
const IN_FLIGHT = new Set(["running", "permission", "queued", "background"]);

/** Why a session cannot be deleted from the list as scanned (work still in flight), or null. */
export function deleteHold(r: Row): Reason | null {
  if (r.running) return { code: "running" };
  return r.state === "blocked" && r.reason && IN_FLIGHT.has(r.reason.code) ? r.reason : null;
}

/** The delete step's first picks: this session, only when it was found done. Every other one is picked by hand. */
export function deleteDefaults(rows: readonly Row[]): Map<string, boolean> {
  return new Map(rows.filter((r) => r.kind === "agent").map((r) => [r.key, r.role === "current" && r.verdict === "done" && !r.running]));
}

/** Refuses a plan the card never offers: delete never takes a workspace, and a workspace is archived alone. */
export function checkPlan(action: "archive" | "delete", steps: readonly Pick<Step, "kind">[]) {
  if (action === "delete" && steps.some((s) => s.kind === "workspace")) throw new Error("A delete cannot include a workspace step.");
  if (steps.length > 1 && steps.some((s) => s.kind === "workspace")) throw new Error("A workspace is archived on its own: its sessions go with it.");
}

const ORDER = ["workspace", "subagent", "sibling", "current"];

/** Subagents, then siblings, this session last. */
export function orderSteps<S extends Pick<Step, "role">>(steps: readonly S[]): S[] {
  return [...steps].sort((a, b) => ORDER.indexOf(a.role) - ORDER.indexOf(b.role));
}

/** Which rows the card shows, from the plugin settings. */
export interface Show {
  thisSession: boolean;
  subagents: boolean;
  siblings: boolean;
  workspace: boolean;
}
export const ALL_SHOWN: Show = { thisSession: true, subagents: true, siblings: true, workspace: true };

const shownBy: Record<Row["role"], keyof Show> = { current: "thisSession", subagent: "subagents", sibling: "siblings", workspace: "workspace" };

/**
 * The rows the settings show. A hidden row still goes with what is archived, so the rows shown say
 * so: a session takes its subagents along, and the workspace takes every session in it.
 */
export function visibleRows(rows: readonly Row[], show: Show): Row[] {
  const isShown = (r: Row) => show[shownBy[r.role]];
  const byKey = new Map(rows.map((r) => [r.key, r]));
  const parentOf = (r: Row) => (r.parentKey === undefined ? undefined : byKey.get(r.parentKey));
  // Hidden subagents a shown session takes along, by that session's key.
  const hiddenSubs = new Map<string, Row[]>();
  for (const r of rows.filter((x) => x.role === "subagent" && !isShown(x))) {
    let p = parentOf(r);
    while (p && !isShown(p)) p = parentOf(p);
    if (p) hiddenSubs.set(p.key, [...(hiddenSubs.get(p.key) ?? []), r]);
  }
  const hiddenAgents = rows.filter((r) => r.kind === "agent" && !isShown(r)).length;
  return rows.filter(isShown).map((r) => {
    const subs = hiddenSubs.get(r.key);
    if (subs) return { ...r, effects: [...r.effects, { code: "subagents_too", params: { count: subs.length, unfinished: subs.filter(againstVerdict).length } }] };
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
