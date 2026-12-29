import { useCallback, useEffect, useRef, useState } from "react";
import { hasChangedLines, type ChangedFile } from "../../domain/diff";
import type { ReadMarks } from "../../domain/read-marks";
import { collapseCard } from "../components/page-scroller";
import type { ScrollAnchor } from "../components/scroll-anchor";
import type { PlannedFile } from "../state/reading-plan";
import { hideRead } from "../state/unread-first";
import type { DiffStyle } from "../state/use-diff-style";
import { isFileRead } from "../state/use-reading-session";
import { fileKey, findActiveFile, selectMountedFiles } from "./file-window";
import type { SectionRegistry } from "./section-registry";

export interface MountedWindow {
  readonly collapsed: ReadonlySet<string>;
  isMounted(path: string): boolean;
  getMeasuredHeight(file: ChangedFile): number | undefined;
  collapse(path: string): void;
  expand(path: string): void;
  sync(updateActive: boolean, pinnedPath?: string | null): void;
}

interface UseMountedWindowOptions {
  files: readonly PlannedFile[];
  fileByPath: ReadonlyMap<string, ChangedFile>;
  initialRead: ReadMarks;
  scrollAnchor: ScrollAnchor;
  registry: SectionRegistry;
  layout: DiffStyle;
  isWrapped: boolean;
  onActiveChange(path: string): void;
  onClearFoldRows(file: ChangedFile): void;
}

export function useMountedWindow({
  files,
  fileByPath,
  initialRead,
  scrollAnchor,
  registry,
  layout,
  isWrapped,
  onActiveChange,
  onClearFoldRows,
}: UseMountedWindowOptions): MountedWindow {
  const [collapsed, setCollapsed] = useState<ReadonlySet<string>>(
    () => new Set(hideRead(files, (item) => isFileRead(initialRead, item)).hidden.map(({ file }) => file.path)),
  );
  const collapsedRef = useRef(collapsed);
  collapsedRef.current = collapsed;

  const [mounted, setMounted] = useState<ReadonlySet<string>>(() => new Set());
  const mountedRef = useRef(mounted);
  mountedRef.current = mounted;

  const measuredHeights = useRef(new Map<string, number>());
  const fileByPathRef = useRef(fileByPath);
  fileByPathRef.current = fileByPath;

  const collapse = useCallback(
    (path: string) => {
      const apply = () => {
        const file = fileByPathRef.current.get(path);
        if (file !== undefined) {
          measuredHeights.current.delete(fileKey(file));
          onClearFoldRows(file);
        }
        setMounted((paths) => {
          if (!paths.has(path)) return paths;
          const next = new Set(paths);
          next.delete(path);
          return next;
        });
        setCollapsed((paths) => {
          if (paths.has(path)) return paths;
          const next = new Set(paths);
          next.add(path);
          return next;
        });
      };
      const section = registry.getSection(path);
      if (section !== undefined) collapseCard(section, scrollAnchor, apply);
      else apply();
    },
    [onClearFoldRows, registry, scrollAnchor],
  );

  const expand = useCallback(
    (path: string) => {
      if (collapsedRef.current.has(path)) {
        const section = registry.getSection(path);
        // Anchor at this file before it grows so it expands downward instead of pushing itself above the screen.
        if (section !== undefined) scrollAnchor.holdAbove(section);
      }
      setCollapsed((paths) => {
        if (!paths.has(path)) return paths;
        const next = new Set(paths);
        next.delete(path);
        return next;
      });
      const file = fileByPathRef.current.get(path);
      if (file === undefined || !hasChangedLines(file)) return;
      setMounted((paths) => {
        if (paths.has(path)) return paths;
        const next = new Set(paths);
        next.add(path);
        return next;
      });
    },
    [registry, scrollAnchor],
  );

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
    [scrollAnchor, registry, files, onActiveChange],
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

  const prevCollapsed = useRef(collapsed);
  useEffect(() => {
    if (prevCollapsed.current === collapsed) return;
    prevCollapsed.current = collapsed;
    sync(false);
  }, [collapsed, sync]);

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

  return { collapsed, isMounted, getMeasuredHeight, collapse, expand, sync };
}
