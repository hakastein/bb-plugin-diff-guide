import { FILE_HEADERS_ONLY, formatPatch } from "diff";
import { listShownRows, type SelectedCode } from "./code-span";
import type { DiffItem } from "./diff-items";
import { toHunk } from "./diff-rows";
import type { FileDiff } from "./file-diff";
import { getPatchNames } from "./patch-names";

/** The shown ones of the selected lines as a git patch in a Markdown code block; null when there are none. */
export function quoteLines(
  diff: Pick<FileDiff, "file" | "rows" | "text">,
  items: readonly DiffItem[],
  { column, rows, fragment }: SelectedCode,
): string | null {
  const hunks = listShownRows(diff, items, column, rows).map((run) =>
    toHunk(
      run.map((index) => diff.rows[index]!),
      diff.text,
    ),
  );
  if (hunks.length === 0) return null;
  const patch = formatPatch(
    { ...getPatchNames(diff.file), oldHeader: undefined, newHeader: undefined, hunks },
    FILE_HEADERS_ONLY,
  );
  const fence = findFence(patch, 3);
  const block = `${fence}diff\n${patch}${fence}`;
  return fragment === null ? block : `${block}\nВыделено: ${toInlineCode(fragment)}`;
}

function toInlineCode(code: string): string {
  const fence = findFence(code, 1);
  return fence.length === 1 ? `\`${code}\`` : `${fence} ${code} ${fence}`;
}

/** Backticks that the code does not close. */
function findFence(code: string, length: number): string {
  return "`".repeat(Math.max(length, ...[...code.matchAll(/`+/g)].map(([ticks]) => ticks.length + 1)));
}
