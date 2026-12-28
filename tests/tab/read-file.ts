import type { ChangedFile } from "../../src/domain/diff";
import { readPatchLines } from "../../src/infrastructure/git/patch-parser";
import { readFileDiff, type FileDiff } from "../../src/tab/diff/file-diff";
import { changedFile } from "../builders";

export function readFile(rows: readonly string[], changes: Partial<ChangedFile> = {}): FileDiff {
  const count = (sign: string) => rows.filter((row) => row.startsWith(sign)).length;
  const oldCount = count(" ") + count("-");
  const newCount = count(" ") + count("+");
  const patch = [
    `--- ${changes.kind === "added" ? "/dev/null" : "a/a.ts"}`,
    `+++ ${changes.kind === "deleted" ? "/dev/null" : "b/a.ts"}`,
    `@@ -${Math.min(1, oldCount)},${oldCount} +${Math.min(1, newCount)},${newCount} @@`,
    ...rows,
    "",
  ].join("\n");
  return readFileDiff(changedFile("a.ts", { ...readPatchLines(patch), ...changes }), patch, "a.ts@1");
}
