import type { PluginSurfaceProps } from "@getpaseo/plugin/client";
import { useSettings } from "@getpaseo/plugin/client";
import { Loading, SettingsAction, SettingsCard, SettingsSection, SettingsSwitch } from "@getpaseo/plugin/client/ui";
import { useState } from "react";
import { Text, View } from "react-native";
import type { Show } from "../shared/plan";
import { prefSettings } from "../shared/settings";
import { useT } from "./messages";

const SHOW_ROWS: { key: keyof Show; label: "showThisSession" | "showSubagents" | "showSiblings" | "showWorkspace" }[] = [
  { key: "thisSession", label: "showThisSession" },
  { key: "subagents", label: "showSubagents" },
  { key: "siblings", label: "showSiblings" },
  { key: "workspace", label: "showWorkspace" },
];

export function PrefsSettings({ theme }: PluginSurfaceProps) {
  const { t } = useT();
  const prefs = useSettings(prefSettings);
  // The switch last pressed, so a save that failed says so there.
  const [pressed, setPressed] = useState<string | null>(null);
  if (prefs.status === "loading") return <Loading />;
  if (prefs.status === "invalid") {
    return (
      <SettingsCard>
        <SettingsAction
          label={t("settingsInvalid")}
          hint={prefs.error}
          error={prefs.saveError}
          actionLabel={t("settingsReset")}
          disabled={prefs.saving}
          onPress={() => void prefs.reset()}
        />
      </SettingsCard>
    );
  }
  if (prefs.status !== "ready") return <Text style={{ color: theme.colors.foreground }}>{t("settingsLoadFailed", { error: prefs.error })}</Text>;
  const v = prefs.values;
  const save = (key: string, next: typeof v) => {
    setPressed(key);
    void prefs.save(next, prefs.revision);
  };
  const errorOf = (key: string) => (pressed === key ? prefs.saveError : undefined);
  return (
    <View style={{ gap: 16 }}>
      <SettingsSection title={t("showTitle")}>
        <SettingsCard>
          {SHOW_ROWS.map(({ key, label }) => (
            <SettingsSwitch
              key={key}
              label={t(label)}
              value={v.show[key]}
              error={errorOf(key)}
              disabled={prefs.saving}
              onValueChange={(on) => save(key, { ...v, show: { ...v.show, [key]: on } })}
            />
          ))}
        </SettingsCard>
        <Text style={{ color: theme.colors.foregroundMuted, fontSize: theme.fontSize?.sm ?? 12, lineHeight: (theme.fontSize?.sm ?? 12) + 5, paddingTop: 8 }}>{t("showHint")}</Text>
      </SettingsSection>
      <SettingsSection title={t("verdictTitle")}>
        <SettingsCard>
          <SettingsSwitch
            label={t("judgeThisSession")}
            hint={t("judgeThisSessionHint")}
            value={v.judgeThisSession}
            error={errorOf("judge")}
            disabled={prefs.saving}
            onValueChange={(judgeThisSession) => save("judge", { ...v, judgeThisSession })}
          />
        </SettingsCard>
      </SettingsSection>
    </View>
  );
}
