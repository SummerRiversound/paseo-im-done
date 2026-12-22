import { Platform } from "react-native";

// This plugin typechecks without the DOM library. Declare only what this module uses.
declare const navigator: { platform?: string; userAgent?: string } | undefined;

/** Whether a web or desktop build runs on macOS, to name ⌘ or Ctrl keys. False on native. */
export function isMacWeb(): boolean {
  if (Platform.OS !== "web" || typeof navigator === "undefined") return false;
  return /mac/i.test(navigator.platform ?? "") || /mac os x/i.test(navigator.userAgent ?? "");
}
