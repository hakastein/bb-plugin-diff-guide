import { useCallback, useRef, useSyncExternalStore, type RefObject } from "react";
import type { ScrollAnchor } from "../components/scroll-anchor";
import { findEntryAt, type Layout } from "./line-layout";

/** The entries from `from` up to `to`, `to` not included. */
export interface EntryRange {
  from: number;
  to: number;
}

/** How far above and below the screen entries are drawn, in px. */
const MARGIN = 600;
const NONE: EntryRange = { from: 0, to: 0 };

/**
 * The entries of `layout` near the screen. The range follows the scroll, a resize of the page and the moves of the
 * scroll anchor; React draws its changes before the browser paints.
 */
export function useVisibleRange(root: RefObject<HTMLElement>, anchor: ScrollAnchor, layout: Layout): EntryRange {
  const last = useRef(NONE);
  const subscribe = useCallback(
    (onChange: () => void) => {
      const { scroller } = anchor;
      const observer = new ResizeObserver(onChange);
      observer.observe(scroller);
      if (scroller.firstElementChild) observer.observe(scroller.firstElementChild);
      scroller.addEventListener("scroll", onChange, { passive: true });
      const unsubscribe = anchor.subscribe(onChange);
      return () => {
        observer.disconnect();
        scroller.removeEventListener("scroll", onChange);
        unsubscribe();
      };
    },
    [anchor],
  );
  const read = () => {
    const next = root.current ? measureRange(root.current, anchor.scroller, layout) : NONE;
    if (next.from !== last.current.from || next.to !== last.current.to) last.current = next;
    return last.current;
  };
  return useSyncExternalStore(subscribe, read);
}

function measureRange(root: HTMLElement, scroller: HTMLElement, layout: Layout): EntryRange {
  const top = scroller.getBoundingClientRect().top - root.getBoundingClientRect().top - MARGIN;
  const bottom = top + scroller.clientHeight + 2 * MARGIN;
  if (layout.entries.length === 0 || bottom < 0 || top > layout.height) return NONE;
  return { from: findEntryAt(layout, top), to: findEntryAt(layout, bottom) + 1 };
}
