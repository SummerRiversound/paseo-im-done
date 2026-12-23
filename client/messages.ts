import { defineTranslations, useTranslation } from "@getpaseo/plugin/client";
import { de, en, es, fr, ja, ko, ptBR, zhCN, zhTW } from "./locales";

export const messages = defineTranslations({
  resources: { en, ko, ja, "zh-CN": zhCN, "zh-TW": zhTW, es, "pt-BR": ptBR, de, fr },
});

export const useT = () => useTranslation(messages);
export type T = ReturnType<typeof useT>["t"];
