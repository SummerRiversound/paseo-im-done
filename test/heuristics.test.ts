import assert from "node:assert/strict";
import { test } from "node:test";
import { sentenceBlock } from "../shared/heuristics.ts";

const turn = (assistant: string, user = "fix it") => ({ user, assistant, lastType: "assistant_message" });
const code = (assistant: string, user?: string) => sentenceBlock(turn(assistant, user))?.code ?? null;

test("a reply ending in a question is waiting for the user", () => {
  assert.equal(code("I found two ways. Shall I go with A or B?"), "waiting_user");
  assert.equal(code("수정 끝났습니다. 바로 머지할까요？"), "waiting_user");
  assert.equal(code("Two options are ready. **Which one do you prefer?**"), "waiting_user");
  // A question mark inside a URL is no question.
  assert.equal(code("Fixed. Docs at https://example.com/a?b=1 are updated."), null);
});

test('"A안과 B안 중 골라 주세요" is waiting for the user', () => {
  assert.equal(code("두 가지를 정리했어요. A안과 B안 중 골라 주세요."), "waiting_user");
});

test('"기다리자" from the user is deferred', () => {
  assert.equal(code("알겠습니다. 멈춰 둘게요.", "이건 내일 결과 보고 기다리자"), "deferred");
  assert.equal(code("Okay, parked.", "let's do this later"), "deferred");
});

test('"PR을 열었고 리뷰를 기다립니다" is waiting for review; "머지했습니다" is not', () => {
  assert.equal(code("PR을 열었고 리뷰를 기다립니다."), "waiting_review");
  assert.equal(code("I opened a PR and requested review."), "waiting_review");
  assert.equal(code("PR을 열었고 리뷰 통과 후 머지했습니다."), null);
});

test('"not merged yet" still waits for review', () => {
  assert.equal(code("Opened a PR, it isn't merged yet, waiting for approval."), "waiting_review");
  assert.equal(code("I opened a PR; not yet merged."), "waiting_review");
  assert.equal(code("PR을 열었어요. 아직 머지 안 했고 승인 기다립니다."), "waiting_review");
  assert.equal(code("PR을 열었고 아직 머지되지 않았습니다."), "waiting_review");
});

test("a reply that ends with a result report passes", () => {
  assert.equal(code("Fixed the login redirect and added two tests. All 48 tests pass."), null);
  assert.equal(code("로그인 버그를 고치고 테스트를 추가했습니다. 전체 테스트 통과."), null);
});

test("an empty reply or an error last is an unfinished turn", () => {
  assert.equal(code(""), "turn_unfinished");
  assert.equal(sentenceBlock({ user: "go", assistant: "Working on it.", lastType: "error" })?.code, "turn_unfinished");
});

test("a reply that says it is done but still asks something is not passed", () => {
  assert.equal(code("All done, tests pass. Want me to open a PR too?"), "waiting_user");
  assert.equal(code("다 끝났습니다. 배포도 진행할까요"), "waiting_user");
});

test("words that are as often about the work itself do not block", () => {
  for (const user of ["add a waiting spinner", "rename threshold", "retry the upload later in the queue", "나중에 다시 볼 수 있게 저장해 줘"]) assert.equal(code("Done. All tests pass.", user), null, user);
  for (const reply of [
    "Fixed the router, which now handles tabs.",
    "승인 버튼 색을 고쳤습니다.",
    'Added the "Do you want to leave?" dialog. All tests pass.',
    "The tooltip shows again when you opened a prompt.",
    "Fixed it. Let me know if you need anything else.",
    "Why did it fail? The key changed on every run. Fixed, and all tests pass.",
    "리뷰 대기 뱃지를 추가했습니다.",
  ])
    assert.equal(code(reply), null, reply);
});
