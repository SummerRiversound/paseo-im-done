import type { Reason, Verdict } from "../shared/rpc";
import { stripMarks } from "../shared/markdown";
import type { T } from "./messages";

const num = (v: string | number | undefined) => (typeof v === "number" ? v : Number(v ?? 0));

/** A blocking or verdict reason in the user's language; AI text passes through plain. Unknown: "". */
export function reasonText(t: T, reason: Reason | undefined): string {
  if (!reason) return "";
  if (reason.text) return stripMarks(reason.text);
  const p = reason.params ?? {};
  switch (reason.code) {
    case "permission": return t("reasonPermission");
    case "running": return t("reasonRunning");
    case "queued": return t("reasonQueued");
    case "background": return t("reasonBackground");
    case "error": return t("reasonError");
    case "today": return t("reasonToday", { time: String(p.time ?? "") });
    case "pr_open": return p.number !== undefined ? t("reasonPrOpenNumber", { number: p.number }) : t("reasonPrOpen");
    case "turn_unfinished": return t("reasonTurnUnfinished");
    case "read_failed": return t("reasonReadFailed");
    case "pinned": return t("reasonPinned");
    case "not_worktree": return t("reasonNotWorktree");
    case "heartbeat": return t("reasonHeartbeatWorkspace");
    case "reading_sessions": return t("reasonReadingSessions", { count: num(p.count) });
    case "too_many_sessions": return t("reasonTooManySessions");
    case "busy_sessions": return t("reasonBusySessions", { count: num(p.count) });
    case "ai_failed": return t("reasonAiFailed");
    case "too_many": return t("reasonTooMany");
    case "no_ai": return t("reasonNoAi");
    default: return "";
  }
}

/** What archiving also does, listed under a row. Unknown: "". */
export function effectText(t: T, effect: Reason): string {
  switch (effect.code) {
    case "heartbeat": return t("effectHeartbeat");
    case "worktree_removed": return t("effectWorktreeRemoved");
    case "folder_kept": return t("effectFolderKept");
    case "terminals": return t("effectTerminals", { count: num(effect.params?.count) });
    case "dirty": return t("effectDirty");
    case "unpushed": return t("effectUnpushed", { count: num(effect.params?.count) });
    case "draft": return t("effectDraft");
    case "subagents_too": return t("effectSubagentsToo", { count: num(effect.params?.count) });
    case "hidden_sessions": return t("effectHiddenSessions", { count: num(effect.params?.count) });
    default: return "";
  }
}

export function verdictText(t: T, verdict: Verdict): string {
  switch (verdict) {
    case "done": return t("verdictDone");
    case "waiting_user": return t("verdictWaitingUser");
    case "waiting_review": return t("verdictWaitingReview");
    case "deferred": return t("verdictDeferred");
    default: return t("verdictUnclear");
  }
}
