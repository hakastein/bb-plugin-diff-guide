import { diffWordsWithSpace } from "diff";
import type { Side } from "../../domain/piece";

/** Characters of a line; `to` is the first one after them. */
export interface TextRange {
  from: number;
  to: number;
}

/** Above this share of changed characters a line is rewritten as a whole and needs no marks inside it. */
const REWRITTEN_SHARE = 0.45;
const MAX_LINE_LENGTH = 1000;

export function markWords(text: Record<Side, string>): Record<Side, TextRange[]> {
  const marks: Record<Side, TextRange[]> = { old: [], new: [] };
  if (Math.max(text.old.length, text.new.length) > MAX_LINE_LENGTH) return marks;
  const at = { old: 0, new: 0 };
  for (const { value, added, removed } of diffWordsWithSpace(text.old, text.new)) {
    if (!added) at.old += value.length;
    if (!removed) at.new += value.length;
    const side = added ? "new" : removed ? "old" : null;
    if (side === null) continue;
    const from = at[side] - value.length;
    const last = marks[side].at(-1);
    // A lone space between two changed words is marked with them.
    if (last && from - last.to <= 1) last.to = at[side];
    else marks[side].push({ from, to: at[side] });
  }
  for (const side of ["old", "new"] as const) {
    const changed = marks[side].reduce((sum, { from, to }) => sum + to - from, 0);
    if (changed > text[side].trim().length * REWRITTEN_SHARE) marks[side] = [];
  }
  return marks;
}
