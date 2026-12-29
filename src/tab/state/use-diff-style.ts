import { useCallback, useLayoutEffect, useState, type RefObject } from "react";
import { useLocalStorage, useResizeObserver } from "usehooks-ts";

export type DiffStyle = "unified" | "split";

export interface DiffStyleState {
  diffStyle: DiffStyle;
  setDiffStyle(style: DiffStyle): void;
  isReady: boolean;
}

const MIN_WIDTH_FOR_SPLIT = 760;

export function useDiffStyle(pane: RefObject<HTMLElement>): DiffStyleState {
  const [chosen, setDiffStyle] = useLocalStorage<DiffStyle | null>("diff-guide.diff-style", null);
  // Null until the pane is measured so callers can avoid mounting diffs in the wrong layout first.
  const [isWide, setWide] = useState<boolean | null>(null);
  const applyWidth = useCallback((width: number | undefined) => {
    if (width !== undefined && width > 0) setWide(width >= MIN_WIDTH_FOR_SPLIT);
  }, []);
  useLayoutEffect(() => {
    applyWidth(pane.current?.clientWidth);
  }, [pane, applyWidth]);
  useResizeObserver({
    ref: pane,
    onResize: ({ width }) => applyWidth(width),
  });
  return {
    diffStyle: chosen ?? (isWide ? "split" : "unified"),
    setDiffStyle,
    isReady: chosen !== null || isWide !== null,
  };
}
