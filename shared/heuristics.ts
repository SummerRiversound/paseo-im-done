// Stage 2b: sentence rules on the last turn. They only block; a pass still needs the AI to say done.
// Only what cannot mean anything else is here: a word such as "later" or "승인" is as often about the
// work itself, and the AI reads those.
import type { Reason } from "./rpc";
import type { LastTurn } from "./turn";

// A question mark that ends the reply, past closing quotes, brackets and Markdown marks.
const QUESTION = /[?？][\s"'”’)\]*_`~]*$/;
const ASKS = /(?:할|갈|될|둘|볼|드릴|괜찮을)까요|(?:골라|선택해)\s?(?:주세요|주시|줘)|(?:^|[.!?\n]\s*)(?:should i|would you like me|do you want me|want me) /;
const WAITS = /기다리자|기다려\s?줘|나중에\s?(?:하자|할게|보자)|보류(?:하자|해\s?줘)|일단\s?두자|\blet['’]?s (?:wait|hold off|do (?:this|it|that) later)\b/;
const REVIEW = /리뷰\s?대기\s?중|(?:리뷰|승인)[을를]?\s?기다|pr을 열었|\bopened (?:a|the) (?:draft )?pr\b|\brequested (?:a )?review\b|\b(?:awaiting|waiting for) (?:a |your )?(?:review|approval)\b/;
const MERGED = /머지했|merged/;
// "not merged yet" says the opposite of merged: these are cut out before looking for MERGED.
const NOT_MERGED = /\b(?:not|isn['’]?t|hasn['’]?t|wasn['’]?t|un)[\s-]*(?:yet\s+|been\s+)*merged|머지\s*(?:안|전|되지|하지|못)/g;

/** The first sentence rule the turn trips, or null when none does. */
export function sentenceBlock(turn: Pick<LastTurn, "user" | "assistant" | "lastType">): Reason | null {
  if (turn.lastType === "error" || !turn.assistant.trim()) return { code: "turn_unfinished" };
  const all = turn.assistant.toLowerCase();
  if (QUESTION.test(all) || ASKS.test(all.slice(-300))) return { code: "waiting_user" };
  if (WAITS.test(turn.user.toLowerCase())) return { code: "deferred" };
  if (REVIEW.test(all) && !MERGED.test(all.replace(NOT_MERGED, " "))) return { code: "waiting_review" };
  return null;
}
