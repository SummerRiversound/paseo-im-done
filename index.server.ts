import type { PluginServerContext } from "@getpaseo/plugin/server";
import { serveRun } from "./server/run";
import { serveScan } from "./server/scan";
import { runRpc, scanSubscription } from "./shared/rpc";

export default function contribute(server: PluginServerContext) {
  server.handle(scanSubscription, serveScan);
  server.handle(runRpc, serveRun);
  return () => {};
}
