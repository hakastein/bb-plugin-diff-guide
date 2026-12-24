import { FULL_CONTEXT, PLAIN_DIFF } from "./diff-format";
import { formatVersion } from "./file-version";
import type { Git } from "./git";
import { orReject, type Repository } from "./repository";

const DIFF_FORMAT = [...PLAIN_DIFF, "--submodule=short", "--find-renames", "--src-prefix=a/", "--dst-prefix=b/"];

export interface WorktreePatch {
  patch: string;
  /** Versions of the changed files by path. */
  versions: ReadonlyMap<string, string>;
}

/** A worktree and the commit where it forked from its base. */
export class Worktree {
  private constructor(
    private readonly git: Git,
    private readonly index: Git,
    private readonly base: string,
    private readonly forkPoint: string,
  ) {}

  /** `index` holds the files as they are now. */
  static async open(repository: Repository, index: Git, base: string, signal?: AbortSignal): Promise<Worktree> {
    return new Worktree(repository.git, index, base, await findForkPoint(repository, base, signal));
  }

  /** Commits since the fork, uncommitted edits and untracked files; every file is there in full. */
  async readFullPatch(): Promise<WorktreePatch> {
    const raw = await this.index`git diff --cached --raw -z --no-abbrev ${DIFF_FORMAT} ${this.forkPoint}`;
    return { patch: await this.diff(FULL_CONTEXT, []), versions: parseVersions(raw.stdout) };
  }

  /** Whether one commit of the base makes the same changes to the changed files, as a squash merge does. */
  async isSquashed(paths: readonly string[]): Promise<boolean> {
    const range = `${this.forkPoint}..${this.base}`;
    const commits = await this.git({
      input: [range, "--", ...paths].join("\n"),
    })`git --literal-pathspecs log --format=${"commit %H"} --patch --unified=3 ${DIFF_FORMAT} --stdin`;
    if (commits.stdout === "") return false;
    const [own] = await listPatchIds(this.git, await this.diff("--unified=3", paths));
    return own !== undefined && (await listPatchIds(this.git, commits.stdout)).includes(own);
  }

  private async diff(context: string, paths: readonly string[]): Promise<string> {
    const { stdout } = await this.index({
      stripFinalNewline: false,
    })`git -c core.quotePath=false --literal-pathspecs diff --cached ${DIFF_FORMAT} ${context} ${this.forkPoint} -- ${paths}`;
    return stdout;
  }
}

/** Reads `:<old mode> <new mode> <old id> <new id> <status>`, then one path, or two for a rename; NUL ends each part. */
function parseVersions(raw: string): Map<string, string> {
  const versions = new Map<string, string>();
  const parts = raw.split("\0").values();
  for (const part of parts) {
    if (part === "") continue;
    const [, , before = "", after = "", status = ""] = part.split(" ");
    const oldPath = parts.next().value ?? "";
    const path = /^[RC]/.test(status) ? (parts.next().value ?? "") : oldPath;
    versions.set(path, formatVersion({ old: before, new: after }));
  }
  return versions;
}

/** One id per commit; the id does not depend on line numbers. */
async function listPatchIds(git: Git, input: string): Promise<string[]> {
  const { stdout } = await git({ input })`git patch-id --stable`;
  return stdout.split("\n").flatMap((line) => line.split(" ")[0] || []);
}

async function findForkPoint({ git, root }: Repository, base: string, signal?: AbortSignal): Promise<string> {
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
