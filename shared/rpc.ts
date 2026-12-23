import { defineRpc, defineSubscription } from "@getpaseo/plugin";
import { z } from "zod";
import { AGENT_ID, WORKSPACE_ID } from "./ids.ts";

export const Verdict = z.enum(["done", "waiting_user", "waiting_review", "deferred", "unclear"]);
export type Verdict = z.infer<typeof Verdict>;

/** The client translates `code` with `params`; `text` is an AI reason already in the user's language. */
export const Reason = z.object({
  code: z.string().max(32),
  params: z.record(z.string(), z.union([z.string(), z.number()])).optional(),
  text: z.string().max(200).optional(),
});
export type Reason = z.infer<typeof Reason>;

export const Warning = z.object({
  message: z.string().max(1000),
  code: z.string().optional(),
  plugin: z.object({ id: z.string(), name: z.string() }).optional(),
});
export type Warning = z.infer<typeof Warning>;

// The workspace's stamp names every session in it, about 65 characters each.
const Stamp = z.string().max(20_000);

export const Row = z.object({
  key: z.string(), // "agent:<id>" | "workspace:<id>"
  kind: z.enum(["agent", "workspace"]),
  id: z.string(),
  title: z.string().max(200),
  role: z.enum(["current", "subagent", "sibling", "workspace", "member"]), // member: project-delete guard rows
  parentKey: z.string().optional(),
  state: z.enum(["ready", "blocked", "reading"]),
  checked: z.boolean(),
  running: z.boolean(), // the delete step cannot pick it
  verdict: Verdict.optional(),
  reason: Reason.optional(),
  quote: z.string().max(80).optional(),
  effects: z.array(Reason),
  stamp: Stamp,
});
export type Row = z.infer<typeof Row>;

export const scanSubscription = defineSubscription({
  name: "scan",
  input: z.object({
    agentId: z.string().regex(AGENT_ID),
    workspaceId: z.string().regex(WORKSPACE_ID),
    target: z.enum(["workspace", "project"]),
    timeZone: z.string().max(64),
    locale: z.string().max(16),
    nonce: z.number().int(), // bump to rescan
  }),
  event: z.discriminatedUnion("type", [
    z.object({
      type: z.literal("list"),
      rows: z.array(Row).max(300),
      project: z.object({ id: z.string(), name: z.string(), workspaceCount: z.number().int() }).nullable(),
      canDelete: z.boolean(),
    }),
    z.object({ type: z.literal("row"), row: Row }),
    z.object({ type: z.literal("judged"), failed: z.boolean() }),
  ]),
});

export const Step = z.object({
  key: z.string(),
  kind: z.enum(["agent", "workspace", "project"]),
  id: z.string().min(1),
  role: z.enum(["current", "subagent", "sibling", "workspace", "project"]),
  stamp: Stamp,
});
export type Step = z.infer<typeof Step>;

export const StepResult = z.object({
  key: z.string(),
  // changed: the session moved after the run's own check (a message arrived), so it was left alone.
  status: z.enum(["archived", "deleted", "already", "blocked", "failed", "changed"]),
  warnings: z.array(Warning).optional(),
  error: z.string().max(500).optional(),
});
export type StepResult = z.infer<typeof StepResult>;

export const runRpc = defineRpc({
  name: "run",
  input: z.object({
    action: z.enum(["archive", "delete"]),
    agentId: z.string().regex(AGENT_ID),
    workspaceId: z.string().regex(WORKSPACE_ID),
    steps: z.array(Step).min(1).max(100),
    confirmName: z.string().max(200).optional(),
  }),
  output: z.object({
    outcome: z.enum(["done", "changed", "blocked", "partial"]),
    results: z.array(StepResult),
  }),
});
