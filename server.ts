import { randomBytes } from "node:crypto";
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import type { BbPluginApi } from "@get-bb/plugin-sdk";
import { CodeReader } from "./src/application/code-reader";
import { GuideEditor } from "./src/application/guide-editor";
import { GuidePublisher } from "./src/application/guide-publisher";
import { GuideReader } from "./src/application/guide-reader";
import { createCli } from "./src/cli/create-cli";
import { GuideSelector } from "./src/cli/guide-selector";
import { WorktreeLocator } from "./src/cli/worktree-locator";
import { connectHost, RemoteDiffReader } from "./src/infrastructure/host/remote-diff-reader";
import { RealtimeNotifier } from "./src/infrastructure/bb/realtime-notifier";
import { ThreadPanel } from "./src/infrastructure/bb/thread-panel";
import { BbThreadMachines } from "./src/infrastructure/bb/thread-machines";
import { openDatabase } from "./src/infrastructure/persistence/database";
import { DrizzleGuideRepository } from "./src/infrastructure/persistence/drizzle-guide-repository";
import { DrizzleReadMarkRepository } from "./src/infrastructure/persistence/drizzle-read-mark-repository";
import { registerRpc } from "./src/rpc/register-rpc";

export default function plugin(bb: BbPluginApi): void {
  const clock = { now: () => new Date() };
  const ids = { next: () => randomBytes(4).toString("hex") };
  const db = openDatabase(bb.storage.database(), findMigrations());
  const guides = new DrizzleGuideRepository(db);
  const worktrees = new RemoteDiffReader(connectHost(bb));
  const code = new CodeReader(worktrees, worktrees);
  const marks = new DrizzleReadMarkRepository(db);
  const reader = new GuideReader(guides, code, worktrees, marks);

  bb.cli.register(
    createCli({
      guides,
      editor: new GuideEditor(guides, code, clock, ids),
      publisher: new GuidePublisher(guides, code, clock, new RealtimeNotifier(bb)),
      reader,
      panel: new ThreadPanel(bb),
      selector: new GuideSelector(guides),
      locator: new WorktreeLocator(new BbThreadMachines(bb)),
    }),
  );
  registerRpc(bb, reader);
}

/** `migrations` lies next to this file in the sources and one level up from the built bundle. */
function findMigrations(): string {
  const folders = ["./migrations", "../migrations"].map((path) => fileURLToPath(new URL(path, import.meta.url)));
  const found = folders.find((folder) => existsSync(folder));
  if (found === undefined) throw new Error(`no migrations in ${folders.join(" or ")}`);
  return found;
}
