// Stage 2a: the last turn of a sibling, as plain text, from a tail timeline page.
import { stripMarks } from "./markdown.ts";

/** One timeline entry as the daemon returns it; only the item's type and text are read. */
export interface TimelineEntry {
  item: { type: string; text?: string };
}

export interface LastTurn {
  /** The last user message, last 400 characters. */
  user: string;
  /** Every assistant message after it, joined, last 1,500 characters. */
  assistant: string;
  /** The assistant's last sentence without Markdown, at most 60 characters. */
  quote: string;
  /** The type of the last entry, such as "assistant_message" or "error". */
  lastType: string | null;
}

const tail = (s: string, n: number) => (s.length > n ? s.slice(s.length - n) : s);

/** The last sentence of `text`, plain, cut to `max` characters with an ellipsis. */
export function lastSentence(text: string, max = 60): string {
  const lines = text.split("\n").map((l) => stripMarks(l)).filter(Boolean);
  // A closing note wholly in parentheses (a stop hook can make the agent add one) is not how it ended.
  const said = lines.filter((l) => !/^\(.*\)$/.test(l.trim()));
  const line = said[said.length - 1] ?? lines[lines.length - 1] ?? "";
  const sentences = line.split(/(?<=[.!?])\s+|(?<=[。？！])\s*/).filter(Boolean);
  const s = sentences[sentences.length - 1] ?? "";
  return s.length > max ? `${s.slice(0, max - 1)}…` : s;
}

export function readLastTurn(entries: readonly TimelineEntry[]): LastTurn {
  let lastUser = -1;
  for (let i = entries.length - 1; i >= 0; i--) {
    if (entries[i].item.type === "user_message") {
      lastUser = i;
      break;
    }
  }
  const user = lastUser >= 0 ? tail(entries[lastUser].item.text ?? "", 400) : "";
  const parts = entries
    .slice(lastUser + 1)
    .filter((e) => e.item.type === "assistant_message")
    .map((e) => e.item.text ?? "");
  const assistant = tail(parts.join("\n").trim(), 1500);
  return {
    user,
    assistant,
    quote: lastSentence(assistant),
    lastType: entries.length ? entries[entries.length - 1].item.type : null,
  };
}

/** The page's end cursor as "epoch:seq", the part of a stamp that changes with each new item. */
export function cursorStamp(endCursor: { epoch: string; seq: number } | null | undefined): string {
  return endCursor ? `${endCursor.epoch}:${endCursor.seq}` : "";
}
