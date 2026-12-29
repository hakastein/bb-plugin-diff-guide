import {
  memo,
  useCallback,
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from "react";
import { flushSync } from "react-dom";
import { cn } from "@/lib/utils";
import { hasChangedLines, type ChangedFile } from "../domain/diff";
import type { ReadMarks } from "../domain/read-marks";
import { countDelta } from "../domain/route-files";
import { DiffFindBar } from "./components/diff-find-bar";
import { FileHeader, LineDelta } from "./components/file-info";
import { NoteList } from "./components/note-list";
import { Notice } from "./components/notice";
import { collapseCard, PageScroller, useScrollAnchor } from "./components/page-scroller";
import { Split } from "./components/split";
import { UnreadList } from "./components/unread-list";
import { ViewButtons } from "./components/view-buttons";
import { EMPTY_ROWS } from "./diff/diff-items";
import { FoldedDiff } from "./diff/folded-diff";
import { LoadedDiff } from "./diff/loaded-diff";
import { placeNotes } from "./diff/place-notes";
import { findCodeLine, revealMatchHorizontally, useSearchHighlights } from "./diff/search-highlights";
import { FileTree } from "./file-tree";
import { formatFileCount, getFileName } from "./labels";
import type { DiffMatch } from "./state/diff-search";
import {
  estimateDiffHeight,
  fileKey,
  findActiveFile,
  resolveFilePath,
  selectMountedFiles,
  type FileSectionBounds,
} from "./state/file-stream";
import type { PlannedFile, ReadingPlan, ReadingRoute } from "./state/reading-plan";
import { hideRead } from "./state/unread-first";
import { useDiffSearch } from "./state/use-diff-search";
import { useDiffStyle, type DiffStyle } from "./state/use-diff-style";
import type { SetRead } from "./state/use-read-marks";
import { isFileRead, type ReadingSession } from "./state/use-reading-session";

interface FileStreamHandle {
  openFile(path: string): void;
  jumpToMatch(match: DiffMatch): void;
}

interface FilesProps {
  session: ReadingSession;
  lastFile: RefObject<string | null>;
  screenRef: RefObject<HTMLDivElement | null>;
}

/** Every changed file in tree order as one continuous scroll. */
export function Files({ session, lastFile, screenRef }: FilesProps) {
  const { plan, read, setRead, isWrapped, toggleWrap } = session;
  const [isListOpen, setListOpen] = useState(false);
  const [activePath, setActivePath] = useState<string | null>(() => resolveFilePath(plan.files, lastFile.current));
  const [openedFolds, setOpenedFolds] = useState<ReadonlyMap<string, ReadonlySet<number>>>(() => new Map());
  const stream = useRef<FileStreamHandle | null>(null);

  const currentPath = resolveFilePath(plan.files, activePath);

  const onActiveChange = useCallback(
    (path: string) => {
      setActivePath(path);
      lastFile.current = path;
    },
    [lastFile],
  );

  const openFile = useCallback(
    (path: string) => {
      setActivePath(path);
      lastFile.current = path;
      setListOpen(false);
      stream.current?.openFile(path);
    },
    [lastFile],
  );

  const openFoldRows = useCallback((file: ChangedFile, added: readonly number[]) => {
    if (added.length === 0) return;
    const key = fileKey(file);
    setOpenedFolds((prev) => {
      const next = new Map(prev);
      next.set(key, (prev.get(key) ?? EMPTY_ROWS).union(new Set(added)));
      return next;
    });
  }, []);

  const clearFoldRows = useCallback((file: ChangedFile) => {
    const key = fileKey(file);
    setOpenedFolds((prev) => {
      if (!prev.has(key)) return prev;
      const next = new Map(prev);
      next.delete(key);
      return next;
    });
  }, []);

  const jumpToMatch = useCallback((match: DiffMatch) => {
    stream.current?.jumpToMatch(match);
  }, []);

  const search = useDiffSearch({
    plan,
    openedFolds,
    currentPath,
    screenRef,
    onJumpToMatch: jumpToMatch,
  });

  if (currentPath === null) return <Notice>В ветке нет изменений</Notice>;

  const findBar = search.isOpen ? (
    <DiffFindBar
      query={search.query}
      onQueryChange={search.setQuery}
      activeIndex={search.activeIndex}
      matchCount={search.matches.length}
      isLoading={search.isLoading}
      onStep={search.step}
      onClose={search.close}
      inputRef={search.inputRef}
    />
  ) : null;

  return (
    <Split
      id="files"
      label="Файлы"
      barTitle={getFileName(currentPath)}
      barCount={formatFileCount(plan.files.length)}
      isListOpen={isListOpen}
      onToggleList={() => setListOpen(!isListOpen)}
      list={
        <UnreadList items={plan.files} isRead={(item) => isFileRead(read, item)}>
          {(shown) => <FileTree files={shown} activePath={currentPath} read={read} onOpen={openFile} />}
        </UnreadList>
      }
    >
      {(listButton) => (
        <FilesPane plan={plan} isWrapped={isWrapped} toggleWrap={toggleWrap} listButton={listButton} findBar={findBar}>
          {(layout) => (
            <FileStream
              ref={stream}
              plan={plan}
              read={read}
              setRead={setRead}
              isWrapped={isWrapped}
              layout={layout}
              initialPath={lastFile.current}
              openedFolds={openedFolds}
              onActiveChange={onActiveChange}
              onOpenFoldRows={openFoldRows}
              onClearFoldRows={clearFoldRows}
              isFindOpen={search.isOpen}
              matches={search.matches}
              activeMatch={search.activeMatch}
            />
          )}
        </FilesPane>
      )}
    </Split>
  );
}

interface FilesPaneProps {
  plan: ReadingPlan;
  isWrapped: boolean;
  toggleWrap(): void;
  listButton: ReactNode;
  findBar: ReactNode;
  children(layout: DiffStyle): ReactNode;
}

function FilesPane({ plan, isWrapped, toggleWrap, listButton, findBar, children }: FilesPaneProps) {
  const pane = useRef<HTMLDivElement>(null!);
  const style = useDiffStyle(pane);
  const delta = useMemo(() => countDelta(plan.files), [plan.files]);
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
      {findBar}
      <PageScroller>{children(style.diffStyle)}</PageScroller>
    </div>
  );
}

interface FileStreamProps {
  ref: RefObject<FileStreamHandle | null>;
  plan: ReadingPlan;
  read: ReadMarks;
  setRead: SetRead;
  isWrapped: boolean;
  layout: DiffStyle;
  initialPath: string | null;
  openedFolds: ReadonlyMap<string, ReadonlySet<number>>;
  onActiveChange(path: string): void;
  onOpenFoldRows(file: ChangedFile, added: readonly number[]): void;
  onClearFoldRows(file: ChangedFile): void;
  isFindOpen: boolean;
  matches: readonly DiffMatch[];
  activeMatch: DiffMatch | null;
}

function FileStream({
  ref,
  plan,
  read,
  setRead,
  isWrapped,
  layout,
  initialPath,
  openedFolds,
  onActiveChange,
  onOpenFoldRows,
  onClearFoldRows,
  isFindOpen,
  matches,
  activeMatch,
}: FileStreamProps) {
  const scrollAnchor = useScrollAnchor();
  const [collapsed, setCollapsed] = useState<ReadonlySet<string>>(
    () => new Set(hideRead(plan.files, (item) => isFileRead(read, item)).hidden.map(({ file }) => file.path)),
  );
  const [mounted, setMounted] = useState<ReadonlySet<string>>(() => new Set());
  const [pendingMatch, setPendingMatch] = useState<DiffMatch | null>(null);
  const collapsedRef = useRef(collapsed);
  collapsedRef.current = collapsed;
  const mountedRef = useRef(mounted);
  mountedRef.current = mounted;

  const sections = useRef(new Map<string, HTMLElement>());
  const bodies = useRef(new Map<string, HTMLElement>());
  const measuredHeights = useRef(new Map<string, number>());
  const initialTarget = useRef<string | null>(initialPath);
  const isWrappedRef = useRef(isWrapped);
  isWrappedRef.current = isWrapped;
  const didToggleMount = useRef(false);

  const fileByPath = useMemo(() => new Map(plan.files.map((item) => [item.file.path, item.file])), [plan.files]);
  const fileByPathRef = useRef(fileByPath);
  fileByPathRef.current = fileByPath;

  const registerSection = useCallback((path: string, element: HTMLElement | null) => {
    if (element === null) sections.current.delete(path);
    else sections.current.set(path, element);
  }, []);

  const registerBody = useCallback((path: string, element: HTMLElement | null) => {
    if (element === null) bodies.current.delete(path);
    else bodies.current.set(path, element);
  }, []);

  const setFileCollapsed = useCallback(
    (path: string, isCollapsed: boolean) => {
      const file = fileByPathRef.current.get(path);
      if (isCollapsed) {
        if (file !== undefined) {
          measuredHeights.current.delete(fileKey(file));
          onClearFoldRows(file);
        }
        setPendingMatch((current) => (current?.path === path ? null : current));
      }
      setCollapsed((paths) => {
        if (paths.has(path) === isCollapsed) return paths;
        const next = new Set(paths);
        if (isCollapsed) next.add(path);
        else next.delete(path);
        return next;
      });
      if (isCollapsed) {
        setMounted((paths) => {
          if (!paths.has(path)) return paths;
          const next = new Set(paths);
          next.delete(path);
          return next;
        });
      } else if (file !== undefined && hasChangedLines(file)) {
        setMounted((paths) => {
          if (paths.has(path)) return paths;
          const next = new Set(paths);
          next.add(path);
          return next;
        });
      }
    },
    [onClearFoldRows],
  );

  const syncWindow = useCallback(
    (updateActive: boolean, pinnedPath: string | null = null) => {
      if (scrollAnchor === null) return;
      const { scroller } = scrollAnchor;
      const scrollerTop = scroller.getBoundingClientRect().top;
      const allBounds: FileSectionBounds[] = [];
      const openBounds: FileSectionBounds[] = [];
      for (const { file } of plan.files) {
        const element = sections.current.get(file.path);
        if (element === undefined) continue;
        const rect = element.getBoundingClientRect();
        const bounds: FileSectionBounds = {
          path: file.path,
          top: rect.top - scrollerTop,
          bottom: rect.bottom - scrollerTop,
        };
        allBounds.push(bounds);
        if (!collapsedRef.current.has(file.path) && hasChangedLines(file)) openBounds.push(bounds);
      }
      if (updateActive && !scrollAnchor.isPinned) {
        const nextActive = findActiveFile(allBounds);
        if (nextActive !== null) onActiveChange(nextActive);
      }
      const currentMounted = mountedRef.current;
      const nextMounted = selectMountedFiles(openBounds, scroller.clientHeight, currentMounted, pinnedPath);
      if (nextMounted === currentMounted) return;
      // Capture each leaving file's exact rendered height before unmounting so replacing it causes 0 px height delta.
      for (const path of currentMounted) {
        if (nextMounted.has(path)) continue;
        const file = fileByPathRef.current.get(path);
        const body = bodies.current.get(path);
        if (file !== undefined && body !== undefined) {
          const height = body.getBoundingClientRect().height;
          if (height > 0) measuredHeights.current.set(fileKey(file), height);
        }
      }
      mountedRef.current = nextMounted;
      setMounted(nextMounted);
    },
    [scrollAnchor, plan.files, onActiveChange],
  );

  const scrollToMatch = useCallback(
    (match: DiffMatch) => {
      const section = sections.current.get(match.path);
      if (section === undefined || scrollAnchor === null) return;
      const line = findCodeLine(section, match.row, match.side);
      const rowTarget = line?.closest(".diff-line") ?? line;
      if (rowTarget) scrollAnchor.scrollTo(rowTarget, Math.round(scrollAnchor.scroller.clientHeight / 3));
      else scrollAnchor.scrollTo(section, 0);
      syncWindow(false, match.path);
      if (line && !isWrappedRef.current) revealMatchHorizontally(line, match);
    },
    [scrollAnchor, syncWindow],
  );

  useImperativeHandle(
    ref,
    () => ({
      openFile(path) {
        flushSync(() => {
          setPendingMatch(null);
          setFileCollapsed(path, false);
        });
        const element = sections.current.get(path);
        if (element && scrollAnchor) scrollAnchor.scrollTo(element, 0);
        syncWindow(false, path);
      },
      jumpToMatch(match) {
        onActiveChange(match.path);
        const file = fileByPathRef.current.get(match.path);
        const section = sections.current.get(match.path);
        const isLineMounted =
          !collapsedRef.current.has(match.path) &&
          section !== undefined &&
          (file === undefined || !hasChangedLines(file) || findCodeLine(section, match.row, match.side) !== null);
        if (isLineMounted) {
          setPendingMatch(null);
          scrollToMatch(match);
          return;
        }
        if (collapsedRef.current.has(match.path)) setFileCollapsed(match.path, false);
        setPendingMatch(match);
      },
    }),
    [scrollAnchor, setFileCollapsed, syncWindow, onActiveChange, scrollToMatch],
  );

  useLayoutEffect(() => {
    if (scrollAnchor === null) return;
    if (initialTarget.current !== null) {
      const target = initialTarget.current;
      initialTarget.current = null;
      const element = sections.current.get(target);
      if (element) {
        scrollAnchor.scrollTo(element, 0);
        syncWindow(false, target);
        return;
      }
    }
    syncWindow(false);
  }, [scrollAnchor, syncWindow]);

  // Scroll after commit because jumpToMatch runs from effects, where flushSync cannot expand or mount the diff.
  useLayoutEffect(() => {
    if (pendingMatch === null || collapsed.has(pendingMatch.path)) return;
    setPendingMatch(null);
    scrollToMatch(pendingMatch);
  }, [pendingMatch, collapsed, scrollToMatch]);

  useEffect(() => {
    if (scrollAnchor === null) return;
    const { scroller } = scrollAnchor;
    const onScroll = () => syncWindow(true);
    let lastHeight = scroller.clientHeight;
    const observer = new ResizeObserver(() => {
      if (scroller.clientHeight === lastHeight) return;
      lastHeight = scroller.clientHeight;
      syncWindow(false);
    });
    scroller.addEventListener("scroll", onScroll, { passive: true });
    observer.observe(scroller);
    return () => {
      scroller.removeEventListener("scroll", onScroll);
      observer.disconnect();
    };
  }, [scrollAnchor, syncWindow]);

  useEffect(() => {
    syncWindow(false);
  }, [collapsed, syncWindow]);

  // Wait until after ScrollAnchor restores scrollTop on wrap/column toggles before checking for newly visible files.
  useEffect(() => {
    if (!didToggleMount.current) {
      didToggleMount.current = true;
      return;
    }
    const timer = setTimeout(() => syncWindow(false), 0);
    return () => clearTimeout(timer);
  }, [layout, isWrapped, syncWindow]);

  useSearchHighlights(scrollAnchor?.scroller ?? null, sections, isFindOpen, matches, activeMatch);

  return (
    <div className="pb-24">
      {plan.files.map((item) => {
        const { path } = item.file;
        const key = fileKey(item.file);
        return (
          <FileSection
            key={path}
            item={item}
            guideId={plan.guide.id}
            routes={plan.routes}
            isWrapped={isWrapped}
            isRead={isFileRead(read, item)}
            isEdited={item.parts.some((part) => read.isEdited(part))}
            setRead={setRead}
            layout={layout}
            isCollapsed={collapsed.has(path)}
            // Keep a pending search target mounted even if ResizeObserver or scroll calls syncWindow before commit.
            isMounted={mounted.has(path) || pendingMatch?.path === path}
            measuredHeight={measuredHeights.current.get(key)}
            openedRows={openedFolds.get(key) ?? EMPTY_ROWS}
            onSetCollapsed={setFileCollapsed}
            onOpenFoldRows={onOpenFoldRows}
            registerSection={registerSection}
            registerBody={registerBody}
          />
        );
      })}
    </div>
  );
}

interface FileSectionProps {
  item: PlannedFile;
  guideId: string;
  routes: readonly ReadingRoute[];
  isWrapped: boolean;
  isRead: boolean;
  isEdited: boolean;
  setRead: SetRead;
  layout: DiffStyle;
  isCollapsed: boolean;
  isMounted: boolean;
  measuredHeight: number | undefined;
  openedRows: ReadonlySet<number>;
  onSetCollapsed(path: string, isCollapsed: boolean): void;
  onOpenFoldRows(file: ChangedFile, added: readonly number[]): void;
  registerSection(path: string, element: HTMLElement | null): void;
  registerBody(path: string, element: HTMLElement | null): void;
}

const FileSection = memo(function FileSection({
  item,
  guideId,
  routes,
  isWrapped,
  isRead,
  isEdited,
  setRead,
  layout,
  isCollapsed,
  isMounted,
  measuredHeight,
  openedRows,
  onSetCollapsed,
  onOpenFoldRows,
  registerSection,
  registerBody,
}: FileSectionProps) {
  const { file } = item;
  const box = useRef<HTMLElement>(null!);
  const scrollAnchor = useScrollAnchor();
  const needsDiff = hasChangedLines(file);
  const lastReserved = useRef<{ version: string; height: number } | null>(null);

  useLayoutEffect(() => {
    registerSection(file.path, box.current);
    return () => registerSection(file.path, null);
  }, [registerSection, file.path]);

  const setBody = useCallback(
    (element: HTMLDivElement | null) => registerBody(file.path, element),
    [registerBody, file.path],
  );

  const onOpenRows = useCallback((added: readonly number[]) => onOpenFoldRows(file, added), [onOpenFoldRows, file]);

  const notes = useMemo(() => (isCollapsed ? null : placeNotes(file, routes)), [isCollapsed, file, routes]);
  const delta = useMemo(() => countDelta([item]), [item]);

  let reservedHeight: number | undefined;
  if (isCollapsed) {
    lastReserved.current = null;
  } else if (needsDiff) {
    if (measuredHeight !== undefined) {
      reservedHeight = measuredHeight;
      lastReserved.current = { version: file.version, height: measuredHeight };
    } else if (!isMounted && lastReserved.current?.version === file.version) {
      // Keep an offscreen file's placeholder height fixed across wrap and column toggles so only mounted viewers reflow.
      reservedHeight = lastReserved.current.height;
    } else {
      reservedHeight = estimateDiffHeight(file, layout, notes?.placed.length ?? 0, openedRows);
      lastReserved.current = { version: file.version, height: reservedHeight };
    }
  }

  const collapse = () => collapseCard(box.current, scrollAnchor, () => onSetCollapsed(file.path, true));
  const expand = () => {
    // Anchor at this file before it grows so it expands downward instead of pushing itself above the screen.
    scrollAnchor?.holdAbove(box.current);
    onSetCollapsed(file.path, false);
  };
  const toggle = () => (isCollapsed ? expand() : collapse());
  const toggleRead = (checked: boolean) => {
    setRead(item.parts, checked);
    if (checked && !isCollapsed) collapse();
  };

  return (
    <section ref={box} className="border-b border-border-seam">
      <FileHeader
        file={file}
        delta={delta}
        isExpanded={!isCollapsed}
        isEdited={isEdited}
        isRead={isRead}
        onToggle={toggle}
        onToggleRead={toggleRead}
        className={cn(
          "min-h-8 bg-surface-recessed-solid pr-1",
          !isCollapsed && "sticky top-0 z-10 border-b border-border-seam",
        )}
        buttonClassName="py-1.5 pr-2 pl-3"
      />
      {!isCollapsed && notes ? (
        <>
          {notes.unplaced.length > 0 ? (
            <NoteList notes={notes.unplaced} className="border-b border-border-seam px-4 py-2" />
          ) : null}
          {/* Permanent wrapper keeps `ScrollAnchor` from anchoring to an ephemeral loading `Notice`. */}
          <div ref={setBody} data-places style={!isMounted && needsDiff ? { minHeight: reservedHeight } : undefined}>
            {!needsDiff || isMounted ? (
              <LoadedDiff guideId={guideId} file={file} placeholderHeight={reservedHeight}>
                {(diff) => (
                  <FoldedDiff
                    routes={routes}
                    isWrapped={isWrapped}
                    diff={diff}
                    layout={layout}
                    notes={notes}
                    opened={openedRows}
                    onOpenRows={onOpenRows}
                  />
                )}
              </LoadedDiff>
            ) : null}
          </div>
        </>
      ) : null}
    </section>
  );
});
