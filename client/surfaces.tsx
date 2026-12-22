import {
  type PluginChatFooterItemProps,
  type PluginComposerPillItemProps,
  useActionHandler,
  useAgent,
  useComposers,
} from "@getpaseo/plugin/client";
import { ComposerPill } from "@getpaseo/plugin/client/ui";
import { useEffect, useRef } from "react";
import { useT } from "./messages";
import { DonePanel } from "./panel";
import { closePanel, OPEN_ACTION, togglePanel, usePanel } from "./panel-state";

// A tooltip takes plain text and the SDK gives neither the bound keys nor the OS, so this names the
// default keys for both; the panel header draws the real keys with <Shortcut />.
const PILL_KEYS = "⌘⇧. / Ctrl+Shift+.";

/** The chip above the composer; it and the shortcut fold and unfold this tab's card. */
export function DonePill({ agentId }: PluginComposerPillItemProps) {
  const { t } = useT();
  // The shortcut and Command Center row reach the focused agent tab's chip only.
  useActionHandler(OPEN_ACTION, () => void (agentId && togglePanel(agentId, true)));
  if (!agentId) return null;
  return <ComposerPill icon="CheckCheck" label={t("pill")} title={`${t("pillTitle")} · ${PILL_KEYS}`} onPress={() => togglePanel(agentId)} />;
}

/** The checklist card at the bottom of the chat; nothing while folded. */
export function DoneCard({ agentId, theme, layout }: PluginChatFooterItemProps) {
  const { seq: open, byKeys } = usePanel(agentId);
  const workspaceId = useAgent(agentId, (a) => a.workspaceId);
  const [composer] = useComposers({ agentId });
  // Every fold (chip, shortcut, Escape, close) goes through the panel state: the cursor goes back to the prompt.
  const wasOpen = useRef(open > 0);
  useEffect(() => {
    if (wasOpen.current && open === 0) composer?.focus().catch(() => {});
    wasOpen.current = open > 0;
  }, [open]);
  if (open === 0 || !workspaceId) return null;
  return (
    <DonePanel
      key={open}
      agentId={agentId}
      workspaceId={workspaceId}
      theme={theme}
      layout={layout}
      focusOnOpen={byKeys}
      onClose={() => closePanel(agentId)}
    />
  );
}
