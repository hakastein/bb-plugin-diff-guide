import { useLayoutEffect, useState, type RefObject } from "react";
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
  const [isWide, setWide] = useState<boolean | null>(null);
  useLayoutEffect(() => {
    const width = pane.current?.clientWidth;
    if (width !== undefined && width > 0) setWide(width >= MIN_WIDTH_FOR_SPLIT);
  }, [pane]);
  useResizeObserver({
    ref: pane,
    onResize: ({ width }) => {
      if (width !== undefined && width > 0) setWide(width >= MIN_WIDTH_FOR_SPLIT);
    },
  });
  return {
    diffStyle: chosen ?? (isWide ? "split" : "unified"),
    setDiffStyle,
    isReady: chosen !== null || isWide !== null,
  };
}
