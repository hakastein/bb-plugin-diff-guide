import { useRef, useState, type ReactNode } from "react";
import { useResizeObserver } from "usehooks-ts";
import { Icon } from "@/components/ui/icon";
import { ResizableHandle, ResizablePanel, ResizablePanelGroup } from "@/components/ui/resizable";
import { cn } from "@/lib/utils";
import { useListLayout } from "../state/use-list-layout";

const MIN_WIDTH_FOR_LIST = 640;

interface SplitProps {
  id: string;
  label: string;
  barTitle: string;
  barCount: string;
  isListOpen: boolean;
  onToggleList(): void;
  list: ReactNode;
  onCodeResize(width: number): void;
  children(listButton: ReactNode): ReactNode;
}

/** A list on the left and code on the right; in a narrow panel the list opens from a bar on top. */
export function Split(props: SplitProps) {
  const { id, label, barTitle, barCount, isListOpen, onToggleList, list, onCodeResize, children } = props;
  const root = useRef<HTMLDivElement>(null!);
  const [isWide, setWide] = useState<boolean | null>(null);
  useResizeObserver({
    ref: root,
    onResize: ({ width }) => width !== undefined && setWide(width >= MIN_WIDTH_FOR_LIST),
  });
  const { panel, panelWidth, isHidden, saveDraggedWidth, toggle } = useListLayout(id);
  const isCovered = isWide === false && isListOpen;

  return (
    <div ref={root} className="relative flex min-h-0 flex-1 flex-col">
      {isWide === false ? (
        <button
          onClick={onToggleList}
          aria-expanded={isListOpen}
          className="flex h-10 shrink-0 items-center gap-2 border-b border-border-seam bg-sidebar px-4 text-left text-[14px] text-foreground"
        >
          <span className="min-w-0 flex-1 truncate">{barTitle}</span>
          <span className="shrink-0 text-[13px] text-subtle-foreground tabular-nums">{barCount}</span>
          <Icon name="ChevronDown" className={cn("size-4 text-subtle-foreground", isListOpen && "rotate-180")} />
        </button>
      ) : null}
      {isCovered ? (
        <div className="absolute inset-x-0 top-10 bottom-0 z-10">
          <ListPane label={label}>{list}</ListPane>
        </div>
      ) : null}
      {isWide === null ? null : (
        <ResizablePanelGroup
          key={isWide ? "wide" : "narrow"} // ResizablePanel reads `defaultSize` when the group mounts
          inert={isCovered}
          className="min-h-0 flex-1"
          onLayoutChanged={saveDraggedWidth}
        >
          {isWide ? (
            <>
              <ResizablePanel
                id="list"
                panelRef={panel}
                defaultSize={panelWidth}
                minSize={180}
                maxSize="60%"
                collapsible
                groupResizeBehavior="preserve-pixel-size"
              >
                <ListPane label={label} isHidden={isHidden}>
                  {list}
                </ListPane>
              </ResizablePanel>
              <ResizableHandle className="bg-border-seam after:w-2 hover:bg-ring data-[separator=active]:bg-ring" />
            </>
          ) : null}
          <ResizablePanel id="code" className="flex flex-col" onResize={({ inPixels }) => onCodeResize(inPixels)}>
            {children(isWide ? <ListButton label={label} isHidden={isHidden} onClick={toggle} /> : null)}
          </ResizablePanel>
        </ResizablePanelGroup>
      )}
    </div>
  );
}

function ListPane({ label, isHidden = false, children }: { label: string; isHidden?: boolean; children: ReactNode }) {
  return (
    <nav aria-label={label} inert={isHidden} className="flex h-full min-h-0 flex-col bg-sidebar">
      {children}
    </nav>
  );
}

function ListButton({ label, isHidden, onClick }: { label: string; isHidden: boolean; onClick(): void }) {
  const title = `${isHidden ? "Показать" : "Скрыть"} список: ${label.toLowerCase()}`;
  return (
    <button
      aria-label={title}
      title={title}
      aria-expanded={!isHidden}
      onClick={onClick}
      className="-ml-1.5 grid size-7 shrink-0 place-items-center rounded-md text-subtle-foreground hover:bg-accent hover:text-foreground"
    >
      <Icon name="PanelLeft" className="size-4" />
    </button>
  );
}
