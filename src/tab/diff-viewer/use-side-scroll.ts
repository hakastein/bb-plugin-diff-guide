import { useEffect, useRef, useState, type RefObject } from "react";
import { useEventListener } from "usehooks-ts";
import type { Column } from "../diff/code-span";
import { listLineElements } from "./dom-selection";

export function findColumnAt(root: HTMLElement, columns: readonly Column[], x: number): Column {
  const { left, width } = root.getBoundingClientRect();
  return (x > left + width / 2 ? columns.at(-1) : columns[0]) ?? "unified";
}

type ColumnWidths = Partial<Record<Column, number>>;

function measureLines(box: Element, columns: readonly Column[]): ColumnWidths {
  return Object.fromEntries(
    columns.map((column) => [
      column,
      listLineElements(box, column).reduce((widest, line) => Math.max(widest, line.getBoundingClientRect().width), 0),
    ]),
  );
}

export function useSideScroll(root: RefObject<HTMLElement>, columns: readonly Column[], isEnabled: boolean) {
  const [widths, setWidths] = useState<ColumnWidths>({});
  // We measure afresh at each resize, because a line is at least as wide as its cell and a hidden viewer has no width.
  useEffect(() => {
    if (!isEnabled) return;
    const observer = new ResizeObserver(() => setWidths(measureLines(root.current, columns)));
    observer.observe(root.current);
    return () => observer.disconnect();
  }, [root, columns, isEnabled]);
  /** Takes in lines that were drawn anew: colors can make a line wider. */
  const widen = (box: Element) => {
    if (!isEnabled) return;
    const drawn = measureLines(box, columns);
    setWidths((known) =>
      columns.some((column) => drawn[column]! > (known[column] ?? 0))
        ? Object.fromEntries(columns.map((column) => [column, Math.max(drawn[column]!, known[column] ?? 0)]))
        : known,
    );
  };
  const bars = useRef(new Map<Column, HTMLElement>());
  const scrollBy = (column: Column, distance: number): boolean => {
    const bar = bars.current.get(column);
    if (bar === undefined) return false;
    const before = bar.scrollLeft;
    bar.scrollLeft += distance;
    return bar.scrollLeft !== before;
  };
  const onScroll = (column: Column, { scrollLeft }: HTMLElement) => {
    for (const side of column === "unified" ? ["old", "new"] : [column]) {
      root.current.style.setProperty(`--scroll-${side}`, `${-scrollLeft}px`);
    }
  };
  // React listens to the wheel passively, and the page must not scroll along.
  useEventListener(
    "wheel",
    (event: WheelEvent) => {
      const distance = event.deltaX || (event.shiftKey ? event.deltaY : 0);
      if (!isEnabled || Math.abs(distance) < Math.abs(event.shiftKey ? 0 : event.deltaY)) return;
      if (distance !== 0 && scrollBy(findColumnAt(root.current, columns, event.clientX), distance)) {
        event.preventDefault();
      }
    },
    root,
    { passive: false },
  );
  useEffect(() => {
    root.current.style.removeProperty("--scroll-old");
    root.current.style.removeProperty("--scroll-new");
  }, [root, columns, isEnabled]);
  const register = (column: Column) => (bar: HTMLElement | null) => {
    if (bar) bars.current.set(column, bar);
    else bars.current.delete(column);
  };
  return { widths, widen, scrollBy, onScroll, register };
}
