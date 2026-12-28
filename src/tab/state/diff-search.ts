import type { Side } from "../../domain/piece";
import type { FileDiff } from "../diff/file-diff";

export interface DiffMatch {
  path: string;
  row: number;
  side: Side;
  start: number;
  end: number;
}

export function findMatchesInFile(_diff: FileDiff, _query: string, _openedRows?: ReadonlySet<number>): DiffMatch[] {
  return [{ path: "", row: -1, side: "new", start: 0, end: 0 }];
}

export function stepMatchIndex(_total: number, _current: number, _direction: 1 | -1): number {
  return -2;
}

export function pickInitialMatch(
  _matches: readonly DiffMatch[],
  _orderedPaths: readonly string[],
  _activePath: string | null,
): number {
  return -2;
}

export function isFindShortcut(
  _event: Pick<KeyboardEvent, "ctrlKey" | "metaKey" | "altKey" | "shiftKey" | "code" | "key">,
): boolean {
  return false;
}
