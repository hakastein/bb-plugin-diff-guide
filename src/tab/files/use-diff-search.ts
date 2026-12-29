import { useCallback, useEffect, useMemo, useRef, useState, type RefObject } from "react";
import { flushSync } from "react-dom";
import { hasChangedLines } from "../../domain/diff";
import type { ReadingPlan } from "../state/reading-plan";
import { getCachedDiff } from "../state/use-file-diff";
import { findMatchesInFile, isSameMatch, pickInitialMatch, stepMatchIndex, type DiffMatch } from "./diff-search";
import { fileKey, resolveFilePath } from "./file-window";
import { usePreloadDiffs } from "./use-preload-diffs";

const EMPTY_MATCHES: readonly DiffMatch[] = [];

export interface DiffSearchInput {
  plan: ReadingPlan;
  openedFolds: ReadonlyMap<string, ReadonlySet<number>>;
  lastFile: RefObject<string | null>;
  screenRef: RefObject<HTMLDivElement | null>;
  onJumpToMatch(match: DiffMatch): void;
}

export interface DiffSearchState {
  isOpen: boolean;
  query: string;
  matches: readonly DiffMatch[];
  activeMatch: DiffMatch | null;
  activeIndex: number;
  isLoading: boolean;
  inputRef: RefObject<HTMLInputElement | null>;
  setQuery(query: string): void;
  step(direction: 1 | -1): void;
  open(seed: string | null): void;
  close(): void;
}

export function useDiffSearch({
  plan,
  openedFolds,
  lastFile,
  screenRef,
  onJumpToMatch,
}: DiffSearchInput): DiffSearchState {
  const [isOpen, setIsOpen] = useState(false);
  const [query, setQueryState] = useState("");
  const [activeMatch, setActiveMatch] = useState<DiffMatch | null>(null);
  const [jumpRequest, setJumpRequest] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  const onJumpToMatchRef = useRef(onJumpToMatch);
  onJumpToMatchRef.current = onJumpToMatch;

  const hasQuery = query.length > 0;
  const { isLoading, loadedRevision } = usePreloadDiffs(isOpen, hasQuery, plan.guide.id, plan.files);
  const orderedPaths = useMemo(() => plan.files.map(({ file }) => file.path), [plan.files]);

  const matches = useMemo((): readonly DiffMatch[] => {
    if (!isOpen || query.length === 0) return EMPTY_MATCHES;
    const found: DiffMatch[] = [];
    for (const { file } of plan.files) {
      if (!hasChangedLines(file)) continue;
      const diff = getCachedDiff(plan.guide.id, file);
      if (diff === undefined) continue;
      found.push(...findMatchesInFile(diff, query, openedFolds.get(fileKey(file))));
    }
    return found;
  }, [isOpen, query, plan.guide.id, plan.files, openedFolds, loadedRevision]);

  const activeIndex = activeMatch === null ? -1 : matches.findIndex((item) => isSameMatch(item, activeMatch));
  const resolvedActiveMatch = activeIndex >= 0 ? matches[activeIndex]! : null;

  useEffect(() => {
    if (!isOpen || query.length === 0 || jumpRequest === 0 || matches.length === 0) return;
    setJumpRequest(0);
    const currentPath = resolveFilePath(plan.files, lastFile.current);
    const nextIndex = pickInitialMatch(matches, orderedPaths, currentPath);
    const match = matches[nextIndex] ?? null;
    setActiveMatch(match);
    if (match !== null) onJumpToMatchRef.current(match);
  }, [isOpen, query, jumpRequest, matches, orderedPaths, plan.files, lastFile]);

  const setQuery = useCallback((nextQuery: string) => {
    setQueryState(nextQuery);
    setActiveMatch(null);
    setJumpRequest((count) => (nextQuery.length > 0 ? count + 1 : 0));
  }, []);

  const step = useCallback(
    (direction: 1 | -1) => {
      if (matches.length === 0) return;
      setJumpRequest(0);
      const currentPath = resolveFilePath(plan.files, lastFile.current);
      const nextIndex =
        activeIndex === -1 && direction === 1
          ? pickInitialMatch(matches, orderedPaths, currentPath)
          : stepMatchIndex(matches.length, activeIndex, direction);
      const match = matches[nextIndex] ?? null;
      setActiveMatch(match);
      if (match !== null) onJumpToMatchRef.current(match);
    },
    [matches, activeIndex, orderedPaths, plan.files, lastFile],
  );

  const open = useCallback(
    (seed: string | null) => {
      if (plan.files.length === 0) return;
      flushSync(() => {
        if (seed !== null) {
          setQueryState(seed);
          setActiveMatch(null);
          setJumpRequest((count) => count + 1);
        } else if (!isOpen && hasQuery) {
          setJumpRequest((count) => count + 1);
        }
        setIsOpen(true);
      });
      inputRef.current?.focus({ preventScroll: true });
      inputRef.current?.select();
    },
    [plan.files.length, isOpen, hasQuery],
  );

  const close = useCallback(() => {
    setIsOpen(false);
    setActiveMatch(null);
    setJumpRequest(0);
    screenRef.current?.focus({ preventScroll: true });
  }, [screenRef]);

  return useMemo(
    () => ({
      isOpen,
      query,
      matches,
      activeMatch: resolvedActiveMatch,
      activeIndex,
      isLoading,
      inputRef,
      setQuery,
      step,
      open,
      close,
    }),
    [isOpen, query, matches, resolvedActiveMatch, activeIndex, isLoading, setQuery, step, open, close],
  );
}
