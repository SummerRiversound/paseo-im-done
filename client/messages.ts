import { defineTranslations, useTranslation } from "@getpaseo/plugin/client";
import { en, ko } from "./locales";

export const messages = defineTranslations({ resources: { en, ko } });

export const useT = () => useTranslation(messages);
export type T = ReturnType<typeof useT>["t"];
