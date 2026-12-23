import type { PluginTheme } from "@getpaseo/plugin";
import { Icon } from "@getpaseo/plugin/client/ui";
import type { ReactNode } from "react";
import { Pressable, Text, View } from "react-native";
import { stripMarks } from "../shared/markdown";
import { againstVerdict, type Check } from "../shared/plan";
import type { Row, StepResult } from "../shared/rpc";
import type { T } from "./messages";
import { effectText, reasonText, verdictText } from "./reason-text";

const sm = (theme: PluginTheme) => theme.fontSize?.sm ?? 12;
const base = (theme: PluginTheme) => theme.fontSize?.base ?? 14;

const KIND = {
  current: { icon: "MessageSquare", key: "kindCurrent" },
  subagent: { icon: "Bot", key: "kindSubagent" },
  sibling: { icon: "MessageSquare", key: "kindSession" },
  workspace: { icon: "FolderGit2", key: "kindWorkspace" },
} as const;

/** The row as a screen reader says it: what it is, its title, then everything the row shows. */
export const spokenRow = (t: T, row: Row, shown: readonly string[]) => [t(KIND[row.role].key), row.title.trim() || t("untitled"), ...shown].filter(Boolean).join(", ");

/** Says `text` to a screen reader when it changes; nothing to see. */
export const Announce = ({ text }: { text: string }) => (
  <View aria-live="polite" style={{ position: "absolute", width: 1, height: 1, overflow: "hidden" }}>
    <Text>{text}</Text>
  </View>
);

/** What the row is (this session, a subagent, a session, the workspace) as a tag, then its title. */
export function RowLabel({ theme, t, row }: { theme: PluginTheme; t: T; row: Row }) {
  const c = theme.colors;
  const kind = KIND[row.role];
  const mine = row.role === "current";
  return (
    <View style={{ flex: 1, flexDirection: "row", alignItems: "center", gap: 8, minWidth: 0 }}>
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          gap: 4,
          paddingHorizontal: 6,
          paddingVertical: 2,
          borderRadius: 6,
          backgroundColor: mine ? c.accent : c.surface2,
        }}
      >
        <Icon name={kind.icon} size={12} color={mine ? c.accentForeground : c.foregroundMuted} />
        <Text style={{ color: mine ? c.accentForeground : c.foregroundMuted, fontSize: sm(theme), fontWeight: "600" }}>{t(kind.key)}</Text>
      </View>
      <Text numberOfLines={1} style={{ flexShrink: 1, color: c.foreground, fontSize: base(theme) }}>
        {row.title.trim() || t("untitled")}
      </Text>
    </View>
  );
}

function Line({ theme, color, lines = 1, children }: { theme: PluginTheme; color?: string; lines?: number; children: ReactNode }) {
  return (
    <Text numberOfLines={lines} style={{ color: color ?? theme.colors.foregroundMuted, fontSize: sm(theme), lineHeight: sm(theme) + 5 }}>
      {children}
    </Text>
  );
}

/** One checklist line: checkbox, title, verdict, then why, how it ends, and what archiving also does. */
export function CheckRow(props: {
  theme: PluginTheme;
  t: T;
  row: Row;
  check: Check;
  disabled: boolean;
  /** This session's composer holds text that archiving may drop. */
  draft: boolean;
  first: boolean;
  onToggle(key: string): void;
}) {
  const { theme, t, row, check, disabled, draft, first, onToggle } = props;
  const c = theme.colors;
  const why = reasonText(t, row.reason);
  const against = check.checked && againstVerdict(row);
  const effects = [...(draft && row.role === "current" ? [t("effectDraft")] : []), ...row.effects.map((e) => effectText(t, e))].filter(Boolean);
  const state = row.state === "reading" ? t("reading") : row.verdict ? verdictText(t, row.verdict) : "";
  const quote = row.quote ? t("endsWith", { quote: stripMarks(row.quote) }) : "";
  const goesWith = check.locked ? t(check.locked === "workspace" ? "rowGoesWith" : "rowGoesWithSession") : "";
  const lockedOrOff = disabled || check.locked !== null;
  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityState={{ checked: check.checked, disabled: lockedOrOff }}
      aria-checked={check.checked}
      aria-disabled={lockedOrOff}
      accessibilityLabel={spokenRow(t, row, [state, why, quote, goesWith, ...effects])}
      disabled={lockedOrOff}
      onPress={() => onToggle(row.key)}
      style={{
        flexDirection: "row",
        alignItems: "flex-start",
        gap: 10,
        minHeight: 44,
        paddingVertical: 10,
        paddingLeft: row.role === "subagent" ? 26 : 0,
        borderTopWidth: first ? 0 : 1,
        borderTopColor: c.border,
        opacity: disabled ? 0.55 : 1,
      }}
    >
      <View style={{ paddingTop: 1 }}>
        <Icon name={check.locked ? "Lock" : check.checked ? "SquareCheck" : "Square"} size={16} color={check.checked ? c.foreground : c.foregroundMuted} />
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
          <RowLabel theme={theme} t={t} row={row} />
          {state ? <Text style={{ color: row.verdict === "done" ? c.statusSuccess : c.foregroundMuted, fontSize: sm(theme) }}>{state}</Text> : null}
        </View>
        {why ? (
          <Line theme={theme} lines={2} color={against ? c.statusDanger : row.verdict === "done" ? c.statusSuccess : undefined}>
            {why}
          </Line>
        ) : null}
        {quote ? (
          <Line theme={theme} lines={2}>
            {quote}
          </Line>
        ) : null}
        {goesWith ? <Line theme={theme}>{goesWith}</Line> : null}
        {effects.map((e) => (
          <Line key={e} theme={theme}>
            {e}
          </Line>
        ))}
      </View>
    </Pressable>
  );
}

const RESULT_LOOK = {
  archived: { icon: "Check", tone: "statusSuccess", key: "resultArchived" },
  deleted: { icon: "Check", tone: "statusSuccess", key: "resultDeleted" },
  already: { icon: "Check", tone: "foregroundMuted", key: "resultAlready" },
  blocked: { icon: "TriangleAlert", tone: "statusWarning", key: "resultBlocked" },
  failed: { icon: "CircleX", tone: "statusDanger", key: "resultFailed" },
  changed: { icon: "RefreshCw", tone: "statusWarning", key: "resultChanged" },
} as const;

/** A row after the run: what happened, and how to undo it or why it stopped. */
export function ResultRow(props: {
  theme: PluginTheme;
  t: T;
  row: Row;
  result: StepResult;
  first: boolean;
  /** "⌘Y" / "Ctrl+Y" on web and desktop; null on phones, where the desktop app restores. */
  archivedKeys: string | null;
  /** Shown under a workspace stopped by warnings. */
  action?: ReactNode;
}) {
  const { theme, t, row, result, first, archivedKeys, action } = props;
  const c = theme.colors;
  const look = RESULT_LOOK[result.status];
  const color = c[look.tone];
  const restore =
    result.status !== "archived"
      ? null
      : row.kind === "workspace"
        ? archivedKeys
          ? t("restoreWorkspaceDesktop", { keys: archivedKeys })
          : t("restoreWorkspaceMobile")
        : t("restoreSession");
  return (
    <View
      style={{
        flexDirection: "row",
        alignItems: "flex-start",
        gap: 10,
        minHeight: 44,
        paddingVertical: 10,
        paddingLeft: row.role === "subagent" ? 26 : 0,
        borderTopWidth: first ? 0 : 1,
        borderTopColor: c.border,
      }}
    >
      <View style={{ paddingTop: 1 }}>
        <Icon name={look.icon} size={16} color={color} />
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
          <RowLabel theme={theme} t={t} row={row} />
          <Text style={{ color, fontSize: sm(theme) }}>{t(look.key)}</Text>
        </View>
        {restore ? <Line theme={theme}>{restore}</Line> : null}
        {result.status === "failed" && result.error ? (
          <Line theme={theme} lines={2} color={c.statusDanger}>
            {stripMarks(result.error.split("\n")[0] ?? "")}
          </Line>
        ) : null}
        {(result.warnings ?? []).map((w, i) => (
          <Line key={i} theme={theme} lines={3} color={c.foreground}>
            {stripMarks(w.message)}
          </Line>
        ))}
        {action}
      </View>
    </View>
  );
}
