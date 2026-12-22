// Where the paseo CLI may live and the exact argv for a delete. Pure: no node:* imports (the client
// bundle pulls shared/), so the server passes in the platform, env and home folder.
import { AGENT_ID, PROJECT_ID } from "./ids.ts";

export interface CliPlace {
  platform: string;
  env: Readonly<Record<string, string | undefined>>;
  homedir: string;
}

const MAC_APP = "/Applications/Paseo.app/Contents/Resources/bin/paseo";

/**
 * Paths to try, in order: each absolute PATH directory, then ~/.local/bin, then (macOS) the app's
 * own copy. Relative PATH entries are skipped, so a `paseo` in some working folder never runs.
 */
export function cliCandidates({ platform, env, homedir }: CliPlace): string[] {
  const win = platform === "win32";
  const sep = win ? "\\" : "/";
  const names = win ? ["paseo.cmd", "paseo.exe"] : ["paseo"];
  const absolute = (dir: string) => (win ? /^[a-zA-Z]:[\\/]|^\\\\/.test(dir) : dir.startsWith("/"));
  const dirs = (env.PATH ?? env.Path ?? "").split(win ? ";" : ":").filter((d) => d && absolute(d));
  const out = dirs.flatMap((d) => names.map((n) => `${d.replace(/[\\/]+$/, "")}${sep}${n}`));
  if (homedir) out.push(`${homedir}/.local/bin/paseo`);
  if (platform === "darwin") out.push(MAC_APP);
  return [...new Set(out)];
}

/**
 * argv for deleting one session or one project. Only full ids; never `--all`, `--cwd` or `--force`.
 * `--home` follows PASEO_HOME so the CLI talks to the same daemon as this plugin.
 */
export function deleteArgs(step: { kind: string; id: string }, env: Readonly<Record<string, string | undefined>>): string[] {
  let args: string[];
  if (step.kind === "agent" && AGENT_ID.test(step.id)) args = ["delete", step.id, "--json"];
  else if (step.kind === "project" && PROJECT_ID.test(step.id)) args = ["project", "delete", step.id, "--json"];
  else throw new Error("Only a full session or project id can be deleted.");
  const home = env.PASEO_HOME;
  if (home) {
    if (home.startsWith("-") || /[\r\n]/.test(home)) throw new Error("PASEO_HOME is not a usable path.");
    args.push("--home", home);
  }
  return args;
}

/** The first line of what the CLI said went wrong: the JSON error message when there is one. */
export function cliError(stdout: string, stderr: string): string {
  for (const text of [stderr, stdout]) {
    const start = text.indexOf("{");
    if (start < 0) continue;
    try {
      const message = (JSON.parse(text.slice(start)) as { error?: { message?: unknown } }).error?.message;
      if (typeof message === "string" && message.trim()) return firstLine(message);
    } catch {
      // not JSON: fall through to the plain text
    }
  }
  return firstLine(stderr.trim() || stdout.trim() || "The paseo command failed.");
}

const firstLine = (s: string) => (s.split("\n")[0] ?? "").slice(0, 500);
