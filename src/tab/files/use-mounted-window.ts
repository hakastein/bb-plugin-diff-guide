import { useCallback, useEffect, useRef, useState } from "react";
import { hasChangedLines, type ChangedFile } from "../../domain/diff";
import type { ScrollAnchor } from "../components/scroll-anchor";
import type { PlannedFile } from "../state/reading-plan";
import type { DiffStyle } from "../state/use-diff-style";
import { fileKey, findActiveFile, selectMountedFiles } from "./file-window";
import type { SectionRegistry } from "./section-registry";
import type { CollapsedFiles } from "./use-collapsed-files";

export interface MountedWindow {
  isMounted(path: string): boolean;
  getMeasuredHeight(file: ChangedFile): number | undefined;
  sync(updateActive: boolean, pinnedPath?: string | null): void;
  markExpanded(path: string): void;
  markCollapsed(path: string): void;
}

export interface UseMountedWindowOptions {
  files: readonly PlannedFile[];
  fileByPath: ReadonlyMap<string, ChangedFile>;
  scrollAnchor: ScrollAnchor;
  registry: SectionRegistry;
  collapsed: CollapsedFiles;
  layout: DiffStyle;
  isWrapped: boolean;
  onActiveChange(path: string): void;
}

export function useMountedWindow({
  files,
  fileByPath,
  scrollAnchor,
  registry,
  collapsed,
  layout,
  isWrapped,
  onActiveChange,
}: UseMountedWindowOptions): MountedWindow {
  const [mounted, setMounted] = useState<ReadonlySet<string>>(() => new Set());
  const mountedRef = useRef(mounted);
  mountedRef.current = mounted;

  const measuredHeights = useRef(new Map<string, number>());
  const fileByPathRef = useRef(fileByPath);
  fileByPathRef.current = fileByPath;

  const collapsedRef = collapsed.ref;

  const markCollapsed = useCallback((path: string) => {
    const file = fileByPathRef.current.get(path);
    if (file !== undefined) measuredHeights.current.delete(fileKey(file));
    setMounted((paths) => {
      if (!paths.has(path)) return paths;
      const next = new Set(paths);
      next.delete(path);
      return next;
    });
  }, []);

  const markExpanded = useCallback((path: string) => {
    const file = fileByPathRef.current.get(path);
    if (file === undefined || !hasChangedLines(file)) return;
    setMounted((paths) => {
      if (paths.has(path)) return paths;
      const next = new Set(paths);
      next.add(path);
      return next;
    });
  }, []);

  const sync = useCallback(
    (updateActive: boolean, pinnedPath: string | null = null) => {
      const { scroller } = scrollAnchor;
      const { all, open } = registry.measureBounds(scroller, files, (path) => collapsedRef.current.has(path));
      if (updateActive && !scrollAnchor.isPinned) {
        const nextActive = findActiveFile(all);
        if (nextActive !== null) onActiveChange(nextActive);
      }
      const currentMounted = mountedRef.current;
      const nextMounted = selectMountedFiles(open, scroller.clientHeight, currentMounted, pinnedPath);
      if (nextMounted === currentMounted) return;
      // Capture each leaving file's exact rendered height before unmounting so replacing it causes 0 px height delta.
      for (const path of currentMounted) {
        if (nextMounted.has(path)) continue;
        const file = fileByPathRef.current.get(path);
        if (file === undefined) continue;
        const height = registry.measureBodyHeight(path);
        if (height > 0) measuredHeights.current.set(fileKey(file), height);
      }
      mountedRef.current = nextMounted;
      setMounted(nextMounted);
    },
    [scrollAnchor, registry, files, collapsedRef, onActiveChange],
  );

  useEffect(() => {
    const { scroller } = scrollAnchor;
    const onScroll = () => sync(true);
    let lastHeight = scroller.clientHeight;
    const observer = new ResizeObserver(() => {
      if (scroller.clientHeight === lastHeight) return;
      lastHeight = scroller.clientHeight;
      sync(false);
    });
    scroller.addEventListener("scroll", onScroll, { passive: true });
    observer.observe(scroller);
    return () => {
      scroller.removeEventListener("scroll", onScroll);
      observer.disconnect();
    };
  }, [scrollAnchor, sync]);

  const prevCollapsed = useRef(collapsed.collapsed);
  useEffect(() => {
    if (prevCollapsed.current === collapsed.collapsed) return;
    prevCollapsed.current = collapsed.collapsed;
    sync(false);
  }, [collapsed.collapsed, sync]);

  // Wait until after ScrollAnchor restores scrollTop on wrap/column toggles before checking for newly visible files.
  const prevView = useRef({ layout, isWrapped });
  useEffect(() => {
    if (prevView.current.layout === layout && prevView.current.isWrapped === isWrapped) return;
    const timer = setTimeout(() => {
      prevView.current = { layout, isWrapped };
      sync(false);
    }, 0);
    return () => clearTimeout(timer);
  }, [layout, isWrapped, sync]);

  const isMounted = useCallback((path: string) => mounted.has(path), [mounted]);
  const getMeasuredHeight = useCallback((file: ChangedFile) => measuredHeights.current.get(fileKey(file)), []);

  return { isMounted, getMeasuredHeight, sync, markExpanded, markCollapsed };
}
