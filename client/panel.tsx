import type { PluginTheme, SubscriptionEvent } from "@getpaseo/plugin";
import {
  type PluginHostProps,
  useActionHandler,
  useActionScope,
  useAgent,
  useComposers,
  useRpc,
  useSubscription,
  useWorkspace,
} from "@getpaseo/plugin/client";
import { Icon, Shortcut, useToast } from "@getpaseo/plugin/client/ui";
import { useEffect, useMemo, useRef, useState } from "react";
import { Platform, Pressable, Text, View } from "react-native";
import { effectiveChecks, needsConfirm, sameRun } from "../shared/plan";
import { type Reason, type Row, runRpc, scanSubscription, type Step, type StepResult } from "../shared/rpc";
import { type T, useT } from "./messages";
import { DeleteStep } from "./delete-step";
import { CLOSE_ACTION, foldPanels, OPEN_ACTION, PANEL_SCOPE } from "./panel-state";
import { reasonText } from "./reason-text";
import { Announce, CheckRow, ResultRow } from "./rows";
import { isMacWeb } from "./web";

export interface PanelProps {
  agentId: string;
  workspaceId: string;
  theme: PluginTheme;
  layout: PluginHostProps["layout"];
  /**
   * True when a key press opened the card (shortcut or Command Center): on web the primary button
   * takes focus once, at the opening, so Enter presses it. A click on the chip leaves focus alone.
   */
  focusOnOpen: boolean;
  onClose(): void;
}

type ScanEvent = SubscriptionEvent<typeof scanSubscription>;
type Phase = "ready" | "armed" | "running" | "result";

const ARM_MS = 5000;
// A press this soon after the list appears or a row changes is ignored: it was aimed at what was there before.
const SETTLE_MS = 500;
// A confirm this soon after arming is the second click of a double-click, not a confirm.
const CONFIRM_GAP_MS = 500;
const sm = (theme: PluginTheme) => theme.fontSize?.sm ?? 12;
const base = (theme: PluginTheme) => theme.fontSize?.base ?? 14;
const firstLine = (s: string) => (s.split("\n")[0] ?? "").slice(0, 200);
const SCAN_RETRIES = 3;
const IN_FLIGHT_CODES = new Set(["running", "permission", "queued", "background"]);

/**
 * "sessions 2, the workspace" from what was tidied, and for a partial run "2 done, 1 failed, 1 changed
 * meanwhile": a session left alone because it changed did not fail.
 */
function summary(t: T, rows: readonly Row[], results: readonly StepResult[]) {
  const kind = new Map(rows.map((r) => [r.key, r.kind]));
  const ok = results.filter((r) => r.status === "archived" || r.status === "deleted" || r.status === "already");
  const sessions = ok.filter((r) => kind.get(r.key) === "agent").length;
  const parts = [...(sessions ? [t("summarySessions", { count: sessions })] : []), ...(ok.some((r) => kind.get(r.key) === "workspace") ? [t("summaryWorkspace")] : [])];
  const failed = results.filter((r) => r.status === "failed").length;
  const changed = results.filter((r) => r.status === "changed").length;
  const partial = [
    t("partialDone", { count: ok.length }),
    ...(failed ? [t("partialFailed", { count: failed })] : []),
    ...(changed ? [t("partialChanged", { count: changed })] : []),
  ].join(", ");
  return { text: parts.join(", "), partial: failed || changed ? partial : null };
}

/** The checklist: what to tidy, why each row is (not) checked, one button that archives, and the delete step. */
export function DonePanel({ agentId, workspaceId, theme, layout, focusOnOpen, onClose }: PanelProps) {
  const { t, locale } = useT();
  const c = theme.colors;
  const toast = useToast();
  const runArchive = useRpc(runRpc);
  const timeZone = useMemo(() => Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC", []);

  const [nonce, setNonce] = useState(0);
  const [rows, setRows] = useState<Row[] | null>(null);
  const [overrides, setOverrides] = useState<ReadonlyMap<string, boolean>>(new Map());
  const [phase, setPhase] = useState<Phase>("ready");
  const [rescanned, setRescanned] = useState(false);
  const [results, setResults] = useState<StepResult[]>([]);
  const [lastSteps, setLastSteps] = useState<Step[]>([]);
  const [lastAction, setLastAction] = useState<"archive" | "delete">("archive");
  const [sessionsArmed, setSessionsArmed] = useState(false);
  // The delete step replaces the checklist until Back, a run, or a rescan.
  const [deleting, setDeleting] = useState(false);
  const [canDelete, setCanDelete] = useState(false);
  // Once a run starts, a later list is ignored: the one the user confirmed stays on screen.
  const frozen = useRef(false);
  // What the scan sent during a run, applied when it ends: a run that failed leaves the list in use.
  const held = useRef<ScanEvent[] | null>(null);
  const listedAt = useRef(0);
  const armTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const armedAt = useRef(0);
  // A scan cut off (the plugin reloaded, the daemon reconnected) is opened again a few times on its own.
  const retries = useRef(0);
  useEffect(() => () => void (armTimer.current && clearTimeout(armTimer.current)), []);

  const onScan = (e: ScanEvent) => {
    if (held.current) {
      held.current.push(e);
    } else if (e.type === "list") {
      if (frozen.current) return;
      // Reading goes on after the list: only its end says the scan came through.
      if (!e.rows.some((r) => r.state === "reading" || r.reason?.code === "reading_sessions")) retries.current = 0;
      listedAt.current = Date.now();
      setRows(e.rows);
      setOverrides(new Map());
      setCanDelete(e.canDelete);
    } else if (e.type === "row") {
      const next = (rows ?? []).map((r) => (r.key === e.row.key ? e.row : r));
      // A verdict that changes what the button would do: a press right now was aimed at the old list,
      // and a confirm armed for the old checks no longer says what the next press would run.
      if (!sameRun(rows ?? [], next, overrides)) {
        listedAt.current = Date.now();
        disarm();
      }
      setRows((rs) => rs && rs.map((r) => (r.key === e.row.key ? e.row : r)));
    } else {
      retries.current = 0;
    }
  };
  const scan = useSubscription(
    scanSubscription,
    { agentId, workspaceId, timeZone: timeZone.slice(0, 64), locale: locale.slice(0, 16), nonce },
    onScan,
  );

  const lost = !frozen.current && (scan.status === "error" || scan.status === "closed");
  useEffect(() => {
    if (!lost || retries.current >= SCAN_RETRIES) return;
    const id = setTimeout(() => {
      retries.current += 1;
      setNonce((n) => n + 1);
    }, 700 * (retries.current + 1));
    return () => clearTimeout(id);
  }, [lost, nonce]);

  // Live state of this session and its workspace, so the button reacts without a rescan.
  const status = useAgent(agentId, (a) => a.status);
  const attention = useAgent(agentId, (a) => a.attentionReason);
  const workRunning = useAgent(agentId, (a) => (a.backgroundWork?.count ?? 0) > 0);
  const wsState = useWorkspace(workspaceId, (w) => (w.archivingAt ? "archiving" : "live"));
  const [composer] = useComposers({ agentId });
  const draft = !!composer?.prompt.trim();

  const scope = useActionScope(PANEL_SCOPE);
  useActionHandler(CLOSE_ACTION, () => onClose(), { scope });

  // On web, the opening shortcut leaves focus in the composer; move it to the button so Enter presses
  // it instead of sending the draft. Only once, right at the opening: focus never jumps later, when the
  // list arrives and the user may be typing elsewhere. The button is busy then, not disabled: a browser
  // gives a disabled button no focus.
  const button = useRef<View>(null);
  useEffect(() => {
    if (!focusOnOpen || Platform.OS !== "web") return;
    const focus = () => (button.current as unknown as { focus?: () => void } | null)?.focus?.();
    focus();
    // The Command Center hands focus back to the composer as it closes, just after this card mounts.
    const id = setTimeout(focus, 50);
    return () => clearTimeout(id);
  }, []);

  const checks = useMemo(() => effectiveChecks(rows ?? [], overrides), [rows, overrides]);
  const checked = (rows ?? []).filter((r) => checks.get(r.key)?.checked);
  const current = rows?.find((r) => r.role === "current");

  // Work still going in this session, live. The queue and waitingOn have no live value on the client,
  // so they come from the scan. Background work does: that clears by itself when the work ends.
  const inFlight: Reason | null = (() => {
    if (status === "running" || status === "initializing") return { code: "running" };
    if (attention === "permission") return { code: "permission" };
    const r = current?.state === "blocked" ? current.reason : undefined;
    if (r?.code === "queued" || (r?.code === "background" && (r.params?.on !== "work" || workRunning))) return r;
    return null;
  })();
  // Blocks the delete step only: archiving a busy session is allowed (a message brings it back), it warns.
  const sessionWhy = inFlight ? (inFlight.code === "running" || inFlight.code === "permission" ? t("turnRunning") : reasonText(t, inFlight)) : null;
  const confirm = needsConfirm(checked, draft, !!inFlight);
  const liveWhy = wsState !== "live" ? t("workspaceGone") : null;
  const disabledWhy = liveWhy ?? (checked.length === 0 ? t("nothingChecked") : null);

  // The line the user reads first: is this session done? It only warns; the button decides nothing.
  const head = ((): { text: string; icon: string; color: string } | null => {
    if (!current) return null;
    const warn = (text: string) => ({ text, icon: "TriangleAlert", color: c.statusWarning });
    if (inFlight) return warn(inFlight.code === "running" ? t("headRunning") : t("headBusy", { why: reasonText(t, inFlight) }));
    if (current.state === "reading") return { text: t("headReading"), icon: "LoaderCircle", color: c.foregroundMuted };
    // A block the scan saw that has cleared live (the turn ended): the run re-checks and rescans.
    if (current.state === "blocked") return IN_FLIGHT_CODES.has(current.reason?.code ?? "") ? null : warn(t("headNotDone"));
    if (current.verdict === "done") return { text: t("headDone"), icon: "Check", color: c.statusSuccess };
    if (current.verdict === "unclear") return warn(t("headUnclear"));
    return current.verdict ? warn(t("headNotDone")) : null;
  })();

  const disarm = () => {
    if (armTimer.current) clearTimeout(armTimer.current);
    armTimer.current = null;
    setPhase((p) => (p === "armed" ? "ready" : p));
    setSessionsArmed(false);
  };
  const toStep = (r: Row): Step => ({ key: r.key, kind: r.kind, id: r.id, role: r.role, stamp: r.stamp });

  const toggle = (key: string) => {
    disarm();
    setOverrides((m) => new Map(m).set(key, !checks.get(key)?.checked));
  };

  /** Runs the checked rows that are not locked; the locked ones go with them. */
  const start = async (going: readonly Row[], action: "archive" | "delete" = "archive", isStep: (r: Row) => boolean = () => true) => {
    const steps = going.filter(isStep).map(toStep);
    const show = toast; // kept: the card may unmount when this session or its workspace goes
    const listed = rows ?? [];
    frozen.current = true;
    held.current = [];
    setPhase("running");
    setLastSteps(steps);
    setLastAction(action);
    try {
      const out = await runArchive({ action, agentId, workspaceId, steps });
      if (out.outcome === "changed") {
        frozen.current = false;
        setDeleting(false);
        setRescanned(true);
        setRows(null);
        setResults([]);
        setPhase("ready");
        setNonce((n) => n + 1);
        return;
      }
      setResults((prev) => [...prev.filter((p) => !out.results.some((r) => r.key === p.key)), ...out.results]);
      setPhase("result");
      if (action === "archive" && out.outcome === "done") {
        const wsGone = steps.some((x) => x.kind === "workspace");
        foldPanels([...(wsGone ? [agentId] : []), ...going.filter((r) => r.kind === "agent").map((r) => r.id)]);
      }
      const s = summary(t, listed, out.results);
      if (s.partial) show.show(s.partial, { variant: "warning" });
      else if (s.text) show.show(t(action === "delete" ? "toastDeleted" : "toastArchived", { summary: s.text }), { variant: "success" });
    } catch (e) {
      frozen.current = false;
      setPhase(results.length ? "result" : "ready");
      show.error(t("runFailed", { error: firstLine(e instanceof Error ? e.message : String(e)) }));
    } finally {
      const events = held.current ?? [];
      held.current = null;
      events.forEach(onScan);
    }
  };

  const press = () => {
    if (disabledWhy || phase === "running" || !rows || Date.now() - listedAt.current < SETTLE_MS) return;
    if (confirm && phase !== "armed") {
      armedAt.current = Date.now();
      setPhase("armed");
      armTimer.current = setTimeout(() => setPhase((p) => (p === "armed" ? "ready" : p)), ARM_MS);
      return;
    }
    if (confirm && Date.now() - armedAt.current < CONFIRM_GAP_MS) return;
    if (armTimer.current) clearTimeout(armTimer.current);
    void start(checked, "archive", (r) => !checks.get(r.key)?.locked);
  };

  // After the workspace was not archived: the sessions the user checked themselves, without the
  // workspace lock (which had checked every session, blocked ones too). Same two-press rules.
  const wsRow = rows?.find((r) => r.kind === "workspace");
  const ownChecks = effectiveChecks(rows ?? [], wsRow ? new Map(overrides).set(wsRow.key, false) : overrides);
  const sessionsOnly = (rows ?? []).filter((r) => r.kind === "agent" && ownChecks.get(r.key)?.checked);
  const sessionsConfirm = needsConfirm(sessionsOnly, draft, !!inFlight);
  const pressSessionsOnly = () => {
    if (liveWhy || phase === "running" || sessionsOnly.length === 0) return;
    if (sessionsConfirm && !sessionsArmed) {
      armedAt.current = Date.now();
      setSessionsArmed(true);
      armTimer.current = setTimeout(() => setSessionsArmed(false), ARM_MS);
      return;
    }
    if (sessionsConfirm && Date.now() - armedAt.current < CONFIRM_GAP_MS) return;
    if (armTimer.current) clearTimeout(armTimer.current);
    setSessionsArmed(false);
    void start(sessionsOnly, "archive", (r) => !ownChecks.get(r.key)?.locked);
  };

  const header = (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 8, paddingBottom: 6 }}>
      <Text style={{ flex: 1, color: c.foreground, fontSize: base(theme), fontWeight: "600" }}>{t("title")}</Text>
      <Shortcut action={OPEN_ACTION} />
    </View>
  );

  const muted = (text: string, icon?: string, color = c.foregroundMuted) => (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 6, paddingVertical: 8 }}>
      {icon ? <Icon name={icon} size={14} color={color} /> : null}
      <Text style={{ flex: 1, color, fontSize: sm(theme) }}>{text}</Text>
    </View>
  );

  const textButton = (label: string, onPress: () => void, color = c.foreground) => (
    <Pressable accessibilityRole="button" hitSlop={6} onPress={onPress} style={{ alignSelf: "flex-start", paddingVertical: 6 }}>
      <Text style={{ color, fontSize: sm(theme), fontWeight: "600" }}>{label}</Text>
    </Pressable>
  );

  const armed = phase === "armed";
  const primary = (why: string | null, busy: boolean) => (
    <Pressable
      ref={button}
      accessibilityRole="button"
      accessibilityState={{ disabled: !!why, busy }}
      aria-disabled={!!why}
      aria-busy={busy}
      accessibilityLabel={armed && confirm ? confirmLabel(t, confirm) : t("archive")}
      disabled={!!why}
      onPress={press}
      // Focus moved away (a click into the composer): a half-made confirm is dropped.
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
        borderColor: armed ? c.statusDanger : c.accent,
        backgroundColor: armed ? "transparent" : c.accent,
        opacity: why || (busy && phase !== "running") ? 0.45 : 1,
      }}
    >
      {phase === "running" ? <Icon name="LoaderCircle" size={14} color={c.accentForeground} /> : null}
      <Text style={{ color: armed ? c.statusDanger : c.accentForeground, fontSize: sm(theme), fontWeight: "600" }}>
        {armed && confirm ? confirmLabel(t, confirm) : t("archive")}
      </Text>
    </Pressable>
  );

  const resultLine = (() => {
    if (!rows || phase !== "result") return "";
    const s = summary(t, rows, results);
    return s.partial ?? (s.text ? t(lastAction === "delete" ? "toastDeleted" : "toastArchived", { summary: s.text }) : "");
  })();

  let body;
  let footer = null;
  if (lost && retries.current >= SCAN_RETRIES) {
    body = (
      <View>
        {muted(scan.status === "error" ? t("scanFailedWhy", { why: firstLine(scan.error.message) }) : t("scanFailed"), "CircleX", c.statusDanger)}
        {textButton(t("retry"), () => {
          retries.current = 0;
          setNonce((n) => n + 1);
        })}
      </View>
    );
  } else if (rows && phase === "result") {
    footer = (
      <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
        <Text style={{ flex: 1, color: c.foregroundMuted, fontSize: sm(theme) }}>
          {resultLine}
        </Text>
        <Pressable
          accessibilityRole="button"
          onPress={onClose}
          style={{ paddingHorizontal: 14, paddingVertical: 7, borderRadius: 8, borderWidth: 1, borderColor: c.border }}
        >
          <Text style={{ color: c.foreground, fontSize: sm(theme), fontWeight: "600" }}>{t("close")}</Text>
        </Pressable>
      </View>
    );
  } else if (rows && deleting) {
    body = (
      <DeleteStep
        theme={theme}
        t={t}
        layout={layout}
        rows={rows}
        busy={phase === "running"}
        // Work in flight in this session: only matters when this session is picked (the step checks).
        currentWhy={sessionWhy}
        onBack={() => setDeleting(false)}
        onRun={(picked) => void start(picked, "delete")}
      />
    );
  } else {
    // Loading and ready share this footer, so the focused button stays the same element when the list arrives.
    const why = rows ? disabledWhy : null;
    const deleteOff = !rows || phase === "running" || !canDelete;
    footer = (
      <View style={{ flexDirection: layout.compact ? "column" : "row", alignItems: layout.compact ? "stretch" : "center", gap: 8 }}>
        {rows ? (
          <View style={{ flexDirection: "row", alignItems: "center", gap: 6, flexShrink: 1 }}>
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ disabled: deleteOff }}
              accessibilityHint={canDelete ? undefined : t("deleteUnavailableCli")}
              hitSlop={6}
              disabled={deleteOff}
              onPress={() => {
                disarm();
                setDeleting(true);
              }}
              style={{ paddingVertical: 6, opacity: deleteOff ? 0.45 : 1 }}
            >
              <Text style={{ color: c.statusDanger, fontSize: sm(theme), fontWeight: "600" }}>{t("deleteOpen")}</Text>
            </Pressable>
            {canDelete ? null : <Text style={{ flexShrink: 1, color: c.foregroundMuted, fontSize: sm(theme) }}>{t("deleteUnavailableCli")}</Text>}
          </View>
        ) : null}
        <Text style={{ flex: layout.compact ? undefined : 1, textAlign: layout.compact ? "left" : "right", color: c.foregroundMuted, fontSize: sm(theme) }}>{why ?? ""}</Text>
        {primary(why, !rows || phase === "running")}
      </View>
    );
  }

  if (!body && !rows) {
    body = (
      <View>
        {rescanned ? muted(t("rescanned"), "RefreshCw", c.statusWarning) : null}
        {muted(t("reading"), "LoaderCircle")}
      </View>
    );
  } else if (!body && rows && rows.length === 0) {
    body = muted(t("nothingShown"), "EyeOff");
  } else if (!body && rows) {
    const resultOf = new Map(results.map((r) => [r.key, r]));
    const archivedKeys = layout.platform === "web" ? (isMacWeb() ? "⌘Y" : "Ctrl+Y") : null;
    const wsInLast = lastSteps.some((s) => s.kind === "workspace");
    const busy = phase === "running" || phase === "result";
    // After a delete, rows it did not touch show unchecked: their archive checks did not run.
    const afterDelete = phase === "result" && lastAction === "delete";
    body = (
      <View>
        {rescanned && phase !== "result" ? muted(t("rescanned"), "RefreshCw", c.statusWarning) : null}
        {rows.map((row, i) => {
          const result = resultOf.get(row.key);
          if (result) {
            const action =
              (result.status === "blocked" || result.status === "failed") && wsInLast && phase === "result" && sessionsOnly.length > 0 ? (
                <View>
                  {textButton(
                    sessionsArmed && sessionsConfirm ? confirmLabel(t, sessionsConfirm) : t("sessionsOnly"),
                    pressSessionsOnly,
                    sessionsArmed ? c.statusDanger : c.foreground,
                  )}
                  {liveWhy ? <Text style={{ color: c.foregroundMuted, fontSize: sm(theme) }}>{liveWhy}</Text> : null}
                </View>
              ) : undefined;
            return <ResultRow key={row.key} theme={theme} t={t} row={row} result={result} first={i === 0} archivedKeys={archivedKeys} action={action} />;
          }
          return (
            <CheckRow
              key={row.key}
              theme={theme}
              t={t}
              row={row}
              check={(!afterDelete && checks.get(row.key)) || { checked: false, locked: null }}
              disabled={busy}
              draft={draft}
              first={i === 0}
              onToggle={toggle}
            />
          );
        })}
      </View>
    );
  }

  return (
    // The chat draws the frame: no card border or fill here, one top line to set it apart from the chat.
    <View style={{ marginTop: 16, marginBottom: 6, marginHorizontal: layout.compact ? 12 : 8, paddingTop: 10, borderTopWidth: 1, borderTopColor: c.border }}>
      {header}
      <Announce text={armed && confirm ? confirmLabel(t, confirm) : sessionsArmed && sessionsConfirm ? confirmLabel(t, sessionsConfirm) : phase === "result" ? resultLine : (head?.text ?? "")} />
      {head && phase !== "result" && !deleting ? (
        <View style={{ flexDirection: "row", alignItems: "flex-start", gap: 6, paddingBottom: 6 }}>
          <View style={{ paddingTop: 2 }}>
            <Icon name={head.icon} size={14} color={head.color} />
          </View>
          <Text style={{ flex: 1, color: head.color, fontSize: sm(theme), lineHeight: sm(theme) + 5 }}>{head.text}</Text>
        </View>
      ) : null}
      {body}
      {footer ? <View style={{ borderTopWidth: 1, borderTopColor: c.border, paddingTop: 10, gap: 6 }}>{footer}</View> : null}
    </View>
  );
}

function confirmLabel(t: T, confirm: NonNullable<ReturnType<typeof needsConfirm>>) {
  return confirm.key === "archiveConfirm" ? t("archiveConfirm", { count: confirm.count }) : t(confirm.key);
}
