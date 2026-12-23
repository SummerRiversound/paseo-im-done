import type { PluginServerContext } from "@getpaseo/plugin/server";
import { serveRun } from "./server/run";
import { serveScan } from "./server/scan";
import { runRpc, scanSubscription } from "./shared/rpc";
import { prefSettings } from "./shared/settings";

export default function contribute(server: PluginServerContext) {
  const prefs = server.registerSettings(prefSettings);
  server.handle(scanSubscription, (input, ctx) => serveScan(input, ctx, prefs));
  server.handle(runRpc, serveRun);
  return () => {};
}
