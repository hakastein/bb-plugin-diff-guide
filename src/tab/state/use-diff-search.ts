import { useCallback, useEffect, useMemo, useRef, useState, type RefObject } from "react";
import { flushSync } from "react-dom";
import { experimental_useTabVisible as useTabVisible, useRpc } from "@get-bb/plugin-sdk/app";
import { hasChangedLines } from "../../domain/diff";
import type { tabContract } from "../../rpc/contract";
import {
  findMatchesInFile,
  isFindNextShortcut,
  isFindShortcut,
  pickInitialMatch,
  stepMatchIndex,
  type DiffMatch,
} from "./diff-search";
import { fileKey } from "./file-stream";
import type { PlannedFile, ReadingPlan } from "./reading-plan";
import { getCachedDiff, loadFileDiff } from "./use-file-diff";

const SEARCH_LOAD_CONCURRENCY = 4;
const MAX_FIND_SEED_LENGTH = 120;
const EMPTY_MATCHES: readonly DiffMatch[] = [];

export interface DiffSearchInput {
  plan: ReadingPlan;
  openedFolds: ReadonlyMap<string, ReadonlySet<number>>;
  currentPath: string | null;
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
  close(): void;
}

export function useDiffSearch({
  plan,
  openedFolds,
  currentPath,
  screenRef,
  onJumpToMatch,
}: DiffSearchInput): DiffSearchState {
  const isVisible = useTabVisible();
  const [isOpen, setIsOpen] = useState(false);
  const [query, setQueryState] = useState("");
  const [activeMatch, setActiveMatch] = useState<DiffMatch | null>(null);
  const [jumpRequest, setJumpRequest] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  const currentPathRef = useRef(currentPath);
  currentPathRef.current = currentPath;
  const onJumpToMatchRef = useRef(onJumpToMatch);
  onJumpToMatchRef.current = onJumpToMatch;

  const { isLoading, loadedRevision } = usePreloadDiffs(isOpen, plan.guide.id, plan.files);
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
    const nextIndex = pickInitialMatch(matches, orderedPaths, currentPathRef.current);
    const match = matches[nextIndex] ?? null;
    setActiveMatch(match);
    if (match !== null) onJumpToMatchRef.current(match);
  }, [isOpen, query, jumpRequest, matches, orderedPaths]);

  const setQuery = useCallback((nextQuery: string) => {
    setQueryState(nextQuery);
    setActiveMatch(null);
    setJumpRequest((count) => (nextQuery.length > 0 ? count + 1 : 0));
  }, []);

  const step = useCallback(
    (direction: 1 | -1) => {
      if (matches.length === 0) return;
      setJumpRequest(0);
      const nextIndex =
        activeIndex === -1 && direction === 1
          ? pickInitialMatch(matches, orderedPaths, currentPathRef.current)
          : stepMatchIndex(matches.length, activeIndex, direction);
      const match = matches[nextIndex] ?? null;
      setActiveMatch(match);
      if (match !== null) onJumpToMatchRef.current(match);
    },
    [matches, activeIndex, orderedPaths],
  );

  const hasQuery = query.length > 0;

  const open = useCallback(() => {
    if (plan.files.length === 0) return;
    const seed = readFindSeed(screenRef.current);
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
  }, [plan.files.length, screenRef, isOpen, hasQuery]);

  const close = useCallback(() => {
    setIsOpen(false);
    setActiveMatch(null);
    setJumpRequest(0);
    screenRef.current?.focus({ preventScroll: true });
  }, [screenRef]);

  // Listen on `[data-diff-guide]` so Ctrl+F still works right after clicking the Файлы tab button in Header.
  useEffect(() => {
    const element = screenRef.current;
    if (!isVisible || element === null) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.isComposing) return;
      if (isFindShortcut(event)) {
        consumeKey(event);
        open();
        return;
      }
      if (!isOpen) return;
      if (event.key === "Escape") {
        consumeKey(event);
        close();
        return;
      }
      if (isFindNextShortcut(event)) {
        consumeKey(event);
        step(event.shiftKey ? -1 : 1);
      }
    };
    element.addEventListener("keydown", onKeyDown);
    return () => element.removeEventListener("keydown", onKeyDown);
  }, [isVisible, screenRef, isOpen, open, close, step]);

  return {
    isOpen,
    query,
    matches,
    activeMatch: resolvedActiveMatch,
    activeIndex,
    isLoading,
    inputRef,
    setQuery,
    step,
    close,
  };
}

function usePreloadDiffs(
  isOpen: boolean,
  guideId: string,
  files: readonly PlannedFile[],
): { isLoading: boolean; loadedRevision: number } {
  const rpc = useRpc<typeof tabContract>();
  const [isLoading, setIsLoading] = useState(false);
  const [loadedRevision, setLoadedRevision] = useState(0);

  useEffect(() => {
    if (!isOpen) {
      setIsLoading(false);
      return;
    }
    const unloaded = files
      .map(({ file }) => file)
      .filter((file) => hasChangedLines(file) && getCachedDiff(guideId, file) === undefined);
    if (unloaded.length === 0) {
      setIsLoading(false);
      return;
    }
    let cancelled = false;
    let nextIndex = 0;
    setIsLoading(true);
    const worker = async () => {
      while (!cancelled) {
        const file = unloaded[nextIndex++];
        if (file === undefined) return;
        try {
          await loadFileDiff(rpc, guideId, file);
          if (!cancelled) setLoadedRevision((count) => count + 1);
        } catch {
          // Skip unreadable patches so the rest of the branch remains searchable.
        }
      }
    };
    const workers = Array.from({ length: Math.min(SEARCH_LOAD_CONCURRENCY, unloaded.length) }, worker);
    void Promise.all(workers).then(() => {
      if (!cancelled) setIsLoading(false);
    });
    return () => {
      cancelled = true;
    };
  }, [isOpen, rpc, guideId, files]);

  return { isLoading, loadedRevision };
}

function consumeKey(event: KeyboardEvent): void {
  event.preventDefault();
  event.stopPropagation();
}

function isSameMatch(a: DiffMatch, b: DiffMatch): boolean {
  return a.path === b.path && a.row === b.row && a.side === b.side && a.start === b.start && a.end === b.end;
}

function readFindSeed(container: HTMLElement | null): string | null {
  if (container === null) return null;
  if (document.activeElement instanceof Element && document.activeElement.closest('[role="search"]')) return null;
  const selection = document.getSelection();
  if (!selection || selection.isCollapsed || selection.rangeCount === 0) return null;
  const range = selection.getRangeAt(0);
  if (!container.contains(range.commonAncestorContainer)) return null;
  const text = selection.toString();
  if (text.length === 0 || text.length > MAX_FIND_SEED_LENGTH || /[\r\n]/.test(text)) return null;
  return text;
}
