import { randomBytes } from "node:crypto";
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import type { BbPluginApi } from "@get-bb/plugin-sdk";
import { GuideDiffs } from "./src/application/guide-diffs";
import { GuideEditor } from "./src/application/guide-editor";
import { GuidePublisher } from "./src/application/guide-publisher";
import { createCli } from "./src/cli/create-cli";
import { GuideSelector } from "./src/cli/guide-selector";
import { WorktreeLocator } from "./src/cli/worktree-locator";
import { connectHost, RemoteDiffReader } from "./src/infrastructure/host/remote-diff-reader";
import { BbThreadMachines } from "./src/infrastructure/bb/thread-machines";
import { openDatabase } from "./src/infrastructure/persistence/database";
import { DrizzleGuideRepository } from "./src/infrastructure/persistence/drizzle-guide-repository";

export default function plugin(bb: BbPluginApi): void {
  const clock = { now: () => new Date() };
  const ids = { next: () => randomBytes(4).toString("hex") };
  const guides = new DrizzleGuideRepository(openDatabase(bb.storage.database(), findMigrations()));
  const diffs = new GuideDiffs(new RemoteDiffReader(connectHost(bb)));

  bb.cli.register(
    createCli({
      guides,
      editor: new GuideEditor(guides, diffs, clock, ids),
      publisher: new GuidePublisher(guides, diffs, clock),
      selector: new GuideSelector(guides),
      locator: new WorktreeLocator(new BbThreadMachines(bb)),
    }),
  );
}

/** `migrations` lies next to this file in the sources and one level up from the built bundle. */
function findMigrations(): string {
  const folders = ["./migrations", "../migrations"].map((path) => fileURLToPath(new URL(path, import.meta.url)));
  const found = folders.find((folder) => existsSync(folder));
  if (found === undefined) throw new Error(`no migrations in ${folders.join(" or ")}`);
  return found;
}
