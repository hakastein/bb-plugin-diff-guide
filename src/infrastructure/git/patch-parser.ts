import { createHash } from "node:crypto";
import { parsePatch, type StructuredPatch } from "diff";
import type { ChangedFile } from "../../domain/diff";

/** Reads a `git diff` made with full context, `a/` and `b/` prefixes. */
export function parseFullPatch(patch: string): ChangedFile[] {
  return parsePatch(patch)
    .filter((file) => file.isGit)
    .map((file) => ({ ...readHeader(file), version: hashLines(file), ...readLines(file) }));
}

function hashLines({ hunks }: StructuredPatch): string {
  const lines = hunks.flatMap((hunk) => hunk.lines);
  return createHash("sha1").update(lines.join("\n")).digest("hex");
}

function readHeader(patch: StructuredPatch): Pick<ChangedFile, "path" | "oldPath" | "kind" | "binary"> {
  const oldPath = patch.oldFileName?.replace(/^a\//, "") ?? "";
  const newPath = patch.newFileName?.replace(/^b\//, "") ?? "";
  return {
    path: patch.isDelete ? oldPath : newPath,
    oldPath: patch.isRename ? oldPath : null,
    kind: readKind(patch),
    binary: patch.isBinary ?? false,
  };
}

function readKind(patch: StructuredPatch): ChangedFile["kind"] {
  if (patch.isCreate) return "added";
  if (patch.isDelete) return "deleted";
  return patch.isRename ? "renamed" : "modified";
}

function readLines(patch: StructuredPatch): Pick<ChangedFile, "oldLines" | "newLines" | "added" | "removed"> {
  const added: ChangedFile["added"] = [];
  const removed: ChangedFile["removed"] = [];
  let oldLine = 0;
  let newLine = 0;
  for (const line of patch.hunks.flatMap((hunk) => hunk.lines)) {
    const last = { added: added.at(-1), removed: removed.at(-1) };
    switch (line[0]) {
      case "+":
        newLine++;
        if (last.added?.to === newLine - 1) last.added.to = newLine;
        else added.push({ from: newLine, to: newLine });
        break;
      case "-":
        oldLine++;
        if (last.removed?.to === oldLine - 1 && last.removed.after === newLine) last.removed.to = oldLine;
        else removed.push({ from: oldLine, to: oldLine, after: newLine });
        break;
      case " ":
        oldLine++;
        newLine++;
        break;
    }
  }
  return { oldLines: oldLine, newLines: newLine, added, removed };
}
