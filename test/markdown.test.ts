import assert from "node:assert/strict";
import { test } from "node:test";
import { stripMarks } from "../shared/markdown.ts";

test("emphasis, code, heading, quote and list marks are removed; link text is kept without the URL", () => {
  assert.equal(stripMarks("**Done**: fixed `login` in _two_ places"), "Done: fixed login in two places");
  assert.equal(stripMarks("## Summary\n> quoted line\n- first\n* second\n1. third"), "Summary quoted line first second third");
  assert.equal(stripMarks("See [the PR](https://example.com/pr/1) for *details*."), "See the PR for details.");
  assert.equal(stripMarks("```ts\nconst a = 1;\n```"), "const a = 1;");
  assert.equal(stripMarks("snake_case_name stays"), "snake_case_name stays");
  assert.equal(stripMarks("- [x] tests pass"), "tests pass");
});
