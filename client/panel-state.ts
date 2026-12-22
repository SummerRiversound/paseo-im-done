import { useSyncExternalStore } from "react";

export const OPEN_ACTION = "open";
export const CLOSE_ACTION = "close";
export const PANEL_SCOPE = "im-done";

/** One unfolding of the card: a new `seq` each time, and whether a key press (not a click) opened it. */
export interface Opening {
  seq: number;
  byKeys: boolean;
}

const FOLDED: Opening = { seq: 0, byKeys: false };

// The chip, the shortcut and the chat card are separate contributions, so the unfolded state lives here.
// Absent = folded.
const unfolded = new Map<string, Opening>();
const listeners = new Set<() => void>();
let seq = 0;

function set(agentId: string, value: Opening | undefined) {
  if (value === undefined) unfolded.delete(agentId);
  else unfolded.set(agentId, value);
  listeners.forEach((l) => l());
}

/** Chip (`byKeys` false), shortcut or Command Center (`byKeys` true): unfold, or fold if already open. */
export const togglePanel = (agentId: string, byKeys = false) => set(agentId, unfolded.has(agentId) ? undefined : { seq: ++seq, byKeys });
export const closePanel = (agentId: string) => set(agentId, undefined);

/** `seq` 0 while folded. */
export function usePanel(agentId: string): Opening {
  return useSyncExternalStore(
    (l) => (listeners.add(l), () => void listeners.delete(l)),
    () => unfolded.get(agentId) ?? FOLDED,
  );
}
