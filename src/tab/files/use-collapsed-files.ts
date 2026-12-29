import { useCallback, useRef, useState, type RefObject } from "react";
import type { ReadMarks } from "../../domain/read-marks";
import { collapseCard } from "../components/page-scroller";
import type { ScrollAnchor } from "../components/scroll-anchor";
import type { PlannedFile } from "../state/reading-plan";
import { hideRead } from "../state/unread-first";
import { isFileRead } from "../state/use-reading-session";
import type { SectionRegistry } from "./section-registry";

export interface CollapsedFiles {
  readonly collapsed: ReadonlySet<string>;
  readonly ref: RefObject<ReadonlySet<string>>;
  isCollapsed(path: string): boolean;
  collapse(path: string): void;
  expand(path: string): void;
  expandForJump(path: string): void;
}

export interface CollapseCallbacks {
  onCollapse(path: string): void;
  onExpand(path: string): void;
}

export function useCollapsedFiles(
  files: readonly PlannedFile[],
  read: ReadMarks,
  scrollAnchor: ScrollAnchor,
  registry: SectionRegistry,
  callbacks: RefObject<CollapseCallbacks>,
): CollapsedFiles {
  const [collapsed, setCollapsed] = useState<ReadonlySet<string>>(
    () => new Set(hideRead(files, (item) => isFileRead(read, item)).hidden.map(({ file }) => file.path)),
  );
  const ref = useRef(collapsed);
  ref.current = collapsed;

  const expandForJump = useCallback(
    (path: string) => {
      setCollapsed((paths) => {
        if (!paths.has(path)) return paths;
        const next = new Set(paths);
        next.delete(path);
        return next;
      });
      callbacks.current.onExpand(path);
    },
    [callbacks],
  );

  const expand = useCallback(
    (path: string) => {
      const section = registry.getSection(path);
      // Anchor at this file before it grows so it expands downward instead of pushing itself above the screen.
      if (section !== undefined) scrollAnchor.holdAbove(section);
      expandForJump(path);
    },
    [registry, scrollAnchor, expandForJump],
  );

  const collapse = useCallback(
    (path: string) => {
      const apply = () => {
        callbacks.current.onCollapse(path);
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
    [registry, scrollAnchor, callbacks],
  );

  const isCollapsed = useCallback((path: string) => collapsed.has(path), [collapsed]);

  return { collapsed, ref, isCollapsed, collapse, expand, expandForJump };
}
