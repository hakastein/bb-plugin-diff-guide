import { createContext, memo, useContext, type ReactNode, type RefObject } from "react";
import { useScroller } from "../components/page-scroller";
import type { ReadingPlan } from "../state/reading-plan";
import type { DiffMatch } from "./diff-search";
import { DiffFindBar } from "./diff-find-bar";
import { useSearchHighlights } from "./search-highlights";
import { useSectionRegistry } from "./section-registry";
import { useDiffSearch, type DiffSearchState } from "./use-diff-search";
import { useSearchShortcuts } from "./use-search-shortcuts";

const EMPTY_MATCHES: readonly DiffMatch[] = [];
const FilesSearchContext = createContext<DiffSearchState | null>(null);

interface FilesSearchProviderProps {
  plan: ReadingPlan;
  openedFolds: ReadonlyMap<string, ReadonlySet<number>>;
  lastFile: RefObject<string | null>;
  screenRef: RefObject<HTMLDivElement | null>;
  onJumpToMatch(match: DiffMatch): void;
  children: ReactNode;
}

export const FilesSearchProvider = memo(function FilesSearchProvider({
  plan,
  openedFolds,
  lastFile,
  screenRef,
  onJumpToMatch,
  children,
}: FilesSearchProviderProps) {
  const search = useDiffSearch({ plan, openedFolds, lastFile, screenRef, onJumpToMatch });

  useSearchShortcuts({
    screenRef,
    isOpen: search.isOpen,
    onOpen: search.open,
    onClose: search.close,
    onStep: search.step,
  });

  return <FilesSearchContext value={search}>{children}</FilesSearchContext>;
});

export function FilesFindBar() {
  const search = useContext(FilesSearchContext);
  if (search === null || !search.isOpen) return null;
  return (
    <DiffFindBar
      query={search.query}
      onQueryChange={search.setQuery}
      activeIndex={search.activeIndex}
      matchCount={search.matches.length}
      isLoading={search.isLoading}
      onStep={search.step}
      onClose={search.close}
      inputRef={search.inputRef}
    />
  );
}

export function FilesSearchHighlights() {
  const search = useContext(FilesSearchContext);
  const scroller = useScroller();
  const registry = useSectionRegistry();
  useSearchHighlights(
    scroller,
    registry,
    search?.isOpen ?? false,
    search?.matches ?? EMPTY_MATCHES,
    search?.activeMatch ?? null,
  );
  return null;
}
