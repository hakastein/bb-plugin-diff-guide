import { memo, useImperativeHandle, useMemo, type RefObject } from "react";
import type { ReadMarks } from "../../domain/read-marks";
import { useScrollAnchor } from "../components/page-scroller";
import type { ScrollAnchor } from "../components/scroll-anchor";
import { EMPTY_ROWS } from "../diff/diff-items";
import type { ReadingPlan } from "../state/reading-plan";
import type { DiffStyle } from "../state/use-diff-style";
import type { SetRead } from "../state/use-read-marks";
import { isFileRead } from "../state/use-reading-session";
import type { DiffMatch } from "./diff-search";
import { FileSection, type FileSectionActions } from "./file-section";
import { fileKey } from "./file-window";
import { useSectionRegistry } from "./section-registry";
import { useMountedWindow } from "./use-mounted-window";
import type { OpenedFolds } from "./use-opened-folds";
import { useStreamNavigation } from "./use-stream-navigation";

export interface FileStreamHandle {
  openFile(path: string): void;
  jumpToMatch(match: DiffMatch): void;
}

interface FileStreamProps {
  ref: RefObject<FileStreamHandle | null>;
  plan: ReadingPlan;
  read: ReadMarks;
  setRead: SetRead;
  isWrapped: boolean;
  layout: DiffStyle;
  initialPath: string | null;
  folds: OpenedFolds;
  onActiveChange(path: string): void;
}

export const FileStream = memo(function FileStream(props: FileStreamProps) {
  const scrollAnchor = useScrollAnchor();
  if (scrollAnchor === null) return null;
  return <ActiveFileStream {...props} scrollAnchor={scrollAnchor} />;
});

interface ActiveFileStreamProps extends FileStreamProps {
  scrollAnchor: ScrollAnchor;
}

function ActiveFileStream({
  ref,
  plan,
  read,
  setRead,
  isWrapped,
  layout,
  initialPath,
  folds,
  onActiveChange,
  scrollAnchor,
}: ActiveFileStreamProps) {
  const registry = useSectionRegistry();
  const fileByPath = useMemo(() => new Map(plan.files.map((item) => [item.file.path, item.file])), [plan.files]);

  const mountedWindow = useMountedWindow({
    files: plan.files,
    fileByPath,
    initialRead: read,
    scrollAnchor,
    registry,
    layout,
    isWrapped,
    onActiveChange,
    onClearFoldRows: folds.clearRows,
  });
  const navigation = useStreamNavigation({
    fileByPath,
    scrollAnchor,
    registry,
    mountedWindow,
    initialPath,
    isWrapped,
    onActiveChange,
  });

  useImperativeHandle(
    ref,
    () => ({
      openFile: navigation.openFile,
      jumpToMatch: navigation.jumpToMatch,
    }),
    [navigation.openFile, navigation.jumpToMatch],
  );

  const actions = useMemo<FileSectionActions>(
    () => ({
      setRead,
      collapse: mountedWindow.collapse,
      expand: mountedWindow.expand,
      openFoldRows: folds.openRows,
    }),
    [setRead, mountedWindow.collapse, mountedWindow.expand, folds.openRows],
  );

  return (
    <div className="pb-24">
      {plan.files.map((item) => {
        const { path } = item.file;
        const key = fileKey(item.file);
        // Keep a pending search target mounted even if ResizeObserver or scroll calls syncWindow before commit.
        const isMounted = mountedWindow.isMounted(path) || navigation.pendingPath === path;
        return (
          <FileSection
            key={path}
            item={item}
            plan={plan}
            // Pass false to unmounted placeholders so wrap toggles skip them via memo(FileSection).
            isWrapped={isMounted && isWrapped}
            isRead={isFileRead(read, item)}
            isEdited={item.parts.some((part) => read.isEdited(part))}
            layout={layout}
            isCollapsed={mountedWindow.collapsed.has(path)}
            isMounted={isMounted}
            measuredHeight={mountedWindow.getMeasuredHeight(item.file)}
            openedRows={folds.map.get(key) ?? EMPTY_ROWS}
            actions={actions}
          />
        );
      })}
    </div>
  );
}
