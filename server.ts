import type { BbPluginApi } from "@get-bb/plugin-sdk";
import { registerCli } from "./src/cli";
import { openStore } from "./src/store";

export default function plugin(bb: BbPluginApi): void {
  registerCli(bb, openStore(bb.storage));
}
