import { existsSync } from "node:fs";
import { homedir } from "node:os";
import { execCommand } from "@getpaseo/plugin/server";
import { cliCandidates, cliError, deleteArgs } from "../shared/cli-args.ts";
import type { Step, StepResult } from "../shared/rpc";

const MISS_MS = 60_000;

// The CLI found once is kept for the process; a miss is tried again after a minute.
let found: string | null = null;
let missedAt = 0;

/** The first `paseo` that exists and answers `--version`, or null. Delete is offered only with one. */
export async function findPaseo(): Promise<string | null> {
  if (found) return found;
  if (missedAt && Date.now() - missedAt < MISS_MS) return null;
  for (const path of cliCandidates({ platform: process.platform, env: process.env, homedir: homedir() })) {
    if (!existsSync(path)) continue;
    try {
      await execCommand(path, ["--version"], { timeout: 5_000 });
      found = path;
      return path;
    } catch {
      // not a working CLI: try the next one
    }
  }
  missedAt = Date.now();
  console.log("[im-done] paseo CLI not found; delete is off");
  return null;
}

/** Deletes one session (or project) with the CLI. Any failure, "not found" included, is `failed`. */
export async function runDelete(cli: string, step: Step): Promise<StepResult> {
  try {
    // A failed delete can still exit 0: the reason is then a warning on stderr.
    const { stdout, stderr } = await execCommand(cli, deleteArgs(step, process.env), { timeout: 30_000 });
    if (step.kind === "agent" && !deletedOne(stdout)) return { key: step.key, status: "failed", error: cliError(stdout, stderr) };
    return { key: step.key, status: "deleted" };
  } catch (e) {
    const out = e as { stdout?: unknown; stderr?: unknown; message?: unknown };
    const text = (v: unknown) => (typeof v === "string" ? v : "");
    return { key: step.key, status: "failed", error: cliError(text(out.stdout), text(out.stderr) || text(out.message)) };
  }
}

/** `paseo delete --json` answers `{ deletedCount, agentIds }`. */
function deletedOne(stdout: string): boolean {
  try {
    return ((JSON.parse(stdout) as { deletedCount?: unknown }).deletedCount as number) >= 1;
  } catch {
    return false;
  }
}
