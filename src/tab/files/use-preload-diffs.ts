import { useEffect, useRef, useState } from "react";
import { useRpc } from "@get-bb/plugin-sdk/app";
import { hasChangedLines } from "../../domain/diff";
import type { tabContract } from "../../rpc/contract";
import type { PlannedFile } from "../state/reading-plan";
import { getCachedDiff, loadFileDiff } from "../state/use-file-diff";

const SEARCH_LOAD_CONCURRENCY = 4;

export function usePreloadDiffs(
  isOpen: boolean,
  hasQuery: boolean,
  guideId: string,
  files: readonly PlannedFile[],
): { isLoading: boolean; loadedRevision: number } {
  const rpc = useRpc<typeof tabContract>();
  const [isLoading, setIsLoading] = useState(false);
  const [loadedRevision, setLoadedRevision] = useState(0);
  const hasQueryRef = useRef(hasQuery);
  hasQueryRef.current = hasQuery;

  useEffect(() => {
    if (!isOpen) {
      setIsLoading(false);
      return;
    }
    const unloaded = files
      .map(({ file }) => file)
      .filter((file) => hasChangedLines(file) && getCachedDiff(guideId, file) === undefined);
    if (unloaded.length === 0) {
      setIsLoading(false);
      return;
    }
    let cancelled = false;
    let frame = 0;
    let nextIndex = 0;
    // Skip revision bumps until the reader types a query, then coalesce completions per frame.
    const notifyLoaded = () => {
      if (!hasQueryRef.current || frame !== 0) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        if (!cancelled && hasQueryRef.current) setLoadedRevision((count) => count + 1);
      });
    };
    setIsLoading(true);
    const worker = async () => {
      while (!cancelled) {
        const file = unloaded[nextIndex++];
        if (file === undefined) return;
        try {
          await loadFileDiff(rpc, guideId, file);
          if (!cancelled) notifyLoaded();
        } catch {
          // Skip unreadable patches so the rest of the branch remains searchable.
        }
      }
    };
    const workers = Array.from({ length: Math.min(SEARCH_LOAD_CONCURRENCY, unloaded.length) }, worker);
    void Promise.all(workers).then(() => {
      if (!cancelled) setIsLoading(false);
    });
    return () => {
      cancelled = true;
      if (frame !== 0) cancelAnimationFrame(frame);
    };
  }, [isOpen, rpc, guideId, files]);

  return { isLoading, loadedRevision };
}
