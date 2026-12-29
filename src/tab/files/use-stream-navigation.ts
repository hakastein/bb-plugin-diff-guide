import { useCallback, useLayoutEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { hasChangedLines, type ChangedFile } from "../../domain/diff";
import type { ScrollAnchor } from "../components/scroll-anchor";
import { isSameMatchLine, type DiffMatch } from "./diff-search";
import { findCodeLine, revealMatchHorizontally } from "./search-highlights";
import type { SectionRegistry } from "./section-registry";
import type { CollapsedFiles } from "./use-collapsed-files";
import type { MountedWindow } from "./use-mounted-window";

export interface StreamNavigation {
  readonly pendingPath: string | null;
  openFile(path: string): void;
  jumpToMatch(match: DiffMatch): void;
  cancelPending(path: string): void;
}

export interface UseStreamNavigationOptions {
  fileByPath: ReadonlyMap<string, ChangedFile>;
  scrollAnchor: ScrollAnchor;
  registry: SectionRegistry;
  collapsed: CollapsedFiles;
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
  collapsed,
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

  const { ref: collapsedRef, expand: expandCollapsed } = collapsed;
  const { sync, markExpanded } = mountedWindow;

  const cancelPending = useCallback((path: string) => {
    if (lastJumped.current?.path === path) lastJumped.current = null;
    setPendingMatch((current) => (current?.path === path ? null : current));
  }, []);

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
        expandCollapsed(path);
        markExpanded(path);
      });
      const element = registry.getSection(path);
      if (element) scrollAnchor.scrollTo(element, 0);
      sync(false, path);
    },
    [expandCollapsed, markExpanded, registry, scrollAnchor, sync],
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
        if (collapsedRef.current.has(match.path)) {
          expandCollapsed(match.path);
          markExpanded(match.path);
        }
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
    [onActiveChange, registry, collapsedRef, scrollAnchor, scrollToMatch, expandCollapsed, markExpanded],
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
    if (pendingMatch === null || collapsed.collapsed.has(pendingMatch.path)) return;
    setPendingMatch(null);
    scrollToMatch(pendingMatch);
  }, [pendingMatch, collapsed.collapsed, scrollToMatch]);

  return {
    pendingPath: pendingMatch?.path ?? null,
    openFile,
    jumpToMatch,
    cancelPending,
  };
}
