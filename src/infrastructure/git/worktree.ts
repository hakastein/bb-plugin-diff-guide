import { resolve } from "node:path";
import { openGit, type Git } from "./git";
import { withTemporaryIndex } from "./temporary-index";
import { WorktreeError } from "./worktree-error";

const DIFF_FORMAT = [
  "--no-color",
  "--no-ext-diff",
  "--no-textconv",
  "--submodule=short",
  "--find-renames",
  "--src-prefix=a/",
  "--dst-prefix=b/",
];
/** The whole file, so that its lines can be counted. */
const FULL_CONTEXT = "--unified=1000000000";

/** A worktree and the commit where it forked from its base. */
export class Worktree {
  private constructor(
    readonly root: string,
    private readonly git: Git,
    private readonly base: string,
    private readonly forkPoint: string,
  ) {}

  static async open(path: string, base: string, signal?: AbortSignal): Promise<Worktree> {
    const root = await findRoot(path, signal);
    const git = openGit(root, signal);
    return new Worktree(root, git, base, await findForkPoint(git, root, base, signal));
  }

  /**
   * The patch with commits since the fork, uncommitted edits and untracked files; every file is there in full.
   * `paths` narrow it down to some of the files.
   */
  readFullPatch(paths: readonly string[] = []): Promise<string> {
    return this.readPatch(FULL_CONTEXT, paths);
  }

  /** Whether one commit of the base makes the same changes to the changed files, as a squash merge does. */
  async isSquashed(paths: readonly string[]): Promise<boolean> {
    const range = `${this.forkPoint}..${this.base}`;
    const commits = await this.git({
      input: [range, "--", ...paths].join("\n"),
    })`git --literal-pathspecs log --format=${"commit %H"} --patch --unified=3 ${DIFF_FORMAT} --stdin`;
    if (commits.stdout === "") return false;
    const [own] = await this.listPatchIds(await this.readPatch("--unified=3", paths));
    return own !== undefined && (await this.listPatchIds(commits.stdout)).includes(own);
  }

  private readPatch(context: string, paths: readonly string[]): Promise<string> {
    return withTemporaryIndex(this.git, this.root, async (index) => {
      const { stdout } = await index({
        stripFinalNewline: false,
      })`git -c core.quotePath=false --literal-pathspecs diff ${DIFF_FORMAT} ${context} ${this.forkPoint} -- ${paths}`;
      return stdout;
    });
  }

  /** One id per commit; the id does not depend on line numbers. */
  private async listPatchIds(input: string): Promise<string[]> {
    const { stdout } = await this.git({ input })`git patch-id --stable`;
    return stdout.split("\n").flatMap((line) => line.split(" ")[0] || []);
  }
}

async function findRoot(path: string, signal?: AbortSignal): Promise<string> {
  const result = await orReject(
    openGit(path, signal)`git rev-parse --show-toplevel`,
    `${path} is not a git worktree`,
    signal,
  );
  return resolve(result.stdout);
}

async function findForkPoint(git: Git, root: string, base: string, signal?: AbortSignal): Promise<string> {
  await orReject(
    git`git rev-parse --verify --quiet --end-of-options ${`${base}^{commit}`}`,
    `base "${base}" is not a commit in ${root}`,
    signal,
  );
  const result = await orReject(
    git`git merge-base ${base} HEAD`,
    `"${base}" and HEAD of ${root} have no common commit`,
    signal,
  );
  return result.stdout;
}

async function orReject<T>(result: PromiseLike<T>, message: string, signal?: AbortSignal): Promise<T> {
  try {
    return await result;
  } catch (error) {
    signal?.throwIfAborted();
    throw new WorktreeError(message, { cause: error });
  }
}
