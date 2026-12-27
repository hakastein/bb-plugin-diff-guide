import { createContext, useContext, useState, type ReactNode } from "react";

const ScrollerContext = createContext<HTMLElement | null>(null);

/** The element that scrolls the page; null until it is in the page. */
export const useScroller = () => useContext(ScrollerContext);

export function PageScroller({ children }: { children: ReactNode }) {
  const [scroller, setScroller] = useState<HTMLElement | null>(null);
  return (
    <div ref={setScroller} className="diff-scroller min-h-0 flex-1 overflow-y-auto">
      <div>
        <ScrollerContext value={scroller}>{children}</ScrollerContext>
      </div>
    </div>
  );
}
