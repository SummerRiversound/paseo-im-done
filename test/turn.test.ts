import assert from "node:assert/strict";
import { test } from "node:test";
import { cursorStamp, lastSentence, readLastTurn, type TimelineEntry } from "../shared/turn.ts";

const user = (text: string): TimelineEntry => ({ item: { type: "user_message", text } });
const said = (text: string): TimelineEntry => ({ item: { type: "assistant_message", text } });
const other = (type: string, text?: string): TimelineEntry => ({ item: { type, ...(text ? { text } : {}) } });

test("several assistant messages after the last user message are joined", () => {
  const t = readLastTurn([user("old ask"), said("old answer"), user("fix the login bug"), said("Looking at it."), said("Fixed and tested.")]);
  assert.equal(t.user, "fix the login bug");
  assert.equal(t.assistant, "Looking at it.\nFixed and tested.");
  assert.equal(t.lastType, "assistant_message");
});

test("tool calls, reasoning and todos are left out", () => {
  const t = readLastTurn([user("go"), other("reasoning", "thinking hard"), other("tool_call"), said("Done."), other("todo"), other("notification")]);
  assert.equal(t.assistant, "Done.");
  assert.equal(t.lastType, "notification");
});

test("an empty assistant part or an error as the last item marks the turn unfinished", () => {
  assert.equal(readLastTurn([user("go"), other("tool_call")]).assistant, "");
  assert.equal(readLastTurn([user("go"), said("Working."), other("error")]).lastType, "error");
  assert.equal(readLastTurn([]).lastType, null);
});

test("long user and assistant parts keep their ends", () => {
  const t = readLastTurn([user(`${"x".repeat(500)}END`), said(`${"y".repeat(2000)}LAST`)]);
  assert.equal(t.user.length, 400);
  assert.ok(t.user.endsWith("END"));
  assert.equal(t.assistant.length, 1500);
  assert.ok(t.assistant.endsWith("LAST"));
});

test("the quote is the last sentence without Markdown marks, at most 60 characters", () => {
  assert.equal(readLastTurn([user("go"), said("I changed two files. **All tests pass.**")]).quote, "All tests pass.");
  assert.equal(readLastTurn([user("go"), said("Summary:\n- fixed `login`\n- added tests")]).quote, "added tests");
  const long = readLastTurn([user("go"), said(`Ok. ${"word ".repeat(30)}`)]).quote;
  assert.equal(long.length, 60);
  assert.ok(long.endsWith("…"));
});

test('the end cursor becomes "epoch:seq"', () => {
  assert.equal(cursorStamp({ epoch: "e1", seq: 42 }), "e1:42");
  assert.equal(cursorStamp(null), "");
});

test("the quote skips a closing note in parentheses, such as one a stop hook makes the agent add", () => {
  assert.equal(lastSentence("Fixed the redirect and all 12 tests pass.\n(한국어 답변이 맞아 다시 쓰지 않습니다.)"), "Fixed the redirect and all 12 tests pass.");
  // A reply that is nothing but a parenthesis still quotes it.
  assert.equal(lastSentence("(No changes needed.)"), "(No changes needed.)");
});

test("the quote finds the last sentence in Chinese and Japanese, which put no space after a full stop", () => {
  assert.equal(lastSentence("已修复。新增了 2 个测试。48 个测试全部通过。"), "48 个测试全部通过。");
  assert.equal(lastSentence("修正しました。どちらで進めますか？"), "どちらで進めますか？");
  assert.equal(lastSentence("Kept v1.2 as is. All 3.5k tests pass."), "All 3.5k tests pass.");
});
