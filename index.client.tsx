import type { PluginClientContext } from "@getpaseo/plugin/client";
import { messages } from "./client/messages";
import { CLOSE_ACTION, onUserFold, OPEN_ACTION, PANEL_SCOPE } from "./client/panel-state";
import { PrefsSettings } from "./client/settings";
import { DoneCard, DonePill } from "./client/surfaces";

const ICON = "CheckCheck";

export default function contribute(client: PluginClientContext) {
  onUserFold((agentId) => void client.composers({ agentId })[0]?.focus().catch(() => {}));
  const stops = [
    client.addComposerPillItem({ id: "done", title: messages.message("title"), Component: DonePill }),
    client.addChatFooterItem({ id: "done-card", Component: DoneCard }),
    client.addSettingsScreen({ id: "prefs", title: messages.message("settingsTitle"), icon: "SlidersHorizontal", Component: PrefsSettings }),
    // No `run`: the chip of the focused agent tab handles it by toggling its card.
    client.addAction({ id: OPEN_ACTION, title: messages.message("openAction"), icon: ICON, context: "agent" }),
    // Mod is Cmd on macOS and Ctrl elsewhere; users can rebind it in Settings > Shortcuts.
    client.addKeybinding({ action: OPEN_ACTION, combo: "Mod+Shift+." }),
    client.addCommandCenterItem({ id: "open", action: OPEN_ACTION, keywords: ["done", "archive", "cleanup", "tidy", "정리", "보관", "끝", "마무리"] }),
    // Live only while the card is unfolded (useActionScope in DonePanel); Escape works from the composer too.
    client.addAction({ id: CLOSE_ACTION, title: messages.message("closeAction"), icon: "X", context: "agent" }),
    client.addKeybinding({ action: CLOSE_ACTION, combo: "Escape", when: { scope: PANEL_SCOPE } }),
  ];
  return () => stops.forEach((stop) => stop());
}
