import { useSyncExternalStore } from "react";
import { Platform } from "react-native";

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

// Set by the client entry: its context reaches a composer without a hook, so the folded card does not
// render on every keystroke.
let focusPrompt: (agentId: string) => void = () => {};
export const onUserFold = (focus: (agentId: string) => void) => void (focusPrompt = focus);

/** The user folded the card: on web the cursor goes back to the prompt (on a phone that would open the keyboard). */
export function closePanel(agentId: string) {
  set(agentId, undefined);
  if (Platform.OS === "web") focusPrompt(agentId);
}
/** Chip (`byKeys` false), shortcut or Command Center (`byKeys` true): unfold, or fold if already open. */
export const togglePanel = (agentId: string, byKeys = false) => (unfolded.has(agentId) ? closePanel(agentId) : set(agentId, { seq: ++seq, byKeys }));
/** Archived sessions: folded for when they come back. No focus, which would open their tab again. */
export const foldPanels = (agentIds: readonly string[]) => agentIds.forEach((id) => set(id, undefined));

/** `seq` 0 while folded. */
export function usePanel(agentId: string): Opening {
  return useSyncExternalStore(
    (l) => (listeners.add(l), () => void listeners.delete(l)),
    () => unfolded.get(agentId) ?? FOLDED,
  );
}
