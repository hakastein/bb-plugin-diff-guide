import { createContext, useContext, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { ScrollAnchor } from "./scroll-anchor";

const AnchorContext = createContext<ScrollAnchor | null>(null);

/** The element that scrolls the page; null until it is in the page. */
export const useScroller = () => useContext(AnchorContext)?.scroller ?? null;

/** The keeper of the page's scroll position; null until the scroller is in the page. */
export const useScrollAnchor = () => useContext(AnchorContext);

export function PageScroller({ children }: { children: ReactNode }) {
  const [scroller, setScroller] = useState<HTMLElement | null>(null);
  const content = useRef<HTMLDivElement>(null!);
  const anchor = useMemo(() => scroller && new ScrollAnchor(scroller), [scroller]);
  useLayoutEffect(() => anchor?.observe(content.current), [anchor]);
  return (
    <div ref={setScroller} className="diff-scroller min-h-0 flex-1 overflow-y-auto">
      <div ref={content}>
        <AnchorContext value={anchor}>{children}</AnchorContext>
      </div>
    </div>
  );
}
