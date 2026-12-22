import assert from "node:assert/strict";
import { test } from "node:test";
import { cliCandidates, cliError, deleteArgs } from "../shared/cli-args.ts";

const AGENT = "1fb285c1-b780-4df9-bf35-7c619a5897a3";
const PROJECT = "prj_09bb08723f9fe2ee";
const noHome = {};

test("session delete is `delete <full uuid> --json`", () => {
  assert.deepEqual(deleteArgs({ kind: "agent", id: AGENT }, noHome), ["delete", AGENT, "--json"]);
});

test("project delete is `project delete <prj id> --json`", () => {
  assert.deepEqual(deleteArgs({ kind: "project", id: PROJECT }, noHome), ["project", "delete", PROJECT, "--json"]);
});

test("short ids, prefixes, values starting with '-' and spaces are refused", () => {
  for (const id of ["1fb285c1", AGENT.slice(0, 20), `-${AGENT.slice(1)}`, "--all", `${AGENT} --all`, ` ${AGENT}`, AGENT.toUpperCase(), "", "prj_", `${PROJECT} x`]) {
    assert.throws(() => deleteArgs({ kind: "agent", id }, noHome), id);
    assert.throws(() => deleteArgs({ kind: "project", id }, noHome), id);
  }
  // An id of the other kind, or a workspace, is refused too.
  assert.throws(() => deleteArgs({ kind: "agent", id: PROJECT }, noHome));
  assert.throws(() => deleteArgs({ kind: "project", id: AGENT }, noHome));
  assert.throws(() => deleteArgs({ kind: "workspace", id: "wks_03c3b54fbec50fad" }, noHome));
  assert.throws(() => deleteArgs({ kind: "agent", id: AGENT }, { PASEO_HOME: "--force" }));
});

test("--all, --cwd and --force never come out for any input", () => {
  const inputs = [
    { kind: "agent", id: AGENT },
    { kind: "project", id: PROJECT },
  ];
  for (const step of inputs) {
    for (const env of [noHome, { PASEO_HOME: "/Users/me/.paseo" }]) {
      const args = deleteArgs(step, env);
      for (const flag of ["--all", "--cwd", "--force"]) assert.ok(!args.includes(flag), `${flag} in ${args.join(" ")}`);
    }
  }
});

test("candidate order is PATH, then ~/.local/bin, then the macOS app path", () => {
  const got = cliCandidates({ platform: "darwin", env: { PATH: "/opt/homebrew/bin:.:relative/bin:/usr/bin/" }, homedir: "/Users/me" });
  assert.deepEqual(got, [
    "/opt/homebrew/bin/paseo",
    "/usr/bin/paseo",
    "/Users/me/.local/bin/paseo",
    "/Applications/Paseo.app/Contents/Resources/bin/paseo",
  ]);
  // The same path twice is tried once, and Linux has no app path.
  assert.deepEqual(cliCandidates({ platform: "linux", env: { PATH: "/home/me/.local/bin" }, homedir: "/home/me" }), ["/home/me/.local/bin/paseo"]);
  assert.deepEqual(cliCandidates({ platform: "win32", env: { Path: "C:\\bin;.\\tools" }, homedir: "" }), ["C:\\bin\\paseo.cmd", "C:\\bin\\paseo.exe"]);
});

test("--home is added only when PASEO_HOME is set", () => {
  assert.deepEqual(deleteArgs({ kind: "agent", id: AGENT }, { PASEO_HOME: "/Users/me/.paseo" }), ["delete", AGENT, "--json", "--home", "/Users/me/.paseo"]);
  assert.deepEqual(deleteArgs({ kind: "agent", id: AGENT }, { PASEO_HOME: "" }), ["delete", AGENT, "--json"]);
});

test("a CLI failure shows the JSON error message, from stdout or stderr", () => {
  // Shapes measured with paseo 0.22.3: a missing session answers on stdout, a refused project on stderr.
  const notFound = JSON.stringify({ error: { code: "AGENT_NOT_FOUND", message: `No agent found matching: ${AGENT}`, details: "Use `paseo ls`" } }, null, 2);
  assert.equal(cliError(notFound, ""), `No agent found matching: ${AGENT}`);
  const blocked = JSON.stringify({ error: { code: "PROJECT_REMOVE_BLOCKED", message: "Project removal blocked:\n  - wks_1: 1 file has uncommitted changes" } });
  assert.equal(cliError("", blocked), "Project removal blocked:");
  assert.equal(cliError("", "spawn EACCES\nmore"), "spawn EACCES");
  assert.equal(cliError("", ""), "The paseo command failed.");
  // A delete that failed but exited 0: the count on stdout, the reason as a warning on stderr.
  assert.equal(cliError(`{\n  "deletedCount": 0,\n  "agentIds": []\n}`, "Warning: Failed to delete agent x: gone\n"), "Warning: Failed to delete agent x: gone");
});
