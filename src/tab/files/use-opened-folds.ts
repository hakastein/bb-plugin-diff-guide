import { useCallback, useMemo, useState } from "react";
import type { ChangedFile } from "../../domain/diff";
import { EMPTY_ROWS } from "../diff/diff-items";
import { fileKey } from "./file-window";

export interface OpenedFolds {
  readonly map: ReadonlyMap<string, ReadonlySet<number>>;
  openRows(file: ChangedFile, added: readonly number[]): void;
  clearRows(file: ChangedFile): void;
}

export function useOpenedFolds(): OpenedFolds {
  const [map, setMap] = useState<ReadonlyMap<string, ReadonlySet<number>>>(() => new Map());

  const openRows = useCallback((file: ChangedFile, added: readonly number[]) => {
    if (added.length === 0) return;
    const key = fileKey(file);
    setMap((prev) => {
      const next = new Map(prev);
      next.set(key, (prev.get(key) ?? EMPTY_ROWS).union(new Set(added)));
      return next;
    });
  }, []);

  const clearRows = useCallback((file: ChangedFile) => {
    const key = fileKey(file);
    setMap((prev) => {
      if (!prev.has(key)) return prev;
      const next = new Map(prev);
      next.delete(key);
      return next;
    });
  }, []);

  return useMemo(() => ({ map, openRows, clearRows }), [map, openRows, clearRows]);
}
