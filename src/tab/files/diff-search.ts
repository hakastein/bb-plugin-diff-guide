import type { DiffMatch } from "../state/diff-search";

export {
  findMatchesInFile,
  isFindNextShortcut,
  isFindShortcut,
  pickInitialMatch,
  stepMatchIndex,
  type DiffMatch,
} from "../state/diff-search";

export function isSameMatch(_a: DiffMatch, _b: DiffMatch): boolean {
  return false;
}

export function isSameMatchLine(_a: DiffMatch, _b: DiffMatch): boolean {
  return false;
}
