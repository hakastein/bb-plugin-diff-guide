import {
  memo,
  useCallback,
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
  type RefObject,
} from "react";
import { flushSync } from "react-dom";
import { useRpc } from "@get-bb/plugin-sdk/app";
import { cn } from "@/lib/utils";
import { hasChangedLines, type ChangedFile } from "../domain/diff";
import type { ReadMarks } from "../domain/read-marks";
import { countDelta } from "../domain/route-files";
import type { tabContract } from "../rpc/contract";
import { DiffFindBar } from "./components/diff-find-bar";
import { FileHeader, LineDelta } from "./components/file-info";
import { NoteList } from "./components/note-list";
import { Notice } from "./components/notice";
import { collapseCard, PageScroller, useScrollAnchor } from "./components/page-scroller";
import { Split } from "./components/split";
import { UnreadList } from "./components/unread-list";
import { ViewButtons } from "./components/view-buttons";
import { FoldedDiff } from "./diff/folded-diff";
import { LoadedDiff } from "./diff/loaded-diff";
import { placeNotes } from "./diff/place-notes";
import { revealMatchHorizontally, useSearchHighlights } from "./diff/search-highlights";
import { FileTree } from "./file-tree";
import { formatFileCount, getFileName } from "./labels";
import {
  findMatchesInFile,
  isFindShortcut,
  pickInitialMatch,
  stepMatchIndex,
  type DiffMatch,
} from "./state/diff-search";
import {
  estimateDiffHeight,
  findActiveFile,
  resolveFilePath,
  selectMountedFiles,
  type FileSectionBounds,
} from "./state/file-stream";
import type { PlannedFile, ReadingPlan, ReadingRoute } from "./state/reading-plan";
import { hideRead } from "./state/unread-first";
import { useDiffStyle, type DiffStyle } from "./state/use-diff-style";
import { getCachedDiff, loadFileDiff } from "./state/use-file-diff";
import type { SetRead } from "./state/use-read-marks";
import { isFileRead, type ReadingSession } from "./state/use-reading-session";

const SEARCH_LOAD_CONCURRENCY = 4;
const MAX_FIND_SEED_LENGTH = 120;
const EMPTY_ROWS: ReadonlySet<number> = new Set();
const EMPTY_MATCHES: readonly DiffMatch[] = [];

interface FileStreamHandle {
  openFile(path: string): void;
  jumpToMatch(match: DiffMatch): void;
  getOpenedRows(path: string): ReadonlySet<number> | undefined;
}

interface FilesProps {
  session: ReadingSession;
  lastFile: RefObject<string | null>;
  screenRef: RefObject<HTMLDivElement | null>;
  keyDownRef: RefObject<((event: KeyboardEvent<HTMLDivElement>) => void) | null>;
}

/** Every changed file in tree order as one continuous scroll. */
export function Files({ session, lastFile, screenRef, keyDownRef }: FilesProps) {
  const { plan, read, setRead, isWrapped, toggleWrap } = session;
  const rpc = useRpc<typeof tabContract>();
  const [isListOpen, setListOpen] = useState(false);
  const [activePath, setActivePath] = useState<string | null>(() => resolveFilePath(plan.files, lastFile.current));
  const [isFindOpen, setFindOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [activeMatchIndex, setActiveMatchIndex] = useState(-1);
  const [isSearchLoading, setSearchLoading] = useState(false);
  const [loadedRevision, setLoadedRevision] = useState(0);
  const [foldVersion, setFoldVersion] = useState(0);
  const findInput = useRef<HTMLInputElement>(null);
  const stream = useRef<FileStreamHandle | null>(null);
  const activeMatchRef = useRef<DiffMatch | null>(null);
  const pendingInitialJump = useRef(false);

  const currentPath = resolveFilePath(plan.files, activePath);
  const currentPathRef = useRef(currentPath);
  currentPathRef.current = currentPath;

  const orderedPaths = useMemo(() => plan.files.map(({ file }) => file.path), [plan.files]);

  const onActiveChange = useCallback(
    (path: string) => {
      setActivePath(path);
      lastFile.current = path;
    },
    [lastFile],
  );

  const onFoldsChange = useCallback(() => {
    setFoldVersion((count) => count + 1);
  }, []);

  const openFile = useCallback(
    (path: string) => {
      setActivePath(path);
      lastFile.current = path;
      setListOpen(false);
      stream.current?.openFile(path);
    },
    [lastFile],
  );

  useEffect(() => {
    if (!isFindOpen) {
      setSearchLoading(false);
      return;
    }
    const unloaded = plan.files
      .map(({ file }) => file)
      .filter((file) => hasChangedLines(file) && getCachedDiff(plan.guide.id, file) === undefined);
    if (unloaded.length === 0) {
      setSearchLoading(false);
      return;
    }
    let cancelled = false;
    let nextIndex = 0;
    setSearchLoading(true);
    const worker = async () => {
      while (!cancelled) {
        const file = unloaded[nextIndex++];
        if (file === undefined) return;
        try {
          await loadFileDiff(rpc, plan.guide.id, file);
          if (!cancelled) setLoadedRevision((count) => count + 1);
        } catch {
          // Skip unreadable patches so the rest of the branch remains searchable.
        }
      }
    };
    const workers = Array.from({ length: Math.min(SEARCH_LOAD_CONCURRENCY, unloaded.length) }, worker);
    void Promise.all(workers).then(() => {
      if (!cancelled) setSearchLoading(false);
    });
    return () => {
      cancelled = true;
    };
  }, [isFindOpen, rpc, plan.guide.id, plan.files]);

  const matches = useMemo((): readonly DiffMatch[] => {
    if (!isFindOpen || query.length === 0) return EMPTY_MATCHES;
    const found: DiffMatch[] = [];
    for (const { file } of plan.files) {
      if (!hasChangedLines(file)) continue;
      const diff = getCachedDiff(plan.guide.id, file);
      if (diff === undefined) continue;
      found.push(...findMatchesInFile(diff, query, stream.current?.getOpenedRows(file.path)));
    }
    return found;
  }, [isFindOpen, query, plan.guide.id, plan.files, loadedRevision, foldVersion]);

  useEffect(() => {
    if (!isFindOpen || query.length === 0) {
      setActiveMatchIndex(-1);
      activeMatchRef.current = null;
      pendingInitialJump.current = false;
      return;
    }
    if (matches.length === 0) {
      setActiveMatchIndex(-1);
      activeMatchRef.current = null;
      return;
    }
    if (pendingInitialJump.current) {
      pendingInitialJump.current = false;
      const nextIndex = pickInitialMatch(matches, orderedPaths, currentPathRef.current);
      const match = matches[nextIndex] ?? null;
      setActiveMatchIndex(nextIndex);
      activeMatchRef.current = match;
      if (match !== null) stream.current?.jumpToMatch(match);
      return;
    }
    const kept = activeMatchRef.current;
    if (kept !== null) {
      const keptIndex = matches.findIndex((item) => isSameMatch(item, kept));
      if (keptIndex >= 0) {
        setActiveMatchIndex(keptIndex);
        return;
      }
    }
    setActiveMatchIndex(-1);
    activeMatchRef.current = null;
  }, [isFindOpen, query, matches, orderedPaths]);

  const onQueryChange = useCallback((nextQuery: string) => {
    setQuery(nextQuery);
    pendingInitialJump.current = nextQuery.length > 0;
    if (nextQuery.length === 0) {
      setActiveMatchIndex(-1);
      activeMatchRef.current = null;
    }
  }, []);

  const stepMatch = useCallback(
    (direction: 1 | -1) => {
      if (matches.length === 0) return;
      pendingInitialJump.current = false;
      const nextIndex =
        activeMatchIndex === -1 && direction === 1
          ? pickInitialMatch(matches, orderedPaths, currentPathRef.current)
          : stepMatchIndex(matches.length, activeMatchIndex, direction);
      const match = matches[nextIndex] ?? null;
      setActiveMatchIndex(nextIndex);
      activeMatchRef.current = match;
      if (match !== null) stream.current?.jumpToMatch(match);
    },
    [matches, activeMatchIndex, orderedPaths],
  );

  const openFind = useCallback(() => {
    if (plan.files.length === 0) return;
    const seed = readFindSeed(screenRef.current);
    if (seed !== null) {
      setQuery(seed);
      pendingInitialJump.current = true;
    }
    flushSync(() => setFindOpen(true));
    findInput.current?.focus({ preventScroll: true });
    findInput.current?.select();
  }, [plan.files.length, screenRef]);

  const closeFind = useCallback(() => {
    setFindOpen(false);
    setActiveMatchIndex(-1);
    activeMatchRef.current = null;
    pendingInitialJump.current = false;
    screenRef.current?.focus({ preventScroll: true });
  }, [screenRef]);

  useLayoutEffect(() => {
    keyDownRef.current = (event) => {
      if (isFindShortcut(event.nativeEvent)) {
        event.preventDefault();
        event.stopPropagation();
        event.nativeEvent.stopPropagation();
        openFind();
        return;
      }
      if (!isFindOpen) return;
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        event.nativeEvent.stopPropagation();
        closeFind();
        return;
      }
      const isF3 = event.key === "F3" && !event.ctrlKey && !event.metaKey && !event.altKey;
      const isFindNext =
        (event.metaKey || event.ctrlKey) && !event.altKey && (event.code === "KeyG" || event.key.toLowerCase() === "g");
      if (isF3 || isFindNext) {
        event.preventDefault();
        event.stopPropagation();
        event.nativeEvent.stopPropagation();
        stepMatch(event.shiftKey ? -1 : 1);
      }
    };
    return () => {
      keyDownRef.current = null;
    };
  }, [keyDownRef, isFindOpen, openFind, closeFind, stepMatch]);

  if (currentPath === null) return <Notice>В ветке нет изменений</Notice>;

  const activeMatch = activeMatchIndex >= 0 ? (matches[activeMatchIndex] ?? null) : null;
  const findBar = isFindOpen ? (
    <DiffFindBar
      query={query}
      onQueryChange={onQueryChange}
      activeIndex={activeMatchIndex}
      matchCount={matches.length}
      isLoading={isSearchLoading}
      onStep={stepMatch}
      onClose={closeFind}
      inputRef={findInput}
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
              onActiveChange={onActiveChange}
              onFoldsChange={onFoldsChange}
              isFindOpen={isFindOpen}
              matches={matches}
              activeMatch={activeMatch}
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
  onActiveChange(path: string): void;
  onFoldsChange(): void;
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
  onActiveChange,
  onFoldsChange,
  isFindOpen,
  matches,
  activeMatch,
}: FileStreamProps) {
  const scrollAnchor = useScrollAnchor();
  const [collapsed, setCollapsed] = useState<ReadonlySet<string>>(
    () => new Set(hideRead(plan.files, (item) => isFileRead(read, item)).hidden.map(({ file }) => file.path)),
  );
  const [mounted, setMounted] = useState<ReadonlySet<string>>(() => new Set());
  const collapsedRef = useRef(collapsed);
  collapsedRef.current = collapsed;
  const mountedRef = useRef(mounted);
  mountedRef.current = mounted;

  const sections = useRef(new Map<string, HTMLElement>());
  const bodies = useRef(new Map<string, HTMLElement>());
  const measuredHeights = useRef(new Map<string, number>());
  const openedRowsByPath = useRef(new Map<string, ReadonlySet<number>>());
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

  const setFileCollapsed = useCallback((path: string, isCollapsed: boolean) => {
    const file = fileByPathRef.current.get(path);
    if (isCollapsed && file !== undefined) measuredHeights.current.delete(heightKey(file));
    setCollapsed((paths) => {
      if (paths.has(path) === isCollapsed) return paths;
      const next = new Set(paths);
      if (isCollapsed) next.add(path);
      else next.delete(path);
      collapsedRef.current = next;
      return next;
    });
    if (isCollapsed) {
      setMounted((paths) => {
        if (!paths.has(path)) return paths;
        const next = new Set(paths);
        next.delete(path);
        mountedRef.current = next;
        return next;
      });
    } else if (file !== undefined && hasChangedLines(file)) {
      setMounted((paths) => {
        if (paths.has(path)) return paths;
        const next = new Set(paths);
        next.add(path);
        mountedRef.current = next;
        return next;
      });
    }
  }, []);

  const mountPath = useCallback((path: string) => {
    const file = fileByPathRef.current.get(path);
    if (file === undefined || !hasChangedLines(file)) return;
    setMounted((paths) => {
      if (paths.has(path)) return paths;
      const next = new Set(paths);
      next.add(path);
      mountedRef.current = next;
      return next;
    });
  }, []);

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
          if (height > 0) measuredHeights.current.set(heightKey(file), height);
        }
      }
      mountedRef.current = nextMounted;
      setMounted(nextMounted);
    },
    [scrollAnchor, plan.files, onActiveChange],
  );

  const onOpenedRowsChange = useCallback(
    (path: string, rows: ReadonlySet<number>) => {
      const prev = openedRowsByPath.current.get(path);
      if (rows.size === 0) {
        if (prev === undefined) return;
        openedRowsByPath.current.delete(path);
      } else {
        if (prev === rows) return;
        openedRowsByPath.current.set(path, rows);
      }
      onFoldsChange();
    },
    [onFoldsChange],
  );

  useImperativeHandle(
    ref,
    () => ({
      openFile(path) {
        flushSync(() => {
          setFileCollapsed(path, false);
          mountPath(path);
        });
        const element = sections.current.get(path);
        if (element && scrollAnchor) scrollAnchor.scrollTo(element, 0);
        syncWindow(false, path);
      },
      jumpToMatch(match) {
        onActiveChange(match.path);
        flushSync(() => {
          setFileCollapsed(match.path, false);
          mountPath(match.path);
        });
        const section = sections.current.get(match.path);
        if (section && scrollAnchor) {
          const line = section.querySelector<HTMLElement>(
            `.diff-code-line[data-row="${match.row}"][data-side="${match.side}"]`,
          );
          const rowTarget = line?.closest(".diff-line") ?? line;
          if (rowTarget) scrollAnchor.scrollTo(rowTarget, Math.round(scrollAnchor.scroller.clientHeight / 3));
          else scrollAnchor.scrollTo(section, 0);
          syncWindow(false, match.path);
          if (line && !isWrappedRef.current) revealMatchHorizontally(line, match);
        }
      },
      getOpenedRows(path) {
        return openedRowsByPath.current.get(path);
      },
    }),
    [scrollAnchor, setFileCollapsed, mountPath, syncWindow, onActiveChange],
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
            isMounted={mounted.has(path)}
            measuredHeight={measuredHeights.current.get(heightKey(item.file))}
            onSetCollapsed={setFileCollapsed}
            onOpenedRowsChange={onOpenedRowsChange}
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
  onSetCollapsed(path: string, isCollapsed: boolean): void;
  onOpenedRowsChange(path: string, rows: ReadonlySet<number>): void;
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
  onSetCollapsed,
  onOpenedRowsChange,
  registerSection,
  registerBody,
}: FileSectionProps) {
  const { file } = item;
  const box = useRef<HTMLElement>(null!);
  const scrollAnchor = useScrollAnchor();
  const needsDiff = hasChangedLines(file);
  const [openedState, setOpenedState] = useState<{ version: string; rows: ReadonlySet<number> }>(() => ({
    version: file.version,
    rows: EMPTY_ROWS,
  }));
  const openedRows = !isCollapsed && openedState.version === file.version ? openedState.rows : EMPTY_ROWS;
  const lastReserved = useRef<{ version: string; height: number } | null>(null);

  useLayoutEffect(() => {
    registerSection(file.path, box.current);
    return () => registerSection(file.path, null);
  }, [registerSection, file.path]);

  const setBody = useCallback(
    (element: HTMLDivElement | null) => registerBody(file.path, element),
    [registerBody, file.path],
  );

  useEffect(() => {
    if (isCollapsed && openedState.rows.size > 0) {
      setOpenedState({ version: file.version, rows: EMPTY_ROWS });
    }
  }, [isCollapsed, openedState.rows.size, file.version]);

  useEffect(() => {
    onOpenedRowsChange(file.path, openedRows);
  }, [file.path, openedRows, onOpenedRowsChange]);

  useEffect(() => () => onOpenedRowsChange(file.path, EMPTY_ROWS), [file.path, onOpenedRowsChange]);

  const onOpenRows = useCallback(
    (added: readonly number[]) => {
      setOpenedState((prev) => {
        const base = prev.version === file.version ? prev.rows : EMPTY_ROWS;
        return { version: file.version, rows: base.union(new Set(added)) };
      });
    },
    [file.version],
  );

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

function heightKey({ path, version }: ChangedFile): string {
  return `${path}\0${version}`;
}

function isSameMatch(a: DiffMatch, b: DiffMatch): boolean {
  return a.path === b.path && a.row === b.row && a.side === b.side && a.start === b.start && a.end === b.end;
}

function readFindSeed(container: HTMLElement | null): string | null {
  if (container === null) return null;
  if (document.activeElement instanceof Element && document.activeElement.closest('[role="search"]')) return null;
  const selection = document.getSelection();
  if (!selection || selection.isCollapsed || selection.rangeCount === 0) return null;
  const range = selection.getRangeAt(0);
  if (!container.contains(range.commonAncestorContainer)) return null;
  const text = selection.toString();
  if (text.length === 0 || text.length > MAX_FIND_SEED_LENGTH || /[\r\n]/.test(text)) return null;
  return text;
}
