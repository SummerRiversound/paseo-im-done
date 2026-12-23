import assert from "node:assert/strict";
import { test } from "node:test";
import * as locales from "../client/locales.ts";

const holes = (text: string) => (text.match(/\{\{\w+\}\}/g) ?? []).sort();

test("every language has every key, with the same placeholders and no empty text", () => {
  const { en } = locales;
  assert.deepEqual(Object.keys(locales).sort(), ["de", "en", "es", "fr", "ja", "ko", "ptBR", "zhCN", "zhTW"]);
  for (const [name, words] of Object.entries(locales)) {
    assert.deepEqual(Object.keys(words).sort(), Object.keys(en).sort(), name);
    for (const [key, text] of Object.entries(words)) {
      assert.ok(text.trim(), `${name}.${key}`);
      assert.deepEqual(holes(text), holes(en[key as keyof typeof en]), `${name}.${key}`);
    }
  }
});
