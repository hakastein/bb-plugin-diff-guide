import { mkdir, readdir, rm, stat } from "node:fs/promises";
import { join } from "node:path";

/** How long the content of an uncommitted edit is kept after git last met it. */
const KEPT_FOR = 30 * 24 * 60 * 60 * 1000;

/** Drops git objects that were not used for long. Git renews the time of an object when it writes the same one again. */
export async function dropOldObjects(objects: string, now: Date): Promise<void> {
  await mkdir(objects, { recursive: true });
  for (const entry of await readdir(objects, { recursive: true, withFileTypes: true })) {
    if (!entry.isFile()) continue;
    const path = join(entry.parentPath, entry.name);
    if (now.getTime() - (await stat(path)).mtimeMs > KEPT_FOR) await rm(path, { force: true });
  }
}
