import { join } from "node:path";
import { experimental_defineHostEntry } from "@get-bb/plugin-sdk/host";
import { readEdits, readVersionPatch } from "./src/infrastructure/git/file-version";
import { dropOldObjects } from "./src/infrastructure/git/object-directory";
import { openRepository } from "./src/infrastructure/git/repository";
import { readWorktreeDiff } from "./src/infrastructure/git/worktree-diff-reader";
import { WorktreeError } from "./src/infrastructure/git/worktree-error";
import { hostContract } from "./src/infrastructure/host/contract";

interface HostContext {
  signal: AbortSignal;
  experimental_paths: { dataDir: string };
}

export default experimental_defineHostEntry({
  contract: hostContract,
  handlers: {
    readDiff: ({ worktree, base, moves }, context) =>
      orFailure(async () =>
        readWorktreeDiff({ path: worktree, base, moves }, await openObjects(context), context.signal),
      ),
    readPatch: ({ worktree, version }, context) =>
      orFailure(async () => {
        const repository = await openRepository(worktree, await openObjects(context), context.signal);
        return readVersionPatch(repository, version, context.signal);
      }),
    readEdits: ({ worktree, changes }, context) =>
      orFailure(async () => {
        const repository = await openRepository(worktree, await openObjects(context), context.signal);
        return { edits: await readEdits(repository, changes, context.signal) };
      }),
  },
});

let cleaning: Promise<void> | undefined;

/** The directory with contents of uncommitted edits; cleaned once in the life of the process. */
async function openObjects({ experimental_paths: { dataDir } }: HostContext): Promise<string> {
  const objects = join(dataDir, "objects");
  await (cleaning ??= dropOldObjects(objects, new Date()));
  return objects;
}

async function orFailure<T>(run: () => Promise<T>): Promise<T | { failure: string }> {
  try {
    return await run();
  } catch (error) {
    if (error instanceof WorktreeError) return { failure: error.message };
    throw error;
  }
}
