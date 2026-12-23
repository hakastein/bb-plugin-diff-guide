import { useEffect, useRef, type ReactNode } from "react";
import { Icon } from "@/components/ui/icon";
import { cn } from "@/lib/utils";

interface SplitProps {
  label: string;
  /** Key of the current item of the list; the list scrolls to it when it changes. */
  current: string;
  barTitle: string;
  barCount: string;
  isListOpen: boolean;
  onToggleList(): void;
  list: ReactNode;
  children: ReactNode;
}

/** A list on the left and code on the right; in a narrow panel the list opens from a bar on top. */
export function Split(props: SplitProps) {
  const { label, current, barTitle, barCount, isListOpen, onToggleList, list, children } = props;
  const nav = useRef<HTMLElement>(null);
  useEffect(() => {
    nav.current?.querySelector('[aria-current="true"]')?.scrollIntoView({ block: "nearest" });
  }, [current, isListOpen]);

  return (
    <div className="flex min-h-0 flex-1 flex-col @3xl:flex-row">
      <button
        onClick={onToggleList}
        aria-expanded={isListOpen}
        className="flex h-10 shrink-0 items-center gap-2 border-b border-border-seam bg-sidebar px-4 text-left text-[14px] text-foreground @3xl:hidden"
      >
        <span className="min-w-0 flex-1 truncate">{barTitle}</span>
        <span className="shrink-0 text-[13px] text-subtle-foreground tabular-nums">{barCount}</span>
        <Icon name="ChevronDown" className={cn("size-4 text-subtle-foreground", isListOpen && "rotate-180")} />
      </button>
      <nav
        ref={nav}
        aria-label={label}
        className={cn(
          "min-h-0 w-full shrink-0 overflow-y-auto border-border-seam bg-sidebar p-2 @3xl:block @3xl:w-80 @3xl:border-r",
          !isListOpen && "hidden",
        )}
      >
        {list}
      </nav>
      <div className={cn("min-h-0 min-w-0 flex-1 flex-col @3xl:flex", isListOpen ? "hidden" : "flex")}>{children}</div>
    </div>
  );
}
