import { useState, type RefObject } from "react";
import { useLocalStorage, useResizeObserver } from "usehooks-ts";

export type DiffStyle = "unified" | "split";

export interface DiffStyleState {
  diffStyle: DiffStyle;
  setDiffStyle(style: DiffStyle): void;
}

const MIN_WIDTH_FOR_SPLIT = 760;

export function useDiffStyle(pane: RefObject<HTMLElement>): DiffStyleState {
  const [chosen, setDiffStyle] = useLocalStorage<DiffStyle | null>("diff-guide.diff-style", null);
  const [isWide, setWide] = useState(false);
  useResizeObserver({
    ref: pane,
    onResize: ({ width }) => width !== undefined && setWide(width >= MIN_WIDTH_FOR_SPLIT),
  });
  return { diffStyle: chosen ?? (isWide ? "split" : "unified"), setDiffStyle };
}
