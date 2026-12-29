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
  cancelPending(path?: string): void;
}

interface UseStreamNavigationOptions {
  fileByPath: ReadonlyMap<string, ChangedFile>;
  scrollAnchor: ScrollAnchor;
  registry: SectionRegistry;
  collapsed: CollapsedFiles;
  window: MountedWindow;
  initialPath: string | null;
  isWrapped: boolean;
  onActiveChange(path: string): void;
}

export function useStreamNavigation({
  fileByPath,
  scrollAnchor,
  registry,
  collapsed,
  window,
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

  const { ref: collapsedRef, expandForJump } = collapsed;
  const { sync } = window;

  const cancelPending = useCallback((path?: string) => {
    if (path === undefined) {
      lastJumped.current = null;
      setPendingMatch(null);
      return;
    }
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
        cancelPending();
        expandForJump(path);
      });
      const element = registry.getSection(path);
      if (element) scrollAnchor.scrollTo(element, 0);
      sync(false, path);
    },
    [cancelPending, expandForJump, registry, scrollAnchor, sync],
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
      if (isLineMounted) {
        setPendingMatch(null);
        if (line !== null && lastJumped.current !== null && isSameMatchLine(lastJumped.current, match)) {
          const scrollerRect = scrollAnchor.scroller.getBoundingClientRect();
          const lineRect = line.getBoundingClientRect();
          if (lineRect.top >= scrollerRect.top && lineRect.bottom <= scrollerRect.bottom) {
            lastJumped.current = match;
            if (!isWrappedRef.current) revealMatchHorizontally(line, match);
            return;
          }
        }
        scrollToMatch(match);
        return;
      }
      if (collapsedRef.current.has(match.path)) expandForJump(match.path);
      setPendingMatch(match);
    },
    [onActiveChange, registry, collapsedRef, scrollAnchor, scrollToMatch, expandForJump],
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
