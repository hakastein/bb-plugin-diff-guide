import { useCallback, useState } from "react";
import { useLocalStorage } from "usehooks-ts";

export type DiffStyle = "unified" | "split";

export interface DiffStyleState {
  diffStyle: DiffStyle;
  setDiffStyle(style: DiffStyle): void;
  setCodeWidth(width: number): void;
}

const MIN_WIDTH_FOR_SPLIT = 760;

export function useDiffStyle(): DiffStyleState {
  const [chosen, setDiffStyle] = useLocalStorage<DiffStyle | null>("diff-guide.diff-style", null);
  const [isWide, setWide] = useState(false);
  const setCodeWidth = useCallback((width: number) => setWide(width >= MIN_WIDTH_FOR_SPLIT), []);
  return { diffStyle: chosen ?? (isWide ? "split" : "unified"), setDiffStyle, setCodeWidth };
}
