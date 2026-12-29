import { createContext, useCallback, useContext, useMemo, useRef, type ReactNode, type RefObject } from "react";
import type { ReadMarks } from "../../domain/read-marks";
import { countDelta } from "../../domain/route-files";
import { LineDelta } from "../components/file-info";
import { PageScroller } from "../components/page-scroller";
import { ViewButtons } from "../components/view-buttons";
import { formatFileCount } from "../labels";
import type { ReadingPlan } from "../state/reading-plan";
import { useDiffStyle, type DiffStyle } from "../state/use-diff-style";
import type { SetRead } from "../state/use-read-marks";
import type { DiffMatch } from "./diff-search";
import { FileStream, type FileStreamHandle } from "./file-stream";
import { FilesFindBar, FilesSearchHighlights, FilesSearchProvider } from "./files-search";
import { SectionRegistry, SectionRegistryContext } from "./section-registry";
import { useOpenedFolds, type OpenedFolds } from "./use-opened-folds";

interface StreamSlotProps {
  isReady: boolean;
  stream: RefObject<FileStreamHandle | null>;
  plan: ReadingPlan;
  read: ReadMarks;
  setRead: SetRead;
  isWrapped: boolean;
  layout: DiffStyle;
  initialPath: string | null;
  folds: OpenedFolds;
  onActiveChange(path: string): void;
}

const StreamPropsContext = createContext<StreamSlotProps | null>(null);

function FileStreamSlot() {
  const props = useContext(StreamPropsContext);
  if (props === null || !props.isReady) return null;
  const { isReady: _isReady, stream, ...streamProps } = props;
  return <FileStream ref={stream} {...streamProps} />;
}

interface FilesPaneProps {
  stream: RefObject<FileStreamHandle | null>;
  plan: ReadingPlan;
  read: ReadMarks;
  setRead: SetRead;
  isWrapped: boolean;
  toggleWrap(): void;
  initialPath: string | null;
  lastFile: RefObject<string | null>;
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
  lastFile,
  screenRef,
  listButton,
  onActiveChange,
}: FilesPaneProps) {
  const pane = useRef<HTMLDivElement>(null!);
  const style = useDiffStyle(pane);
  const folds = useOpenedFolds();
  const registry = useMemo(() => new SectionRegistry(), []);
  const delta = useMemo(() => countDelta(plan.files), [plan.files]);
  const jumpToMatch = useCallback((match: DiffMatch) => stream.current?.jumpToMatch(match), [stream]);

  const streamProps = useMemo<StreamSlotProps>(
    () => ({
      isReady: style.isReady,
      stream,
      plan,
      read,
      setRead,
      isWrapped,
      layout: style.diffStyle,
      initialPath,
      folds,
      onActiveChange,
    }),
    [style.isReady, style.diffStyle, stream, plan, read, setRead, isWrapped, initialPath, folds, onActiveChange],
  );

  // Kept independent of listButton and streamProps so scroll, read marks, and wrap toggles skip FilesSearchProvider.
  const scrollerBody = useMemo(
    () => (
      <>
        <FilesFindBar />
        <PageScroller>
          <FileStreamSlot />
          <FilesSearchHighlights />
        </PageScroller>
      </>
    ),
    [],
  );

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
        <StreamPropsContext value={streamProps}>
          <FilesSearchProvider
            plan={plan}
            openedFolds={folds.map}
            lastFile={lastFile}
            screenRef={screenRef}
            onJumpToMatch={jumpToMatch}
          >
            {scrollerBody}
          </FilesSearchProvider>
        </StreamPropsContext>
      </SectionRegistryContext>
    </div>
  );
}
