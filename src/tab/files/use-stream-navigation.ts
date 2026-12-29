import { useCallback, useLayoutEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { hasChangedLines, type ChangedFile } from "../../domain/diff";
import type { ScrollAnchor } from "../components/scroll-anchor";
import { isSameMatchLine, type DiffMatch } from "./diff-search";
import { findCodeLine, revealMatchHorizontally } from "./search-highlights";
import type { SectionRegistry } from "./section-registry";
import type { MountedWindow } from "./use-mounted-window";

interface StreamNavigation {
  readonly pendingPath: string | null;
  openFile(path: string): void;
  jumpToMatch(match: DiffMatch): void;
}

interface UseStreamNavigationOptions {
  fileByPath: ReadonlyMap<string, ChangedFile>;
  scrollAnchor: ScrollAnchor;
  registry: SectionRegistry;
  mountedWindow: MountedWindow;
  initialPath: string | null;
  isWrapped: boolean;
  onActiveChange(path: string): void;
}

function isLineInViewport(scroller: HTMLElement, line: HTMLElement): boolean {
  const scrollerRect = scroller.getBoundingClientRect();
  const lineRect = line.getBoundingClientRect();
  return lineRect.top >= scrollerRect.top && lineRect.bottom <= scrollerRect.bottom;
}

export function useStreamNavigation({
  fileByPath,
  scrollAnchor,
  registry,
  mountedWindow,
  initialPath,
  isWrapped,
  onActiveChange,
}: UseStreamNavigationOptions): StreamNavigation {
  const [pendingMatch, setPendingMatch] = useState<DiffMatch | null>(null);
  const initialTarget = useRef<string | null>(initialPath);
  const lastJumped = useRef<DiffMatch | null>(null);
  const isWrappedRef = useRef(isWrapped);
  isWrappedRef.current = isWrapped;
  const fileByPathRef = useRef(fileByPath);
  fileByPathRef.current = fileByPath;

  const { collapsed, expand, sync } = mountedWindow;
  const collapsedRef = useRef(collapsed);
  collapsedRef.current = collapsed;

  const scrollToMatch = useCallback(
    (match: DiffMatch) => {
      const section = registry.getSection(match.path);
      if (section === undefined) return;
      const line = findCodeLine(section, match.row, match.side);
      const rowTarget = line?.closest(".diff-line") ?? line;
      if (rowTarget) scrollAnchor.scrollTo(rowTarget, Math.round(scrollAnchor.scroller.clientHeight / 3));
      else scrollAnchor.scrollTo(section, 0);
      sync(false, match.path);
      lastJumped.current = match;
      if (line && !isWrappedRef.current) revealMatchHorizontally(line, match);
    },
    [registry, scrollAnchor, sync],
  );

  const openFile = useCallback(
    (path: string) => {
      flushSync(() => {
        lastJumped.current = null;
        setPendingMatch(null);
        expand(path);
      });
      const element = registry.getSection(path);
      if (element) scrollAnchor.scrollTo(element, 0);
      sync(false, path);
    },
    [expand, registry, scrollAnchor, sync],
  );

  const jumpToMatch = useCallback(
    (match: DiffMatch) => {
      onActiveChange(match.path);
      const file = fileByPathRef.current.get(match.path);
      const section = registry.getSection(match.path);
      const line = section ? findCodeLine(section, match.row, match.side) : null;
      const isLineMounted =
        !collapsedRef.current.has(match.path) &&
        section !== undefined &&
        (file === undefined || !hasChangedLines(file) || line !== null);
      if (!isLineMounted) {
        if (collapsedRef.current.has(match.path)) expand(match.path);
        setPendingMatch(match);
        return;
      }
      setPendingMatch(null);
      const isSameVisibleLine =
        line !== null &&
        lastJumped.current !== null &&
        isSameMatchLine(lastJumped.current, match) &&
        isLineInViewport(scrollAnchor.scroller, line);
      if (isSameVisibleLine) {
        lastJumped.current = match;
        if (!isWrappedRef.current) revealMatchHorizontally(line, match);
        return;
      }
      scrollToMatch(match);
    },
    [onActiveChange, registry, scrollAnchor, scrollToMatch, expand],
  );

  useLayoutEffect(() => {
    if (initialTarget.current !== null) {
      const target = initialTarget.current;
      initialTarget.current = null;
      const element = registry.getSection(target);
      if (element) {
        scrollAnchor.scrollTo(element, 0);
        sync(false, target);
        return;
      }
    }
    sync(false);
  }, [scrollAnchor, registry, sync]);

  // Scroll after commit because jumpToMatch runs from effects, where flushSync cannot expand or mount the diff.
  useLayoutEffect(() => {
    if (lastJumped.current !== null && collapsed.has(lastJumped.current.path)) lastJumped.current = null;
    if (pendingMatch === null) return;
    setPendingMatch(null);
    if (!collapsed.has(pendingMatch.path)) scrollToMatch(pendingMatch);
  }, [pendingMatch, collapsed, scrollToMatch]);

  return {
    pendingPath: pendingMatch?.path ?? null,
    openFile,
    jumpToMatch,
  };
}
