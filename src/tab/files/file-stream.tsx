import { memo, useCallback, useImperativeHandle, useMemo, type RefObject } from "react";
import type { ReadMarks } from "../../domain/read-marks";
import { collapseCard, useScrollAnchor } from "../components/page-scroller";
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
import { useCollapsedFiles } from "./use-collapsed-files";
import { useMountedWindow } from "./use-mounted-window";
import type { OpenedFolds } from "./use-opened-folds";
import { useStreamNavigation } from "./use-stream-navigation";

export interface FileStreamHandle {
  openFile(path: string): void;
  jumpToMatch(match: DiffMatch): void;
}

export interface FileStreamProps {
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

  const collapsed = useCollapsedFiles(plan.files, read);
  const mountedWindow = useMountedWindow({
    files: plan.files,
    fileByPath,
    scrollAnchor,
    registry,
    collapsed,
    layout,
    isWrapped,
    onActiveChange,
  });
  const navigation = useStreamNavigation({
    fileByPath,
    scrollAnchor,
    registry,
    collapsed,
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

  const { collapse: collapseState, expand: expandState } = collapsed;
  const { markCollapsed, markExpanded } = mountedWindow;
  const { cancelPending } = navigation;
  const { clearRows, openRows } = folds;

  const collapseFile = useCallback(
    (path: string) => {
      const apply = () => {
        const file = fileByPath.get(path);
        if (file !== undefined) clearRows(file);
        markCollapsed(path);
        cancelPending(path);
        collapseState(path);
      };
      const section = registry.getSection(path);
      if (section !== undefined) collapseCard(section, scrollAnchor, apply);
      else apply();
    },
    [fileByPath, clearRows, markCollapsed, cancelPending, collapseState, registry, scrollAnchor],
  );

  const expandFile = useCallback(
    (path: string) => {
      const section = registry.getSection(path);
      // Anchor at this file before it grows so it expands downward instead of pushing itself above the screen.
      if (section !== undefined) scrollAnchor.holdAbove(section);
      expandState(path);
      markExpanded(path);
    },
    [registry, scrollAnchor, expandState, markExpanded],
  );

  const actions = useMemo<FileSectionActions>(
    () => ({ setRead, collapse: collapseFile, expand: expandFile, openFoldRows: openRows }),
    [setRead, collapseFile, expandFile, openRows],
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
            isCollapsed={collapsed.isCollapsed(path)}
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
