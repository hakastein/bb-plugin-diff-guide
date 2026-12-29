import { useCallback, useRef, useState, type RefObject } from "react";
import type { ReadMarks } from "../../domain/read-marks";
import type { PlannedFile } from "../state/reading-plan";
import { hideRead } from "../state/unread-first";
import { isFileRead } from "../state/use-reading-session";

export interface CollapsedFiles {
  readonly collapsed: ReadonlySet<string>;
  readonly ref: RefObject<ReadonlySet<string>>;
  isCollapsed(path: string): boolean;
  collapse(path: string): void;
  expand(path: string): void;
}

export function useCollapsedFiles(files: readonly PlannedFile[], initialRead: ReadMarks): CollapsedFiles {
  const [collapsed, setCollapsed] = useState<ReadonlySet<string>>(
    () => new Set(hideRead(files, (item) => isFileRead(initialRead, item)).hidden.map(({ file }) => file.path)),
  );
  const ref = useRef(collapsed);
  ref.current = collapsed;

  const collapse = useCallback((path: string) => {
    setCollapsed((paths) => {
      if (paths.has(path)) return paths;
      const next = new Set(paths);
      next.add(path);
      return next;
    });
  }, []);

  const expand = useCallback((path: string) => {
    setCollapsed((paths) => {
      if (!paths.has(path)) return paths;
      const next = new Set(paths);
      next.delete(path);
      return next;
    });
  }, []);

  const isCollapsed = useCallback((path: string) => collapsed.has(path), [collapsed]);

  return { collapsed, ref, isCollapsed, collapse, expand };
}
