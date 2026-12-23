import assert from "node:assert/strict";
import { test } from "node:test";
import type { Row } from "../shared/rpc";
import { agentStamp, checkPlan, deleteDefaults, deleteHold, needsReading, visibleRows, ALL_SHOWN, stampBase, stampHasCursor, stampMatches, effectiveChecks, needsConfirm, orderSteps, type SessionInput, sessionRow, workspaceRow, workspaceStamp } from "../shared/plan.ts";

const agent = (id: string, over: Partial<SessionInput["agent"]> = {}): SessionInput["agent"] => ({
  id,
  title: `Session ${id}`,
  status: "idle",
  pendingPermissions: [],
  lastUserMessageAt: "2026-12-20T03:00:00Z",
  ...over,
});
const sibling = (id: string, verdict?: SessionInput["verdict"]) => sessionRow({ agent: agent(id), role: "sibling", block: null, cursor: "e:1", quote: "Done.", verdict });
const ws = { id: "wks_1", name: "fix-login", workspaceKind: "worktree" };
const keys = (rows: readonly { key: string }[]) => rows.map((r) => r.key);

test("only siblings judged done are pre-checked", () => {
  assert.equal(sibling("a", { verdict: "done", reason: { code: "ai", text: "Reported the fix." } }).checked, true);
  assert.equal(sibling("b", { verdict: "waiting_user", reason: { code: "ai", text: "Asks A or B." } }).checked, false);
  assert.equal(sibling("c", { verdict: "unclear", reason: { code: "ai", text: "Not sure." } }).checked, false);
  // No AI read it: shown as not sure, with the no-AI reason, unchecked.
  const unread = sibling("d");
  assert.equal(unread.checked, false);
  assert.equal(unread.verdict, "unclear");
  assert.deepEqual(unread.reason, { code: "no_ai" });
  // Being read by the AI: unchecked, and it keeps the workspace unchecked until the verdict comes.
  const reading = sessionRow({ agent: agent("r"), role: "sibling", block: null, cursor: "e:1", reading: true });
  assert.equal(reading.state, "reading");
  assert.equal(reading.checked, false);
  assert.equal(workspaceRow({ ws, sessionRows: [reading], prOpen: null, visibleAgentIds: ["r"] }).checked, false);
  const blocked = sessionRow({ agent: agent("e"), role: "sibling", block: { code: "today" } });
  assert.equal(blocked.checked, false);
  assert.equal(blocked.state, "blocked");
  // This session stays checked even when blocked; the button rules handle it.
  assert.equal(sessionRow({ agent: agent("f"), role: "current", block: { code: "running" } }).checked, true);
  assert.equal(sessionRow({ agent: agent("g"), role: "subagent", block: { code: "error" } }).checked, false);
  assert.equal(sessionRow({ agent: agent("h"), role: "subagent", block: null }).checked, true);
});

test("one unfinished sibling keeps the workspace unchecked", () => {
  const rows = [sessionRow({ agent: agent("cur"), role: "current", block: null }), sibling("a", { verdict: "done", reason: { code: "ai" } }), sibling("b")];
  const w = workspaceRow({ ws, sessionRows: rows, prOpen: null, visibleAgentIds: ["cur", "a", "b"] });
  assert.equal(w.checked, false);
  assert.deepEqual(w.reason, { code: "busy_sessions", params: { count: 1 } });
  const done = workspaceRow({ ws, sessionRows: rows.slice(0, 2), prOpen: null, visibleAgentIds: ["cur", "a"] });
  assert.equal(done.checked, true);
});

test("checking the workspace checks and locks every session row; unchecking restores previous checks", () => {
  const rows: Row[] = [
    sessionRow({ agent: agent("cur"), role: "current", block: null }),
    sibling("a"),
    workspaceRow({ ws, sessionRows: [], prOpen: null, visibleAgentIds: [] }),
  ];
  const user = new Map([["agent:cur", false], ["workspace:wks_1", true]]);
  const locked = effectiveChecks(rows, user);
  assert.deepEqual(locked.get("agent:cur"), { checked: true, locked: true });
  assert.deepEqual(locked.get("agent:a"), { checked: true, locked: true });
  user.set("workspace:wks_1", false);
  const back = effectiveChecks(rows, user);
  assert.deepEqual(back.get("agent:cur"), { checked: false, locked: false });
  assert.deepEqual(back.get("agent:a"), { checked: false, locked: false });
});

test("the workspace, a row checked against its verdict, or unsent text needs two presses; sessions only need one", () => {
  const cur = sessionRow({ agent: agent("cur"), role: "current", block: null });
  const sub = sessionRow({ agent: agent("sub"), role: "subagent", block: null });
  const done = sibling("a", { verdict: "done", reason: { code: "ai" } });
  const w = workspaceRow({ ws, sessionRows: [], prOpen: null, visibleAgentIds: [] });
  assert.equal(needsConfirm([cur, sub, done], false), null);
  assert.deepEqual(needsConfirm([cur, w], false), { key: "archiveConfirmWorkspace" });
  assert.deepEqual(needsConfirm([cur, sibling("b"), sessionRow({ agent: agent("c"), role: "sibling", block: { code: "today" } })], false), {
    key: "archiveConfirm",
    count: 2,
  });
  assert.deepEqual(needsConfirm([cur, done], true), { key: "archiveConfirmDraft" });
  assert.equal(needsConfirm([done], true), null);
});

const step = (role: string, key = role) => ({ key, role: role as "current" | "subagent" | "sibling" | "workspace" | "project" });

test("archive order is workspace, subagents, siblings, this session", () => {
  const s = [step("current"), step("sibling", "s1"), step("subagent"), step("workspace"), step("sibling", "s2")];
  assert.deepEqual(keys(orderSteps("archive", s)), ["workspace", "subagent", "s1", "s2", "current"]);
});

test("delete order is subagents, siblings, this session", () => {
  const s = [step("current"), step("sibling"), step("subagent")];
  assert.deepEqual(keys(orderSteps("delete", s)), ["subagent", "sibling", "current"]);
});

test("the delete step pre-selects only this session and its non-running subagents", () => {
  const cur = sessionRow({ agent: agent("cur"), role: "current", block: null });
  const sub = sessionRow({ agent: agent("sub"), role: "subagent", block: null, parentKey: cur.key });
  const busySub = sessionRow({ agent: agent("busy", { status: "running" }), role: "subagent", block: { code: "running" }, parentKey: cur.key });
  // A sibling judged done is pre-checked for archive, never for delete.
  const done = sibling("a", { verdict: "done", reason: { code: "ai" } });
  const w = workspaceRow({ ws, sessionRows: [cur, sub, done], prOpen: null, visibleAgentIds: ["cur", "a"] });
  const picks = deleteDefaults([cur, sub, busySub, done, w]);
  assert.deepEqual([...picks], [
    [cur.key, true],
    [sub.key, true],
    [busySub.key, false],
    [done.key, false],
  ]);
  // A running this-session is not pre-selected either.
  const running = sessionRow({ agent: agent("cur", { status: "running" }), role: "current", block: { code: "running" } });
  assert.equal(deleteDefaults([running]).get(running.key), false);
});

test("the delete step never pre-selects a blocked subagent, and holds the ones with work in flight", () => {
  const cur = sessionRow({ agent: agent("cur"), role: "current", block: null });
  const sub = (id: string, block: NonNullable<SessionInput["block"]>) => sessionRow({ agent: agent(id), role: "subagent", block, parentKey: cur.key });
  const failed = sub("err", { code: "error" });
  const queued = sub("q", { code: "queued" });
  const work = sub("bg", { code: "background", params: { on: "work" } });
  const waiting = sub("wait", { code: "background", params: { on: "agents" } });
  const asking = sub("perm", { code: "permission" });
  const picks = deleteDefaults([cur, failed, queued, work, waiting, asking]);
  for (const r of [failed, queued, work, waiting, asking]) assert.equal(picks.get(r.key), false, r.reason?.code);
  // An error ends no work: it can still be picked by hand. The others would lose work in flight.
  assert.equal(deleteHold(failed), null);
  for (const r of [queued, work, waiting, asking]) assert.equal(deleteHold(r)?.code, r.reason?.code);
  assert.equal(deleteHold(sessionRow({ agent: agent("run", { status: "running" }), role: "sibling", block: { code: "running" } }))?.code, "running");
  // This session blocked by queued messages is not pre-selected either.
  const curQueued = sessionRow({ agent: agent("cur"), role: "current", block: { code: "queued" } });
  assert.equal(deleteDefaults([curQueued]).get(curQueued.key), false);
});

test("agent stamps ignore updatedAt and activityAt but follow background work; workspace stamps ignore id order and follow new sessions", () => {
  const a = agent("a");
  const later = { ...a, updatedAt: "2026-12-22T09:00:00Z", activityAt: "2026-12-22T09:00:00Z" } as typeof a;
  assert.equal(agentStamp(a), agentStamp(later));
  assert.notEqual(agentStamp(a), agentStamp({ ...a, status: "running" }));
  assert.notEqual(agentStamp(a, "e:1"), agentStamp(a, "e:2"));
  assert.notEqual(agentStamp(a), agentStamp({ ...a, backgroundWork: { count: 1, runningCount: 1 } }));
  assert.notEqual(agentStamp(a), agentStamp({ ...a, waitingOn: 1 }));
  assert.equal(stampBase(agentStamp(a, "e:1")), agentStamp(a));
  assert.equal(stampHasCursor(agentStamp(a, "e:1")), true);
  assert.equal(stampHasCursor(agentStamp(a)), false);
  assert.equal(workspaceStamp(null, null, ["b", "a"]), workspaceStamp(null, null, ["a", "b"]));
  assert.notEqual(workspaceStamp(null, null, ["a", "b"]), workspaceStamp(null, null, ["a", "b", "c"]));
  assert.notEqual(workspaceStamp(null, null, ["a"]), workspaceStamp(null, { number: 1 }, ["a"]));
});

test("an archive plan with a project step, or a delete plan with a workspace step, is refused", () => {
  assert.throws(() => checkPlan("archive", [{ kind: "agent" }, { kind: "project" }]));
  assert.throws(() => checkPlan("delete", [{ kind: "agent" }, { kind: "workspace" }]));
  assert.doesNotThrow(() => checkPlan("archive", [{ kind: "agent" }, { kind: "workspace" }]));
});

test("a session the user unchecked keeps a late workspace default from checking it", () => {
  const cur = sessionRow({ agent: agent("cur"), role: "current", block: null });
  const sib = sibling("a", { verdict: "done", reason: { code: "ai" } });
  // The verdict came in after the user unchecked this session: the server now pre-checks the workspace.
  const w = workspaceRow({ ws, sessionRows: [cur, sib], prOpen: null, visibleAgentIds: ["cur", "a"] });
  assert.equal(w.checked, true);
  const checks = effectiveChecks([cur, sib, w], new Map([[cur.key, false]]));
  assert.deepEqual(checks.get(w.key), { checked: false, locked: false });
  assert.deepEqual(checks.get(cur.key), { checked: false, locked: false });
  // The user can still check the workspace on purpose, which checks and locks every session again.
  const onPurpose = effectiveChecks([cur, sib, w], new Map([[cur.key, false], [w.key, true]]));
  assert.deepEqual(onPurpose.get(cur.key), { checked: true, locked: true });
});

test("this session's background work that ended since the scan is not a change; new work is", () => {
  const busy = agentStamp(agent("cur", { backgroundWork: { count: 1, runningCount: 1 } }));
  const idle = agentStamp(agent("cur", { backgroundWork: { count: 0, runningCount: 0 } }));
  assert.equal(stampMatches("current", idle, busy), true);
  assert.equal(stampMatches("current", busy, idle), false);
  assert.equal(stampMatches("sibling", idle, busy), false);
  // Anything else that changed still counts.
  assert.equal(stampMatches("current", agentStamp(agent("cur", { status: "running" })), busy), false);
});

test("this session stays checked while it is read and after a not-done verdict, and shows the verdict", () => {
  const reading = sessionRow({ agent: agent("cur"), role: "current", block: null, cursor: "e:1", reading: true });
  assert.equal(reading.state, "reading");
  assert.equal(reading.checked, true);
  const waiting = sessionRow({ agent: agent("cur"), role: "current", block: null, cursor: "e:1", verdict: { verdict: "waiting_user", reason: { code: "ai", text: "Asks A or B." } } });
  assert.equal(waiting.checked, true);
  assert.equal(waiting.verdict, "waiting_user");
  assert.deepEqual(waiting.reason, { code: "ai", text: "Asks A or B." });
  // Archiving it anyway takes a second press.
  assert.deepEqual(needsConfirm([waiting], false), { key: "archiveConfirm", count: 1 });
  const done = sessionRow({ agent: agent("cur"), role: "current", block: null, cursor: "e:1", verdict: { verdict: "done", reason: { code: "ai" } } });
  assert.equal(needsConfirm([done], false), null);
});

test("this session not found done keeps the workspace unchecked", () => {
  const notDone = sessionRow({ agent: agent("cur"), role: "current", block: null, cursor: "e:1", verdict: { verdict: "unclear", reason: { code: "ai" } } });
  assert.equal(workspaceRow({ ws, sessionRows: [notDone], prOpen: null, visibleAgentIds: ["cur"] }).checked, false);
  const running = sessionRow({ agent: agent("cur", { status: "running" }), role: "current", block: { code: "running" } });
  assert.equal(workspaceRow({ ws, sessionRows: [running], prOpen: null, visibleAgentIds: ["cur"] }).checked, false);
  const done = sessionRow({ agent: agent("cur"), role: "current", block: null, cursor: "e:1", verdict: { verdict: "done", reason: { code: "ai" } } });
  assert.equal(workspaceRow({ ws, sessionRows: [done], prOpen: null, visibleAgentIds: ["cur"] }).checked, true);
});

test("the delete step does not pre-select this session when it was not found done", () => {
  const notDone = sessionRow({ agent: agent("cur"), role: "current", block: null, cursor: "e:1", verdict: { verdict: "waiting_user", reason: { code: "ai" } } });
  assert.equal(deleteDefaults([notDone]).get("agent:cur"), false);
});

test("rows the settings hide are left out, and what archiving still takes with them is said on the rows shown", () => {
  const rows: Row[] = [
    sessionRow({ agent: agent("cur"), role: "current", block: null }),
    sessionRow({ agent: agent("s1"), role: "subagent", block: null, parentKey: "agent:cur" }),
    sessionRow({ agent: agent("s2"), role: "subagent", block: null, parentKey: "agent:cur" }),
    sibling("a"),
    workspaceRow({ ws, sessionRows: [], prOpen: null, visibleAgentIds: [] }),
  ];
  assert.deepEqual(keys(visibleRows(rows, ALL_SHOWN)), keys(rows));
  const noSubs = visibleRows(rows, { ...ALL_SHOWN, subagents: false, siblings: false });
  assert.deepEqual(keys(noSubs), ["agent:cur", "workspace:wks_1"]);
  // Archiving this session archives its subagents; archiving the workspace archives every session in it.
  assert.deepEqual(noSubs[0].effects, [{ code: "subagents_too", params: { count: 2 } }]);
  assert.deepEqual(noSubs[1].effects.at(-1), { code: "hidden_sessions", params: { count: 3 } });
  // The input rows are not changed.
  assert.deepEqual(rows[0].effects, []);
  const wsOnly = visibleRows(rows, { thisSession: false, subagents: false, siblings: false, workspace: true });
  assert.deepEqual(keys(wsOnly), ["workspace:wks_1"]);
  assert.deepEqual(wsOnly[0].effects.at(-1), { code: "hidden_sessions", params: { count: 4 } });
  assert.deepEqual(visibleRows(rows, { thisSession: false, subagents: false, siblings: false, workspace: false }), []);
});

test("a session is read only when its row or the workspace row it decides is shown", () => {
  assert.equal(needsReading("sibling", ALL_SHOWN, true), true);
  assert.equal(needsReading("sibling", { ...ALL_SHOWN, siblings: false }, true), true); // the workspace row still needs it
  assert.equal(needsReading("sibling", { ...ALL_SHOWN, siblings: false, workspace: false }, true), false);
  assert.equal(needsReading("current", ALL_SHOWN, true), true);
  assert.equal(needsReading("current", ALL_SHOWN, false), false); // "Judge this session" is off
  assert.equal(needsReading("current", { ...ALL_SHOWN, thisSession: false, workspace: false }, true), false);
  assert.equal(needsReading("subagent", ALL_SHOWN, true), false);
});
