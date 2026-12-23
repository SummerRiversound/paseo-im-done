import assert from "node:assert/strict";
import { test } from "node:test";
import { prefSettings } from "../shared/settings.ts";

test("settings saved before rows could be hidden load with every row shown", () => {
  const v = prefSettings.schema.parse({ judgeThisSession: false });
  assert.equal(v.judgeThisSession, false);
  assert.deepEqual(v.show, { thisSession: true, subagents: true, siblings: true, workspace: true });
  // A half-written show object keeps the rest on.
  assert.deepEqual(prefSettings.schema.parse({ show: { siblings: false } }).show, { thisSession: true, subagents: true, siblings: false, workspace: true });
});
