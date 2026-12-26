import { parsePatch } from "diff";
import type { FileEdits, LineEdit } from "../../domain/line-edits";
import type { VersionChange } from "../../domain/version-edits";
import type { Git } from "./git";
import { FULL_CONTEXT, PLAIN_DIFF } from "./diff-format";
import { orReject, type Repository } from "./repository";
import { WorktreeError } from "./worktree-error";

/** The patch of one file has to fit into one answer of the machine. */
const MAX_PATCH_LENGTH = 4_000_000;

/** Git ids of the content on both sides of a diff; the id of a missing side is all zeros. */
interface Contents {
  old: string;
  new: string;
}

export function formatVersion(contents: Contents): string {
  return `${contents.old}..${contents.new}`;
}

/** The version of a file with the old side of one file and the new side of another. */
export function joinVersions(from: string, to: string): string {
  const [before, after] = [parseVersion(from), parseVersion(to)];
  if (before === null || after === null) throw new WorktreeError(`${from} and ${to} are not versions of files`);
  return formatVersion({ old: before.old, new: after.new });
}

function parseVersion(version: string): Contents | null {
  const [, old, own] = /^([0-9a-f]{40,64})\.\.([0-9a-f]{40,64})$/.exec(version) ?? [];
  return old && own ? { old, new: own } : null;
}

/** The patch between both sides of a version, with all lines of the file. */
export async function readVersionPatch(
  { git }: Repository,
  version: string,
  signal?: AbortSignal,
): Promise<{ patch: string }> {
  const contents = parseVersion(version);
  if (contents === null) throw new WorktreeError(`"${version}" is not a version of a file`);
  const patch = await orReject(
    diffContents(git, contents.old, contents.new, FULL_CONTEXT),
    "this version of the file is no longer stored",
    signal,
  );
  if (patch.length > MAX_PATCH_LENGTH) throw new WorktreeError("the file is too large to show");
  return { patch };
}

/** What was edited between versions of files; null when the content of one of them is no longer stored. */
export async function readEdits(
  { git }: Repository,
  changes: readonly VersionChange[],
  signal?: AbortSignal,
): Promise<(FileEdits | null)[]> {
  const answers: (FileEdits | null)[] = [];
  for (const { from, to } of changes) {
    const [before, after] = [parseVersion(from), parseVersion(to)];
    if (before === null || after === null) {
      answers.push(null);
      continue;
    }
    try {
      answers.push({
        old: await listEdits(git, before.old, after.old),
        new: await listEdits(git, before.new, after.new),
      });
    } catch {
      signal?.throwIfAborted();
      answers.push(null);
    }
  }
  return answers;
}

async function listEdits(git: Git, from: string, to: string): Promise<LineEdit[]> {
  if (from === to) return [];
  const [patch] = parsePatch(await diffContents(git, from, to, "--unified=0", "--text"));
  return (patch?.hunks ?? []).map(({ oldStart, oldLines, newStart, newLines }) => ({
    start: oldStart,
    count: oldLines,
    newStart,
    newCount: newLines,
  }));
}

async function diffContents(git: Git, from: string, to: string, ...options: string[]): Promise<string> {
  const ids: string[] = [];
  for (const id of [from, to]) ids.push(/^0+$/.test(id) ? await storeEmptyContent(git) : id);
  const { stdout } = await git({ stripFinalNewline: false })`git diff ${PLAIN_DIFF} ${options} ${ids}`;
  return stdout;
}

async function storeEmptyContent(git: Git): Promise<string> {
  return (await git({ input: "" })`git hash-object -w --stdin`).stdout;
}
