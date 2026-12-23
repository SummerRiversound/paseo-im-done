import { defineSettings } from "@getpaseo/plugin";
import { z } from "zod";

export const prefSettings = defineSettings({
  id: "prefs",
  scope: "host",
  version: 1,
  // Fields added later carry defaults, so documents saved by older versions still load.
  schema: z.object({
    /** Read this session's last turn (sentence rules and AI) and show the verdict at the top of the card. */
    judgeThisSession: z.boolean().default(true),
  }),
});
