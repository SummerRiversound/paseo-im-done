import type { RpcInput, RpcOutput } from "@getpaseo/plugin";
import type { PluginHandlerContext } from "@getpaseo/plugin/server";
import { AGENT_ID } from "../shared/ids";
import { agentStamp, checkPlan, orderSteps, stampBase, stampHasCursor, stampMatches } from "../shared/plan";
import type { runRpc, Step, StepResult } from "../shared/rpc";
import { findPaseo, runDelete } from "./cli";
import { sweepJudges } from "./judge";
import { type Agent, currentAgentStamp, currentWorkspaceStamp, type Paseo, queueLength } from "./read";

type Input = RpcInput<typeof runRpc>;
type Output = RpcOutput<typeof runRpc>;

const firstLine = (e: unknown) => ((e instanceof Error ? e.message : String(e)).split("\n")[0] ?? "").slice(0, 500);

/** Refuses steps the client could not have been offered: other workspaces, projects, bad ids. */
function validate(input: Input) {
  checkPlan(input.action, input.steps);
  // Project delete removes worktree folders on disk; it is not offered.
  if (input.steps.some((s) => s.kind === "project")) throw new Error("Project delete is not available.");
  for (const s of input.steps) {
    if (s.kind === "agent" && !AGENT_ID.test(s.id)) throw new Error("A session id is malformed.");
    if (s.kind === "workspace" && s.id !== input.workspaceId) throw new Error("A workspace step names another workspace.");
  }
}

/**
 * Archives (or deletes) the checked sessions and workspace, after checking that nothing a decision
 * used has changed since the scan. Archive order: workspace, subagents, siblings, this session.
 * Delete: the same without the workspace, through the paseo CLI, and never a running session.
 */
export async function serveRun(input: Input, { paseo }: PluginHandlerContext): Promise<Output> {
  validate(input);
  const cli = input.action === "delete" ? await findPaseo() : null;
  if (input.action === "delete" && !cli) throw new Error("The paseo command was not found.");
  // A judge still reading is a running agent in the workspace: Paseo would warn on the workspace
  // archive, and its verdicts would come too late anyway.
  await sweepJudges(paseo, input.workspaceId);

  // Re-read every subject and compare stamps; any change means the user confirmed a stale list.
  let changed = false;
  for (const s of input.steps) {
    if (s.kind === "workspace") {
      const ws = await paseo.workspaces.ref(s.id).refresh();
      if (!ws || ws.archivingAt || (await currentWorkspaceStamp(paseo, ws)) !== s.stamp) changed = true;
      continue;
    }
    const found = await paseo.agents.ref(s.id).refresh();
    if (!found) {
      changed = true;
      continue;
    }
    if (found.agent.workspaceId !== input.workspaceId) throw new Error("A session step names a session of another workspace.");
    // `paseo delete` interrupts a running turn first and drops queued prompts and background work:
    // a session with work in flight is never deleted from here.
    if (input.action === "delete" && (await inFlight(paseo, found.agent))) changed = true;
    if (!stampMatches(s.role, await currentAgentStamp(paseo, found.agent, stampHasCursor(s.stamp)), s.stamp)) changed = true;
  }
  if (changed) {
    console.log(`[im-done] run ${input.workspaceId}: changed since the scan`);
    return { outcome: "changed", results: [] };
  }

  const results: StepResult[] = [];
  if (cli) {
    for (const s of orderSteps("delete", input.steps)) results.push(await deleteAgent(paseo, cli, s));
    return log(input, { outcome: results.some((r) => r.status === "failed" || r.status === "changed") ? "partial" : "done", results });
  }
  for (const s of orderSteps("archive", input.steps)) {
    if (s.kind === "workspace") {
      const r = await archiveWorkspace(paseo, s);
      results.push(r);
      if (r.status === "blocked") return log(input, { outcome: "blocked", results });
      continue;
    }
    results.push(await archiveAgent(paseo, s));
  }
  return log(input, { outcome: results.some((r) => r.status === "failed" || r.status === "changed") ? "partial" : "done", results });
}

async function archiveWorkspace(paseo: PluginHandlerContext["paseo"], s: Step): Promise<StepResult> {
  try {
    // No force: Paseo's and other plugins' checks keep their say (uncommitted work, running agents).
    const r = await paseo.workspaces.ref(s.id).archive();
    if (r.archivedAt) return { key: s.key, status: "archived" };
    if (r.warnings?.length) {
      return {
        key: s.key,
        status: "blocked",
        warnings: r.warnings.slice(0, 20).map((w) => ({
          message: w.message.slice(0, 1000),
          ...(w.code ? { code: w.code } : {}),
          ...(w.plugin ? { plugin: { id: w.plugin.id, name: w.plugin.name } } : {}),
        })),
      };
    }
    return { key: s.key, status: "failed", error: (r.error ?? "Not archived.").slice(0, 500) };
  } catch (e) {
    return { key: s.key, status: "failed", error: firstLine(e) };
  }
}

async function archiveAgent(paseo: PluginHandlerContext["paseo"], s: Step): Promise<StepResult> {
  try {
    const ref = paseo.agents.ref(s.id);
    const found = await ref.refresh();
    // Archiving the workspace or the parent may already have taken it.
    if (!found || found.agent.archivedAt) return { key: s.key, status: "already" };
    // Earlier steps take time: a session messaged since the stamp check is left running.
    if (!stampMatches(s.role, agentStamp(found.agent), stampBase(s.stamp))) return { key: s.key, status: "changed" };
    await ref.archive();
    return { key: s.key, status: "archived" };
  } catch (e) {
    return { key: s.key, status: "failed", error: firstLine(e) };
  }
}

async function deleteAgent(paseo: PluginHandlerContext["paseo"], cli: string, s: Step): Promise<StepResult> {
  try {
    const found = await paseo.agents.ref(s.id).refresh();
    if (!found) return { key: s.key, status: "already" };
    // Earlier steps take time: a session messaged or started since the check is left alone.
    if ((await inFlight(paseo, found.agent)) || !stampMatches(s.role, agentStamp(found.agent), stampBase(s.stamp))) return { key: s.key, status: "changed" };
  } catch (e) {
    return { key: s.key, status: "failed", error: firstLine(e) };
  }
  // Known gap: the CLI itself cancels a running turn before it deletes. A turn started in the moment
  // between the check above and the CLI connecting (a few hundred ms) is interrupted and deleted.
  // Closing it needs a delete in the plugin SDK, where the check and the delete happen together.
  return runDelete(cli, s);
}

/**
 * Work that a delete would destroy: a turn, a pending permission, queued messages (or a queue that
 * cannot be read), background work still running, or agents it waits on.
 */
async function inFlight(paseo: Paseo, a: Agent): Promise<boolean> {
  if (a.status === "running" || a.status === "initializing" || a.activeTurn) return true;
  if (a.pendingPermissions.length > 0 || a.attentionReason === "permission") return true;
  const bg = a.backgroundWork;
  if ((bg?.runningCount ?? bg?.count ?? 0) > 0 || (a.waitingOn ?? 0) > 0) return true;
  const queue = await queueLength(paseo, a.id);
  return queue === "failed" || queue > 0;
}

function log(input: Input, out: Output): Output {
  const count = (kind: string) => input.steps.filter((s) => s.kind === kind).length;
  console.log(`[im-done] run ${input.workspaceId}: ${input.action} ${count("agent")} sessions, ${count("workspace")} workspace -> ${out.outcome}`);
  return out;
}
