import assert from "node:assert/strict";
import { test } from "node:test";
import { type Row, runRpc, scanSubscription } from "../shared/rpc.ts";
import { agentStamp, sameRun, checkPlan, placeSessions, deleteDefaults, deleteHold, needsReading, visibleRows, ALL_SHOWN, stampBase, stampHasCursor, stampMatches, effectiveChecks, needsConfirm, orderSteps, type SessionInput, sessionRow, workspaceRow, workspaceStamp } from "../shared/plan.ts";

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
const seen = (ids: string[]) => ids.map((id) => ({ id, lastUserMessageAt: null }));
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
  const w = workspaceRow({ ws, sessionRows: [reading, unread], prOpen: null, sessions: seen(["r"]) });
  assert.equal(w.checked, false);
  assert.deepEqual(w.reason, { code: "reading_sessions", params: { count: 1 } });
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
  const w = workspaceRow({ ws, sessionRows: rows, prOpen: null, sessions: seen(["cur", "a", "b"]) });
  assert.equal(w.checked, false);
  assert.deepEqual(w.reason, { code: "busy_sessions", params: { count: 1 } });
  const done = workspaceRow({ ws, sessionRows: rows.slice(0, 2), prOpen: null, sessions: seen(["cur", "a"]) });
  assert.equal(done.checked, true);
});

test("checking the workspace checks and locks every session row; unchecking restores previous checks", () => {
  const rows: Row[] = [
    sessionRow({ agent: agent("cur"), role: "current", block: null }),
    sibling("a"),
    workspaceRow({ ws, sessionRows: [], prOpen: null, sessions: [] }),
  ];
  const user = new Map([["agent:cur", false], ["workspace:wks_1", true]]);
  const locked = effectiveChecks(rows, user);
  assert.deepEqual(locked.get("agent:cur"), { checked: true, locked: "workspace" });
  assert.deepEqual(locked.get("agent:a"), { checked: true, locked: "workspace" });
  user.set("workspace:wks_1", false);
  const back = effectiveChecks(rows, user);
  assert.deepEqual(back.get("agent:cur"), { checked: false, locked: null });
  assert.deepEqual(back.get("agent:a"), { checked: false, locked: null });
});

test("the workspace, a row checked against its verdict, or unsent text needs two presses; sessions only need one", () => {
  const cur = sessionRow({ agent: agent("cur"), role: "current", block: null });
  const sub = sessionRow({ agent: agent("sub"), role: "subagent", block: null });
  const done = sibling("a", { verdict: "done", reason: { code: "ai" } });
  const w = workspaceRow({ ws, sessionRows: [], prOpen: null, sessions: [] });
  assert.equal(needsConfirm([cur, sub, done], false), null);
  assert.deepEqual(needsConfirm([cur, w], false), { key: "archiveConfirmWorkspace" });
  assert.deepEqual(needsConfirm([cur, sibling("b"), sessionRow({ agent: agent("c"), role: "sibling", block: { code: "today" } })], false), {
    key: "archiveConfirm",
    count: 2,
  });
  assert.deepEqual(needsConfirm([cur, done], true), { key: "archiveConfirmDraft" });
  assert.equal(needsConfirm([done], true), null);
});

const step = (role: string, key = role) => ({ key, role: role as "current" | "subagent" | "sibling" | "workspace" });

test("steps run subagents first, this session last", () => {
  const s = [step("current"), step("sibling", "s1"), step("subagent"), step("sibling", "s2")];
  assert.deepEqual(keys(orderSteps(s)), ["subagent", "s1", "s2", "current"]);
});

test("the delete step pre-selects only this session, and only when it was found done", () => {
  const cur = sessionRow({ agent: agent("cur"), role: "current", block: null, verdict: { verdict: "done", reason: { code: "ai" } } });
  const sub = sessionRow({ agent: agent("sub"), role: "subagent", block: null, parentKey: cur.key });
  const busySub = sessionRow({ agent: agent("busy", { status: "running" }), role: "subagent", block: { code: "running" }, parentKey: cur.key });
  // A sibling judged done is pre-checked for archive, never for delete.
  const done = sibling("a", { verdict: "done", reason: { code: "ai" } });
  const w = workspaceRow({ ws, sessionRows: [cur, sub, done], prOpen: null, sessions: seen(["cur", "a"]) });
  const picks = deleteDefaults([cur, sub, busySub, done, w]);
  assert.deepEqual([...picks], [
    [cur.key, true],
    [sub.key, false],
    [busySub.key, false],
    [done.key, false],
  ]);
  // A running this-session is not pre-selected either.
  const running = sessionRow({ agent: agent("cur", { status: "running" }), role: "current", block: { code: "running" } });
  assert.equal(deleteDefaults([running]).get(running.key), false);
  // Nobody read it (its verdict is off in the settings, or still coming): nothing says it is done.
  assert.equal(deleteDefaults([sessionRow({ agent: agent("cur"), role: "current", block: null })]).get(cur.key), false);
  assert.equal(deleteDefaults([sessionRow({ agent: agent("cur"), role: "current", block: null, reading: true })]).get(cur.key), false);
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
  assert.equal(workspaceStamp(null, null, seen(["b", "a"])), workspaceStamp(null, null, seen(["a", "b"])));
  assert.notEqual(workspaceStamp(null, null, seen(["a", "b"])), workspaceStamp(null, null, seen(["a", "b", "c"])));
  assert.notEqual(workspaceStamp(null, null, seen(["a"])), workspaceStamp(null, { number: 1 }, seen(["a"])));
  // A message to a session in it is a change; a background helper is not.
  assert.notEqual(workspaceStamp(null, null, seen(["a"])), workspaceStamp(null, null, [{ id: "a", lastUserMessageAt: "2026-12-22T09:00:00Z" }]));
  assert.equal(workspaceStamp(null, null, seen(["a"])), workspaceStamp(null, null, [...seen(["a"]), { id: "h", background: true, lastUserMessageAt: null }]));
});

test("a delete plan with a workspace step is refused, and so is a workspace archived beside sessions", () => {
  assert.throws(() => checkPlan("delete", [{ kind: "agent" }, { kind: "workspace" }]));
  // The workspace goes alone: Paseo archives its sessions with it.
  assert.throws(() => checkPlan("archive", [{ kind: "agent" }, { kind: "workspace" }]));
  assert.doesNotThrow(() => checkPlan("archive", [{ kind: "workspace" }]));
  assert.doesNotThrow(() => checkPlan("archive", [{ kind: "agent" }, { kind: "agent" }]));
});

test("a session the user unchecked keeps a late workspace default from checking it", () => {
  const cur = sessionRow({ agent: agent("cur"), role: "current", block: null });
  const sib = sibling("a", { verdict: "done", reason: { code: "ai" } });
  // The verdict came in after the user unchecked this session: the server now pre-checks the workspace.
  const w = workspaceRow({ ws, sessionRows: [cur, sib], prOpen: null, sessions: seen(["cur", "a"]) });
  assert.equal(w.checked, true);
  const checks = effectiveChecks([cur, sib, w], new Map([[cur.key, false]]));
  assert.deepEqual(checks.get(w.key), { checked: false, locked: null });
  assert.deepEqual(checks.get(cur.key), { checked: false, locked: null });
  // The user can still check the workspace on purpose, which checks and locks every session again.
  const onPurpose = effectiveChecks([cur, sib, w], new Map([[cur.key, false], [w.key, true]]));
  assert.deepEqual(onPurpose.get(cur.key), { checked: true, locked: "workspace" });
});

test("this session's work that ended since the scan is not a change; new work is", () => {
  // As the daemon counts: waitingOn is the background work and the agents it waits for together.
  const working = (work: number, agents = 0) => agentStamp(agent("cur", { backgroundWork: { count: work, runningCount: work }, waitingOn: work + agents }));
  assert.equal(stampMatches("current", working(0), working(1)), true);
  assert.equal(stampMatches("current", working(1), working(2, 1)), true);
  assert.equal(stampMatches("current", working(1), working(0)), false);
  assert.equal(stampMatches("current", working(0, 1), working(0)), false);
  assert.equal(stampMatches("sibling", working(0), working(1)), false);
  // Anything else that changed still counts.
  assert.equal(stampMatches("current", agentStamp(agent("cur", { status: "running" })), working(1)), false);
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
  assert.deepEqual(needsConfirm([waiting], false), { key: "archiveConfirmNotDone" });
  // Work going on right now is what the label names, whatever the list said when it was read.
  assert.deepEqual(needsConfirm([waiting], false, true), { key: "archiveConfirmWorking" });
  const running = sessionRow({ agent: agent("cur", { status: "running" }), role: "current", block: { code: "running" } });
  assert.deepEqual(needsConfirm([running], false), { key: "archiveConfirmWorking" });
  const done = sessionRow({ agent: agent("cur"), role: "current", block: null, cursor: "e:1", verdict: { verdict: "done", reason: { code: "ai" } } });
  assert.equal(needsConfirm([done], false), null);
});

test("this session not found done keeps the workspace unchecked", () => {
  const notDone = sessionRow({ agent: agent("cur"), role: "current", block: null, cursor: "e:1", verdict: { verdict: "unclear", reason: { code: "ai" } } });
  assert.equal(workspaceRow({ ws, sessionRows: [notDone], prOpen: null, sessions: seen(["cur"]) }).checked, false);
  const running = sessionRow({ agent: agent("cur", { status: "running" }), role: "current", block: { code: "running" } });
  assert.equal(workspaceRow({ ws, sessionRows: [running], prOpen: null, sessions: seen(["cur"]) }).checked, false);
  const done = sessionRow({ agent: agent("cur"), role: "current", block: null, cursor: "e:1", verdict: { verdict: "done", reason: { code: "ai" } } });
  assert.equal(workspaceRow({ ws, sessionRows: [done], prOpen: null, sessions: seen(["cur"]) }).checked, true);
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
    workspaceRow({ ws, sessionRows: [], prOpen: null, sessions: [] }),
  ];
  assert.deepEqual(keys(visibleRows(rows, ALL_SHOWN)), keys(rows));
  const noSubs = visibleRows(rows, { ...ALL_SHOWN, subagents: false, siblings: false });
  assert.deepEqual(keys(noSubs), ["agent:cur", "workspace:wks_1"]);
  // Archiving this session archives its subagents; archiving the workspace archives every session in it.
  assert.deepEqual(noSubs[0].effects, [{ code: "subagents_too", params: { count: 2, unfinished: 0 } }]);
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

const steps = (rows: readonly Row[], checks: ReturnType<typeof effectiveChecks>) => keys(rows.filter((r) => checks.get(r.key)?.checked && !checks.get(r.key)?.locked));

test("a session's subagents go with it: they are checked and locked while it is checked, and are not steps of their own", () => {
  const cur = sessionRow({ agent: agent("cur"), role: "current", block: null });
  const sub = sessionRow({ agent: agent("sub"), role: "subagent", block: null, parentKey: cur.key });
  const deep = sessionRow({ agent: agent("deep"), role: "subagent", block: null, parentKey: sub.key });
  const sib = sibling("a");
  const sibSub = sessionRow({ agent: agent("sibsub"), role: "subagent", block: null, parentKey: sib.key, ofSibling: true });
  const w = { ...workspaceRow({ ws, sessionRows: [], prOpen: null, sessions: [] }), checked: false };
  const rows = [cur, sub, deep, sib, sibSub, w];
  const checks = effectiveChecks(rows, new Map());
  assert.deepEqual(checks.get(sub.key), { checked: true, locked: "session" });
  assert.deepEqual(checks.get(deep.key), { checked: true, locked: "session" });
  assert.deepEqual(checks.get(sibSub.key), { checked: false, locked: null });
  assert.deepEqual(steps(rows, checks), [cur.key]);
  // Checking another session takes its subagent; unchecking this one frees its own.
  const other = effectiveChecks(rows, new Map([[cur.key, false], [sib.key, true]]));
  assert.deepEqual(other.get(sibSub.key), { checked: true, locked: "session" });
  assert.deepEqual(other.get(sub.key), { checked: true, locked: null });
  assert.deepEqual(steps(rows, other), [sub.key, sib.key]);
  // With the workspace checked it is the only step.
  assert.deepEqual(steps(rows, effectiveChecks(rows, new Map([[w.key, true]]))), [w.key]);
});

test("a running subagent, shown or hidden by the settings, makes archiving its session need a second press", () => {
  const cur = sessionRow({ agent: agent("cur"), role: "current", block: null });
  const busy = sessionRow({ agent: agent("sub", { status: "running" }), role: "subagent", block: { code: "running" }, parentKey: cur.key });
  const checks = effectiveChecks([cur, busy], new Map());
  assert.equal(needsConfirm([cur, busy].filter((r) => checks.get(r.key)?.checked), false)?.key, "archiveConfirm");
  const hidden = visibleRows([cur, busy], { ...ALL_SHOWN, subagents: false });
  assert.deepEqual(hidden[0].effects, [{ code: "subagents_too", params: { count: 1, unfinished: 1 } }]);
  assert.equal(needsConfirm(hidden, false)?.key, "archiveConfirm");
});

test("a session's subagent does not keep the workspace unchecked unless it is unfinished itself", () => {
  const sib = sibling("a", { verdict: "done", reason: { code: "ai" } });
  const sub = (block: SessionInput["block"]) => sessionRow({ agent: agent("s"), role: "subagent", block, parentKey: sib.key, ofSibling: true });
  assert.equal(workspaceRow({ ws, sessionRows: [sib, sub(null)], prOpen: null, sessions: [] }).checked, true);
  assert.equal(workspaceRow({ ws, sessionRows: [sib, sub({ code: "error" })], prOpen: null, sessions: [] }).checked, false);
});

test("sessions are listed with their subagents under them, and one open in a tab stays a choice of its own", () => {
  const a = (id: string, parent?: string, over: { background?: boolean; tab?: boolean } = {}) => ({
    id,
    background: over.background ?? false,
    labels: { ...(parent ? { "paseo.parent-agent-id": parent } : {}), ...(over.tab ? { "paseo.open-agent-tab.c1": "true" } : {}) } as Record<string, string>,
  });
  const placed = placeSessions([a("sib"), a("sibsub", "sib", { background: true }), a("cur"), a("sub", "cur"), a("deep", "sub"), a("tab", "cur", { tab: true }), a("helper", undefined, { background: true }), a("far", "elsewhere")], "cur");
  assert.deepEqual(
    placed.map((p) => [p.agent.id, p.role, p.parentKey ?? null, !!p.ofSibling]),
    [
      ["cur", "current", null, false],
      ["sub", "subagent", "agent:cur", false],
      ["deep", "subagent", "agent:sub", false],
      ["tab", "subagent", null, false],
      ["sib", "sibling", null, false],
      ["sibsub", "subagent", "agent:sib", true],
      ["far", "sibling", null, false],
    ],
  );
  // This session can be a subagent itself: archiving its parent takes it along.
  assert.equal(placeSessions([a("cur", "sib"), a("sib")], "cur")[0].parentKey, "agent:sib");
});

test("while this session is still being read, one press archives it", () => {
  const reading = sessionRow({ agent: agent("cur"), role: "current", block: null, cursor: "e:1", reading: true });
  assert.equal(needsConfirm([reading], false), null);
});

test("a session a sentence rule stopped shows that as its verdict, like the AI's", () => {
  const row = sessionRow({ agent: agent("a"), role: "sibling", block: { code: "waiting_user" }, cursor: "e:1", quote: "Which one?" });
  assert.deepEqual([row.state, row.checked, row.verdict, row.reason], ["ready", false, "waiting_user", undefined]);
  assert.equal(workspaceRow({ ws, sessionRows: [row], prOpen: null, sessions: [] }).reason?.code, "busy_sessions");
  const cur = sessionRow({ agent: agent("cur"), role: "current", block: { code: "deferred" }, cursor: "e:1" });
  assert.equal(cur.checked, true);
  assert.notEqual(needsConfirm([cur], false), null);
});

test("a workspace with more sessions than were listed is never pre-checked, and a full list still fits the contract", () => {
  const rows = Array.from({ length: 201 }, (_, i) => sibling(`${i}`, { verdict: "done", reason: { code: "ai" } }));
  const sessions = rows.map((r) => ({ id: `11111111-1111-4111-8111-${r.id.padStart(12, "0")}`, lastUserMessageAt: "2026-12-20T03:00:00.000Z" }));
  assert.equal(workspaceRow({ ws, sessionRows: rows, prOpen: null, sessions }).checked, true);
  const w = workspaceRow({ ws, sessionRows: rows, prOpen: null, sessions, truncated: true });
  assert.deepEqual([w.checked, w.reason], [false, { code: "too_many_sessions" }]);
  assert.doesNotThrow(() => scanSubscription.event.parse({ type: "list", rows: [...rows, w], canDelete: true }));
  const all = rows.map((r) => ({ key: r.key, kind: r.kind, id: r.id, role: r.role, stamp: r.stamp }));
  assert.doesNotThrow(() => runRpc.input.parse({ action: "archive", agentId: "11111111-1111-4111-8111-111111111111", workspaceId: "wks_1", steps: all }));
});

test("a verdict that arrives between two presses keeps the confirm only when the run stays the same", () => {
  const reading = sessionRow({ agent: agent("cur"), role: "current", block: null, cursor: "e:1", reading: true });
  const notDone = sessionRow({ agent: agent("cur"), role: "current", block: null, cursor: "e:1", verdict: { verdict: "waiting_user", reason: { code: "ai" } } });
  const w = workspaceRow({ ws, sessionRows: [reading], prOpen: null, sessions: seen(["cur"]) });
  const wsPicked = new Map([[w.key, true]]);
  // The user checked the workspace: it takes the session along whatever the verdict says.
  assert.equal(sameRun([reading, w], [notDone, w], wsPicked), true);
  // This session alone: the verdict now asks for a second press that was not asked for before.
  assert.equal(sameRun([reading, w], [notDone, w], new Map()), false);
  // A sibling found done is checked by it: the run grows.
  const sib = sessionRow({ agent: agent("a"), role: "sibling", block: null, cursor: "e:1", reading: true });
  const sibDone = sibling("a", { verdict: "done", reason: { code: "ai" } });
  assert.equal(sameRun([notDone, sib], [notDone, sibDone], new Map()), false);
});
