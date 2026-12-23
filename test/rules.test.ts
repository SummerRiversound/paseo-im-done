import assert from "node:assert/strict";
import { test } from "node:test";
import { type AgentFacts, agentBlock, agentEffects, type BlockContext, isToday, openPr, type SessionCounts, type WorkspaceFacts, workspaceBlock, workspaceEffects } from "../shared/rules.ts";

const NOW = new Date("2026-12-22T06:00:00Z"); // 15:00 in Seoul
const idle = (over: Partial<AgentFacts> = {}): AgentFacts => ({
  status: "idle",
  pendingPermissions: [],
  lastUserMessageAt: "2026-12-20T03:00:00Z",
  ...over,
});
const ctx = (over: Partial<BlockContext> = {}): BlockContext => ({ queue: 0, prOpen: null, now: NOW, timeZone: "Asia/Seoul", role: "sibling", ...over });
const code = (a: AgentFacts, c: Partial<BlockContext> = {}) => agentBlock(a, ctx(c))?.code ?? null;
const counts = (over: Partial<SessionCounts> = {}): SessionCounts => ({ unfinished: 0, reading: 0, ...over });
const worktree = (over: Partial<WorkspaceFacts> = {}): WorkspaceFacts => ({ workspaceKind: "worktree", ...over });

test("a session waiting for a permission is not done", () => {
  assert.equal(code(idle({ pendingPermissions: [{}] })), "permission");
  assert.equal(code(idle({ attentionReason: "permission" })), "permission");
  assert.equal(code(idle({ attentionReason: "permission" }), { role: "current" }), "permission");
});

test("a running or initializing session is not done", () => {
  assert.equal(code(idle({ status: "running" })), "running");
  assert.equal(code(idle({ status: "initializing" })), "running");
  assert.equal(code(idle({ activeTurn: { turnId: "t1" } })), "running");
  assert.equal(code(idle({ status: "running" }), { role: "current" }), "running");
});

test("a session with queued messages is not done, and a queue that could not be read blocks too", () => {
  assert.equal(code(idle(), { queue: 2 }), "queued");
  assert.equal(code(idle(), { queue: "failed" }), "queued");
  assert.equal(code(idle(), { queue: "failed", role: "current" }), "queued");
});

test("a session with running background work or waiting on other agents is not done", () => {
  assert.equal(code(idle({ backgroundWork: { count: 1 } })), "background");
  assert.equal(code(idle({ backgroundWork: { count: 2, runningCount: 1 } })), "background");
  // runningCount wins over count when the daemon gives it.
  assert.equal(code(idle({ backgroundWork: { count: 2, runningCount: 0 } })), null);
  // waitingOn counts the background work too; only what is above it is other agents.
  assert.deepEqual(agentBlock(idle({ backgroundWork: { count: 1, runningCount: 1 }, waitingOn: 1 }), ctx()), { code: "background", params: { on: "work" } });
  assert.deepEqual(agentBlock(idle({ backgroundWork: { count: 1, runningCount: 1 }, waitingOn: 2 }), ctx()), { code: "background", params: { on: "agents" } });
  assert.deepEqual(agentBlock(idle({ waitingOn: 1 }), ctx()), { code: "background", params: { on: "agents" } });
});

test("a heartbeat alone does not block but is listed as an effect", () => {
  const a = idle({ backgroundWork: { count: 0, runningCount: 0, heartbeatCount: 1 } });
  assert.equal(code(a), null);
  assert.deepEqual(agentEffects(a), [{ code: "heartbeat" }]);
  assert.deepEqual(agentEffects(idle()), []);
});

test("an error stops a subagent or sibling, not this session", () => {
  assert.equal(code(idle({ status: "error" }), { role: "subagent" }), "error");
  assert.equal(code(idle({ attentionReason: "error" })), "error");
  assert.equal(code(idle({ status: "error" }), { role: "current" }), null);
});

test("a sibling the user chatted with today is blocked, this session is not", () => {
  const a = idle({ lastUserMessageAt: "2026-12-22T01:30:00Z" });
  assert.deepEqual(agentBlock(a, ctx()), { code: "today", params: { time: "10:30" } });
  assert.equal(code(a, { role: "current" }), null);
  assert.equal(code(a, { role: "subagent" }), null);
});

test("today is the user's day: 00:30 in Seoul and 15:30 UTC the day before are the same day", () => {
  const at = new Date("2026-12-21T15:30:00Z"); // 00:30 on the 22nd in Seoul
  assert.equal(isToday("2026-12-21T15:30:00Z", new Date("2026-12-22T14:00:00Z"), "Asia/Seoul"), true);
  assert.equal(isToday(at.toISOString(), new Date("2026-12-22T14:00:00Z"), "UTC"), false);
  assert.equal(isToday("2026-12-21T14:59:00Z", new Date("2026-12-22T14:00:00Z"), "Asia/Seoul"), false);
  assert.equal(isToday(null, NOW, "Asia/Seoul"), false);
});

test("an unknown time zone falls back to UTC", () => {
  assert.equal(isToday("2026-12-22T00:10:00Z", new Date("2026-12-22T23:50:00Z"), "Mars/Olympus"), true);
  assert.equal(isToday("2026-12-21T23:50:00Z", new Date("2026-12-22T00:10:00Z"), "Mars/Olympus"), false);
});

test("an open unmerged PR blocks even when approved and green; a merged or closed PR does not", () => {
  const pr = (state: string, isMerged: boolean, number?: number) => openPr({ workspaceKind: "worktree", githubRuntime: { pullRequest: { state, isMerged, ...(number ? { number } : {}) } } });
  assert.deepEqual(pr("OPEN", false, 12), { number: 12 });
  assert.deepEqual(pr("open", false), {});
  assert.equal(pr("MERGED", true, 12), null);
  assert.equal(pr("CLOSED", false, 12), null);
  assert.equal(openPr(worktree()), null);
  assert.deepEqual(agentBlock(idle(), ctx({ prOpen: { number: 12 } })), { code: "pr_open", params: { number: 12 } });
  assert.deepEqual(agentBlock(idle(), ctx({ prOpen: {} })), { code: "pr_open" });
  assert.equal(code(idle(), { prOpen: { number: 12 }, role: "subagent" }), null);
});

test("a pinned, main-checkout or heartbeat workspace is not pre-checked", () => {
  assert.equal(workspaceBlock(worktree({ pinnedAt: "2026-12-01T00:00:00Z" }), counts(), null)?.code, "pinned");
  assert.equal(workspaceBlock(worktree({ workspaceKind: "local_checkout" }), counts(), null)?.code, "not_worktree");
  assert.equal(workspaceBlock(worktree({ heartbeatCount: 1 }), counts(), null)?.code, "heartbeat");
  assert.equal(workspaceBlock(worktree(), counts(), { number: 3 })?.code, "pr_open");
  assert.equal(workspaceBlock(worktree(), counts(), null), null);
});

test("a workspace with an unfinished session is not pre-checked and says how many", () => {
  assert.deepEqual(workspaceBlock(worktree(), counts({ unfinished: 2 }), null), { code: "busy_sessions", params: { count: 2 } });
  // Until every session was read, how many are unfinished is not known.
  assert.deepEqual(workspaceBlock(worktree(), counts({ unfinished: 2, reading: 1 }), null), { code: "reading_sessions", params: { count: 1 } });
});

test('"worktree folder is removed" appears only for a Paseo-owned worktree; otherwise "folder stays"', () => {
  assert.deepEqual(workspaceEffects(worktree({ gitRuntime: { isPaseoOwnedWorktree: true } })), [{ code: "worktree_removed" }]);
  assert.deepEqual(workspaceEffects(worktree({ gitRuntime: { isPaseoOwnedWorktree: false } })), [{ code: "folder_kept" }]);
  assert.deepEqual(workspaceEffects(worktree()), [{ code: "folder_kept" }]);
  assert.deepEqual(workspaceEffects(worktree({ gitRuntime: { isPaseoOwnedWorktree: true, isDirty: true, aheadOfOrigin: 2 } })), [
    { code: "worktree_removed" },
    { code: "dirty" },
    { code: "unpushed", params: { count: 2 } },
  ]);
});

test("open terminals are listed as closed with the workspace", () => {
  assert.deepEqual(workspaceEffects(worktree(), 2), [{ code: "folder_kept" }, { code: "terminals", params: { count: 2 } }]);
});
