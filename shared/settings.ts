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
    /** Which rows the card lists. A hidden row is still archived along with the row that contains it. */
    show: z
      .object({
        thisSession: z.boolean().default(true),
        subagents: z.boolean().default(true),
        siblings: z.boolean().default(true),
        workspace: z.boolean().default(true),
      })
      .default({ thisSession: true, subagents: true, siblings: true, workspace: true }),
  }),
});
