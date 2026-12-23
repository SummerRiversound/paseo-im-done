import { useSettings } from "@getpaseo/plugin/client";
import { Loading, SettingsCard, SettingsSection, SettingsSwitch } from "@getpaseo/plugin/client/ui";
import { Text } from "react-native";
import { prefSettings } from "../shared/settings";
import { useT } from "./messages";

export function PrefsSettings() {
  const { t } = useT();
  const prefs = useSettings(prefSettings);
  if (prefs.status === "loading") return <Loading />;
  if (prefs.status !== "ready") return <Text>{t("settingsLoadFailed", { error: prefs.error })}</Text>;
  return (
    <SettingsSection title={t("settingsTitle")}>
      <SettingsCard>
        <SettingsSwitch
          label={t("judgeThisSession")}
          hint={t("judgeThisSessionHint")}
          value={prefs.values.judgeThisSession}
          error={prefs.saveError}
          disabled={prefs.saving}
          onValueChange={(judgeThisSession) => void prefs.save({ ...prefs.values, judgeThisSession }, prefs.revision)}
        />
      </SettingsCard>
    </SettingsSection>
  );
}
