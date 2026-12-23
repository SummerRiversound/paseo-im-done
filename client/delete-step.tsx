import type { PluginTheme } from "@getpaseo/plugin";
import type { PluginHostProps } from "@getpaseo/plugin/client";
import { Icon } from "@getpaseo/plugin/client/ui";
import { useEffect, useRef, useState } from "react";
import { Pressable, Text, View } from "react-native";
import { deleteDefaults, deleteHold } from "../shared/plan";
import type { Row } from "../shared/rpc";
import type { T } from "./messages";
import { effectText, reasonText, verdictText } from "./reason-text";
import { Announce, RowLabel, spokenRow } from "./rows";

const ARM_MS = 5000;
// Same guard as the archive button: a press right after the list changed was aimed at the old list.
const SETTLE_MS = 500;
// A confirm this soon after arming is the second click of a double-click, not a confirm.
const CONFIRM_GAP_MS = 500;
const sm = (theme: PluginTheme) => theme.fontSize?.sm ?? 12;
const base = (theme: PluginTheme) => theme.fontSize?.base ?? 14;

/**
 * The delete step: sessions picked again by hand (only this session starts picked, when it was found
 * done), and a button that always needs two presses. No key runs it.
 */
export function DeleteStep(props: {
  theme: PluginTheme;
  t: T;
  layout: PluginHostProps["layout"];
  rows: readonly Row[];
  busy: boolean;
  /** Why this session cannot go right now (work in flight, read live), or null. */
  currentWhy: string | null;
  onBack(): void;
  onRun(rows: Row[]): void;
}) {
  const { theme, t, layout, rows, busy, currentWhy, onBack, onRun } = props;
  const c = theme.colors;
  const [picks, setPicks] = useState(() => deleteDefaults(rows));
  const [armed, setArmed] = useState(false);
  const armTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const changedAt = useRef(Date.now());
  const armedAt = useRef(0);

  const disarm = () => {
    if (armTimer.current) clearTimeout(armTimer.current);
    armTimer.current = null;
    setArmed(false);
  };
  useEffect(() => () => void (armTimer.current && clearTimeout(armTimer.current)), []);
  // A row changed under the user (a verdict came in): the armed press no longer matches what is shown.
  useEffect(() => {
    changedAt.current = Date.now();
    disarm();
  }, [rows]);

  // This session's hold is read live (currentWhy blocks the button); other sessions are held as scanned.
  const held = (r: Row) => r.kind === "workspace" || (r.role !== "current" && !!deleteHold(r));
  const sessions = rows.filter((r) => r.kind === "agent");
  const picked = sessions.filter((r) => !held(r) && picks.get(r.key));
  const why = picked.length === 0 ? t("deleteNothing") : picked.some((r) => r.role === "current") ? currentWhy : null;

  const toggle = (key: string) => {
    disarm();
    setPicks((m) => new Map(m).set(key, !m.get(key)));
  };
  const press = () => {
    if (why || busy || Date.now() - changedAt.current < SETTLE_MS) return;
    if (!armed) {
      armedAt.current = Date.now();
      setArmed(true);
      armTimer.current = setTimeout(() => setArmed(false), ARM_MS);
      return;
    }
    if (Date.now() - armedAt.current < CONFIRM_GAP_MS) return;
    disarm();
    onRun(picked);
  };

  const label = armed ? t("deleteConfirm") : t("deleteSessions", { count: picked.length });
  return (
    <View>
      <Announce text={armed ? label : ""} />
      {rows.map((row, i) => {
        const isWs = row.kind === "workspace";
        const hold = held(row);
        const on = !hold && !!picks.get(row.key);
        const off = busy || hold;
        // Why the checklist did not call it done (an error, a heartbeat, ...), so a pick by hand is informed.
        const why = isWs ? t("deleteWorkspaceNote") : row.role === "current" ? (currentWhy ?? "") : reasonText(t, row.reason) || (row.verdict && row.verdict !== "done" ? verdictText(t, row.verdict) : "");
        const notes = [why, ...(isWs ? [] : row.effects.map((e) => effectText(t, e)))].filter(Boolean);
        return (
          <Pressable
            key={row.key}
            accessibilityRole="checkbox"
            accessibilityState={{ checked: on, disabled: off }}
            aria-checked={on}
            aria-disabled={off}
            accessibilityLabel={spokenRow(t, row, notes)}
            disabled={off}
            onPress={() => toggle(row.key)}
            style={{
              flexDirection: "row",
              alignItems: "flex-start",
              gap: 10,
              minHeight: 44,
              paddingVertical: 10,
              paddingLeft: row.role === "subagent" ? 26 : 0,
              borderTopWidth: i === 0 ? 0 : 1,
              borderTopColor: c.border,
              opacity: hold || (busy && !on) ? 0.55 : 1,
            }}
          >
            <View style={{ paddingTop: 1 }}>
              <Icon name={isWs ? "Lock" : on ? "SquareCheck" : "Square"} size={16} color={on ? c.statusDanger : c.foregroundMuted} />
            </View>
            <View style={{ flex: 1, gap: 2 }}>
              <View style={{ flexDirection: "row" }}>
                <RowLabel theme={theme} t={t} row={row} />
              </View>
              {notes.map((n) => (
                <Text key={n} numberOfLines={2} style={{ color: c.foregroundMuted, fontSize: sm(theme) }}>
                  {n}
                </Text>
              ))}
            </View>
          </Pressable>
        );
      })}
      <View style={{ borderTopWidth: 1, borderTopColor: c.border, paddingTop: 10, gap: 6 }}>
        <Text style={{ color: c.statusDanger, fontSize: sm(theme) }}>{t("deleteSessionsNote")}</Text>
        <View style={{ flexDirection: layout.compact ? "column" : "row", alignItems: layout.compact ? "stretch" : "center", gap: 8 }}>
          <Pressable accessibilityRole="button" hitSlop={6} disabled={busy} onPress={onBack} style={{ paddingVertical: 6 }}>
            <Text style={{ color: c.foreground, fontSize: sm(theme), fontWeight: "600" }}>{t("back")}</Text>
          </Pressable>
          <Text style={{ flex: layout.compact ? undefined : 1, color: c.foregroundMuted, fontSize: sm(theme) }}>{why ?? ""}</Text>
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ disabled: !!why || busy }}
            aria-disabled={!!why || busy}
            accessibilityLabel={label}
            disabled={!!why || busy}
            onPress={press}
            onBlur={disarm}
            style={{
              flexDirection: "row",
              alignItems: "center",
              justifyContent: "center",
              gap: 6,
              paddingHorizontal: 16,
              paddingVertical: 8,
              borderRadius: 8,
              borderWidth: 1,
              // Danger is outlined, never filled; the armed state adds the warning icon.
              borderColor: c.statusDanger,
              backgroundColor: "transparent",
              opacity: why ? 0.45 : 1,
            }}
          >
            {busy ? <Icon name="LoaderCircle" size={14} color={c.statusDanger} /> : armed ? <Icon name="TriangleAlert" size={14} color={c.statusDanger} /> : null}
            <Text style={{ color: c.statusDanger, fontSize: sm(theme), fontWeight: "600" }}>{label}</Text>
          </Pressable>
        </View>
      </View>
    </View>
  );
}
