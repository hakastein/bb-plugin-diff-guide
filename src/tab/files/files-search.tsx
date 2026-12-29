import { memo, type RefObject } from "react";
import type { ReadingPlan } from "../state/reading-plan";
import type { DiffMatch } from "./diff-search";
import { DiffFindBar } from "./diff-find-bar";
import { useSearchHighlights } from "./search-highlights";
import type { SectionRegistry } from "./section-registry";
import { useDiffSearch } from "./use-diff-search";
import { useSearchShortcuts } from "./use-search-shortcuts";

export interface FilesSearchProps {
  plan: ReadingPlan;
  openedFolds: ReadonlyMap<string, ReadonlySet<number>>;
  getCurrentPath(): string | null;
  screenRef: RefObject<HTMLDivElement | null>;
  scrollerHostRef: RefObject<HTMLDivElement | null>;
  registry: SectionRegistry;
  onJumpToMatch(match: DiffMatch): void;
}

export const FilesSearch = memo(function FilesSearch({
  plan,
  openedFolds,
  getCurrentPath,
  screenRef,
  scrollerHostRef,
  registry,
  onJumpToMatch,
}: FilesSearchProps) {
  const search = useDiffSearch({ plan, openedFolds, getCurrentPath, screenRef, onJumpToMatch });

  useSearchShortcuts({
    screenRef,
    isOpen: search.isOpen,
    onOpen: search.open,
    onClose: search.close,
    onStep: search.step,
  });

  useSearchHighlights(scrollerHostRef, registry, search.isOpen, search.matches, search.activeMatch);

  if (!search.isOpen) return null;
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
});
