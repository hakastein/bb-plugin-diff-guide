import { useCallback, useMemo, useRef, type ReactNode, type RefObject } from "react";
import type { ReadMarks } from "../../domain/read-marks";
import { countDelta } from "../../domain/route-files";
import { LineDelta } from "../components/file-info";
import { PageScroller } from "../components/page-scroller";
import { ViewButtons } from "../components/view-buttons";
import { formatFileCount } from "../labels";
import type { ReadingPlan } from "../state/reading-plan";
import { useDiffStyle } from "../state/use-diff-style";
import type { SetRead } from "../state/use-read-marks";
import type { DiffMatch } from "./diff-search";
import { FileStream, type FileStreamHandle } from "./file-stream";
import { FilesSearch } from "./files-search";
import { SectionRegistry, SectionRegistryContext } from "./section-registry";
import { useOpenedFolds } from "./use-opened-folds";

export interface FilesPaneProps {
  stream: RefObject<FileStreamHandle | null>;
  plan: ReadingPlan;
  read: ReadMarks;
  setRead: SetRead;
  isWrapped: boolean;
  toggleWrap(): void;
  initialPath: string | null;
  getCurrentPath(): string | null;
  screenRef: RefObject<HTMLDivElement | null>;
  listButton: ReactNode;
  onActiveChange(path: string): void;
}

export function FilesPane({
  stream,
  plan,
  read,
  setRead,
  isWrapped,
  toggleWrap,
  initialPath,
  getCurrentPath,
  screenRef,
  listButton,
  onActiveChange,
}: FilesPaneProps) {
  const pane = useRef<HTMLDivElement>(null!);
  const scrollerHost = useRef<HTMLDivElement>(null);
  const style = useDiffStyle(pane);
  const folds = useOpenedFolds();
  const registry = useMemo(() => new SectionRegistry(), []);
  const delta = useMemo(() => countDelta(plan.files), [plan.files]);
  const jumpToMatch = useCallback((match: DiffMatch) => stream.current?.jumpToMatch(match), [stream]);

  return (
    <div ref={pane} className="flex min-h-0 flex-1 flex-col">
      <div className="flex min-h-8 shrink-0 items-center gap-2 border-b border-border-seam bg-surface-recessed-solid py-0.5 pr-2 pl-3">
        {listButton}
        <span className="min-w-0 flex-1 text-[13px] leading-5 text-muted-foreground tabular-nums">
          {formatFileCount(plan.files.length)}
        </span>
        <LineDelta {...delta} />
        <ViewButtons isWrapped={isWrapped} toggleWrap={toggleWrap} {...style} />
      </div>
      <SectionRegistryContext value={registry}>
        <FilesSearch
          plan={plan}
          openedFolds={folds.map}
          getCurrentPath={getCurrentPath}
          screenRef={screenRef}
          scrollerHostRef={scrollerHost}
          registry={registry}
          onJumpToMatch={jumpToMatch}
        />
        <div ref={scrollerHost} className="flex min-h-0 flex-1 flex-col">
          <PageScroller>
            {style.isReady ? (
              <FileStream
                ref={stream}
                plan={plan}
                read={read}
                setRead={setRead}
                isWrapped={isWrapped}
                layout={style.diffStyle}
                initialPath={initialPath}
                folds={folds}
                onActiveChange={onActiveChange}
              />
            ) : null}
          </PageScroller>
        </div>
      </SectionRegistryContext>
    </div>
  );
}
