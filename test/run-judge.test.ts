import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import type { JudgeItem } from "../shared/judge.ts";
import { recallVerdict, rememberVerdict, runJudge, sweepJudges } from "../server/judge.ts";

process.env.PASEO_HOME = mkdtempSync(join(tmpdir(), "im-done-test-"));

const A = "11111111-1111-4111-8111-111111111111";
const items: JudgeItem[] = [{ id: A, title: "Fix login", user: "fix it", assistant: "Fixed.", lastUserMessageAt: null }];
const answer = JSON.stringify({ items: [{ id: A, verdict: "done", reason: "Reported the fix." }] });
const never = new Promise<never>(() => {});

/** The daemon as the judge sees it: records what it was asked, in order. */
function fake(over: { create?: () => Promise<void>; finish?: () => Promise<{ status: string; lastMessage?: string }> } = {}) {
  const calls: string[] = [];
  let workspace: Record<string, unknown> = {};
  let agent: { config?: Record<string, unknown> } = {};
  const paseo = {
    providers: { snapshot: async () => ({ entries: [{ provider: "claude", status: "ready", models: [{ id: "haiku" }], modes: [{ id: "default", colorTier: "safe" }] }] }) },
    workspaces: {
      create: async (options: Record<string, unknown>) => {
        calls.push("workspace.create");
        workspace = options;
        return {
          agents: {
            create: async (o: typeof agent) => {
              calls.push("agent.create");
              agent = o;
              await over.create?.();
              calls.push("agent.created");
              return {
                waitForFinish: () => (over.finish ? over.finish() : Promise.resolve({ status: "idle", lastMessage: answer })),
                timeline: { refetch: async () => ({ entries: [] }) },
              };
            },
          },
          archive: async (o: { force?: boolean }) => {
            calls.push(`workspace.archive force=${o?.force}`);
            return { archivedAt: "now", error: null };
          },
        };
      },
    },
  };
  return { paseo: paseo as unknown as Parameters<typeof runJudge>[0], calls, workspace: () => workspace, agent: () => agent };
}
const ARCHIVED = "workspace.archive force=true";
const ran = ["workspace.create", "agent.create", "agent.created", ARCHIVED];

test("workspaces left by a stopped plugin are archived once, before the first judge; others are not looked at", async () => {
  const archived: string[] = [];
  let filter: unknown;
  await sweepJudges({
    workspaces: {
      list: async (o: { filter: unknown }) => ((filter = o.filter), { entries: [{ id: "wks_1" }, { id: "wks_2" }] }),
      ref: (id: string) => ({ archive: async () => void archived.push(id) }),
    },
  } as unknown as Parameters<typeof sweepJudges>[0]);
  assert.deepEqual(archived, ["wks_1", "wks_2"]);
  assert.deepEqual(filter, { cwd: join(process.env.PASEO_HOME!, "plugin-data", "paseo-im-done", "judge"), includeBackground: true });
});

test("the judge runs in its own background workspace, not the user's, and that workspace is archived", async () => {
  const f = fake();
  const v = await runJudge(f.paseo, "prj_1", items, "en", new AbortController().signal);
  assert.equal(v !== "ai_failed" && v.get(A)?.verdict, "done");
  assert.deepEqual(f.calls, ran);
  assert.equal(f.workspace().background, true);
  assert.deepEqual(f.workspace().source, { kind: "directory", path: join(process.env.PASEO_HOME!, "plugin-data", "paseo-im-done", "judge"), projectId: "prj_1" });
});

test("a Claude judge starts without the user's settings, MCP servers or any tool", async () => {
  const f = fake();
  await runJudge(f.paseo, "prj_1", items, "en", new AbortController().signal);
  const options = f.agent().config?.options as { extraArgs: Record<string, unknown> };
  assert.equal(options.extraArgs["setting-sources"], "");
  assert.equal(options.extraArgs["strict-mcp-config"], null);
  assert.equal(options.extraArgs.tools, "");
});

test("a judge that fails, times out or throws still leaves no workspace behind", async () => {
  for (const finish of [async () => ({ status: "timeout" }), async () => ({ status: "idle", lastMessage: "Looks done." }), async () => Promise.reject(new Error("gone"))]) {
    const f = fake({ finish });
    assert.equal(await runJudge(f.paseo, "prj_1", items, "en", new AbortController().signal), "ai_failed");
    assert.deepEqual(f.calls, ran);
  }
  const refused = fake({ create: () => Promise.reject(new Error("tool_policy_unsupported")) });
  assert.equal(await runJudge(refused.paseo, "prj_1", items, "en", new AbortController().signal), "ai_failed");
  assert.deepEqual(refused.calls, ["workspace.create", "agent.create", ARCHIVED]);
});

test("folding the card while the judge is still being created archives its workspace once it exists", async () => {
  let created = () => {};
  const f = fake({ create: () => new Promise((r) => (created = r)), finish: () => never });
  const ac = new AbortController();
  const run = runJudge(f.paseo, "prj_1", items, "en", ac.signal);
  while (!f.calls.includes("agent.create")) await new Promise((r) => setTimeout(r, 1));
  ac.abort();
  created();
  assert.equal(await run, "ai_failed");
  assert.deepEqual(f.calls, ran);
});

test("folding the card while the judge reads archives its workspace without waiting for the answer", async () => {
  const f = fake({ finish: () => never });
  const ac = new AbortController();
  const run = runJudge(f.paseo, "prj_1", items, "en", ac.signal);
  while (!f.calls.includes("agent.created")) await new Promise((r) => setTimeout(r, 1));
  ac.abort();
  assert.equal(await run, "ai_failed");
  assert.deepEqual(f.calls, ran);
});

test("a verdict is remembered per session, timeline position and language; the oldest is dropped", () => {
  const done = { verdict: "done" as const, reason: "Reported." };
  rememberVerdict(A, "e:1", "ko", done);
  assert.deepEqual(recallVerdict(A, "e:1", "ko"), done);
  assert.equal(recallVerdict(A, "e:2", "ko"), undefined);
  assert.equal(recallVerdict(A, "e:1", "en"), undefined);
  // An answer that left the session out is a failure, not a verdict.
  rememberVerdict(A, "e:3", "ko", { verdict: "unclear", reason: "" });
  assert.equal(recallVerdict(A, "e:3", "ko"), undefined);
  for (let i = 0; i < 500; i++) rememberVerdict(`s${i}`, "e:1", "ko", done);
  assert.equal(recallVerdict(A, "e:1", "ko"), undefined);
  assert.deepEqual(recallVerdict("s499", "e:1", "ko"), done);
});
