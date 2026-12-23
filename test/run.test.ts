import assert from "node:assert/strict";
import { test } from "node:test";
import type { PluginHandlerContext } from "@getpaseo/plugin/server";
import type { RpcInput } from "@getpaseo/plugin";
import { agentStamp, workspaceStamp } from "../shared/plan.ts";
import type { runRpc } from "../shared/rpc.ts";
import { serveRun } from "../server/run.ts";

const WS = "wks_1";
const CUR = "11111111-1111-4111-8111-111111111111";
const SUB = "22222222-2222-4222-8222-222222222222";
const agent = (id: string) => ({ id, workspaceId: WS, title: id, status: "idle", pendingPermissions: [], lastUserMessageAt: "2026-12-20T03:00:00Z", archivedAt: null as string | null });

/** The daemon as a run sees it; `requests` records every archive it was asked for. */
function fake(archive: () => Promise<unknown> = async () => ({ archivedAt: "now", error: null })) {
  const requests: string[] = [];
  const agents = new Map([CUR, SUB].map((id) => [id, agent(id)]));
  const paseo = {
    agents: {
      list: async () => ({ entries: [...agents.values()].map((a) => ({ agent: a })), pageInfo: { hasMore: false } }),
      ref: (id: string) => ({
        refresh: async () => (agents.has(id) ? { agent: agents.get(id) } : null),
        archive: async () => {
          requests.push(id);
          agents.get(id)!.archivedAt = "now";
        },
      }),
    },
    workspaces: { ref: (id: string) => ({ refresh: async () => ({ id, pinnedAt: null }), archive: () => (requests.push(id), archive()) }) },
  };
  return { ctx: { paseo } as unknown as PluginHandlerContext, requests, agents };
}
const wsStep = { key: `workspace:${WS}`, kind: "workspace" as const, id: WS, role: "workspace" as const, stamp: workspaceStamp(null, null, [agent(CUR), agent(SUB)]) };
const step = (id: string, role: "current" | "subagent") => ({ key: `agent:${id}`, kind: "agent" as const, id, role, stamp: agentStamp(agent(id)) });
const input = (steps: RpcInput<typeof runRpc>["steps"]): RpcInput<typeof runRpc> => ({ action: "archive", agentId: CUR, workspaceId: WS, steps });

test("archiving the workspace is one request: nothing is sent to its sessions after it", async () => {
  const f = fake();
  const out = await serveRun(input([wsStep]), f.ctx);
  assert.equal(out.outcome, "done");
  assert.deepEqual(f.requests, [WS]);
  await assert.rejects(serveRun(input([wsStep, step(CUR, "current")]), f.ctx));
  assert.deepEqual(f.requests, [WS]);
});

test("a workspace that was warned about or failed stops the run and leaves its sessions alone", async () => {
  const warned = fake(async () => ({ archivedAt: null, error: "blocked", warnings: [{ message: "1 file has uncommitted changes" }] }));
  const blocked = await serveRun(input([wsStep]), warned.ctx);
  assert.deepEqual([blocked.outcome, blocked.results[0].status], ["blocked", "blocked"]);
  assert.deepEqual(warned.requests, [WS]);
  for (const archive of [async () => ({ archivedAt: null, error: "disk full" }), async () => Promise.reject(new Error("disk full"))]) {
    const f = fake(archive);
    const failed = await serveRun(input([wsStep]), f.ctx);
    assert.deepEqual([failed.outcome, failed.results[0].status, failed.results[0].error], ["partial", "failed", "disk full"]);
    assert.deepEqual(f.requests, [WS]);
  }
});

test("a message to a session since the scan archives nothing, with the workspace or on its own", async () => {
  for (const steps of [[wsStep], [step(SUB, "subagent"), step(CUR, "current")]]) {
    const f = fake();
    f.agents.get(SUB)!.lastUserMessageAt = "2026-12-22T09:00:00Z";
    assert.deepEqual(await serveRun(input(steps), f.ctx), { outcome: "changed", results: [] });
    assert.deepEqual(f.requests, []);
  }
});

test("sessions are archived one by one, this session last", async () => {
  const f = fake();
  const out = await serveRun(input([step(CUR, "current"), step(SUB, "subagent")]), f.ctx);
  assert.equal(out.outcome, "done");
  assert.deepEqual(f.requests, [SUB, CUR]);
});
