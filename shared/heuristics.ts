// Stage 2b: sentence rules on the last turn. They only block; a pass still needs the AI to say done.
import type { Reason } from "./rpc";
import type { LastTurn } from "./turn";

const ASKS = ["할까요", "어떻게 할까", "골라", "선택해", "어느 쪽", "괜찮을까요", "which", "should i", "let me know", "would you like", "do you want"];
const WAITS = ["기다리자", "기다려", "나중에", "보류", "일단 두자", "hold", "later", "wait"];
const REVIEW = ["리뷰 대기", "승인", "review requested", "awaiting review", "pr을 열었", "opened a pr", "draft pr"];
const MERGED = ["머지했", "merged"];
// "not merged yet" says the opposite of merged: these are cut out before looking for MERGED.
const NOT_MERGED = /\b(?:not|isn['’]?t|hasn['’]?t|wasn['’]?t|un)[\s-]*(?:yet\s+|been\s+)*merged|머지\s*(?:안|전|되지|하지|못)/g;

const has = (text: string, words: readonly string[]) => words.some((w) => text.includes(w));

/** The first sentence rule the turn trips, or null when none does. */
export function sentenceBlock(turn: Pick<LastTurn, "user" | "assistant" | "lastType">): Reason | null {
  if (turn.lastType === "error" || !turn.assistant.trim()) return { code: "turn_unfinished" };
  const end = turn.assistant.slice(-300).toLowerCase();
  if (/[?？](?=[\s"'”’)\]]|$)/.test(end) || has(end, ASKS)) return { code: "waiting_user" };
  if (has(turn.user.toLowerCase(), WAITS)) return { code: "deferred" };
  const all = turn.assistant.toLowerCase();
  if (has(all, REVIEW) && !has(all.replace(NOT_MERGED, " "), MERGED)) return { code: "waiting_review" };
  return null;
}
