import {
  memo,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from "react";
import { flushSync } from "react-dom";
import { Icon } from "@/components/ui/icon";
import { cn } from "@/lib/utils";
import { hasChangedLines } from "../domain/diff";
import { countDelta } from "../domain/route-files";
import { FileTitle, LineDelta } from "./components/file-info";
import { NoteList } from "./components/note-list";
import { Notice } from "./components/notice";
import { PageScroller, useScrollAnchor, useScroller } from "./components/page-scroller";
import { EditedLabel, ReadCheckbox } from "./components/progress";
import { Split } from "./components/split";
import { toggleArea } from "./components/toggle-area";
import { UnreadList } from "./components/unread-list";
import { ViewButtons } from "./components/view-buttons";
import { FoldedDiff } from "./diff/folded-diff";
import { LoadedDiff } from "./diff/loaded-diff";
import { placeNotes } from "./diff/place-notes";
import { FileTree } from "./file-tree";
import { describeMove, formatFileCount, getFileName } from "./labels";
import { findActiveFile, type FileSectionRect } from "./state/file-stream";
import type { PlannedFile } from "./state/reading-plan";
import { hideRead } from "./state/unread-first";
import { useDiffStyle, type DiffStyle } from "./state/use-diff-style";
import { isFileRead, type ReadingSession } from "./state/use-reading-session";

/** A file loads its diff when it first comes this near the scroller's viewport. */
const LOAD_MARGIN = "1500px 0px";

/** Every changed file in tree order as one continuous scroll. */
export function Files({ session }: { session: ReadingSession }) {
  const { plan, read, getLastFile, rememberFile } = session;
  const [isListOpen, setListOpen] = useState(false);
  const [activePath, setActivePath] = useState<string | null>(() => {
    const last = getLastFile();
    return last !== null && plan.files.some(({ file }) => file.path === last)
      ? last
      : (plan.files[0]?.file.path ?? null);
  });
  const [collapsed, setCollapsed] = useState<ReadonlySet<string>>(
    () => new Set(hideRead(plan.files, (item) => isFileRead(read, item)).hidden.map(({ file }) => file.path)),
  );
  const scrollToFile = useRef<((path: string) => void) | null>(null);

  const setFileCollapsed = useCallback((path: string, isCollapsed: boolean) => {
    setCollapsed((paths) => {
      if (paths.has(path) === isCollapsed) return paths;
      const next = new Set(paths);
      if (isCollapsed) next.add(path);
      else next.delete(path);
      return next;
    });
  }, []);

  const onActiveChange = useCallback(
    (path: string) => {
      setActivePath(path);
      rememberFile(path);
    },
    [rememberFile],
  );

  const openFile = useCallback(
    (path: string) => {
      setActivePath(path);
      rememberFile(path);
      setListOpen(false);
      flushSync(() => setFileCollapsed(path, false));
      scrollToFile.current?.(path);
    },
    [rememberFile, setFileCollapsed],
  );

  if (plan.files.length === 0) return <Notice>В ветке нет изменений</Notice>;
  const currentPath =
    activePath !== null && plan.files.some(({ file }) => file.path === activePath)
      ? activePath
      : plan.files[0]!.file.path;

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
        <FilesPane
          session={session}
          listButton={listButton}
          collapsed={collapsed}
          onSetCollapsed={setFileCollapsed}
          onActiveChange={onActiveChange}
          scrollToFile={scrollToFile}
        />
      )}
    </Split>
  );
}

interface FilesPaneProps {
  session: ReadingSession;
  listButton: ReactNode;
  collapsed: ReadonlySet<string>;
  onSetCollapsed(path: string, isCollapsed: boolean): void;
  onActiveChange(path: string): void;
  scrollToFile: RefObject<((path: string) => void) | null>;
}

function FilesPane({ session, listButton, collapsed, onSetCollapsed, onActiveChange, scrollToFile }: FilesPaneProps) {
  const { plan } = session;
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
        <ViewButtons {...session} {...style} />
      </div>
      <PageScroller>
        <FileStream
          session={session}
          layout={style.diffStyle}
          collapsed={collapsed}
          onSetCollapsed={onSetCollapsed}
          onActiveChange={onActiveChange}
          scrollToFile={scrollToFile}
        />
      </PageScroller>
    </div>
  );
}

interface FileStreamProps {
  session: ReadingSession;
  layout: DiffStyle;
  collapsed: ReadonlySet<string>;
  onSetCollapsed(path: string, isCollapsed: boolean): void;
  onActiveChange(path: string): void;
  scrollToFile: RefObject<((path: string) => void) | null>;
}

function FileStream({ session, layout, collapsed, onSetCollapsed, onActiveChange, scrollToFile }: FileStreamProps) {
  const { plan, getLastFile } = session;
  const scrollAnchor = useScrollAnchor();
  const sections = useRef(new Map<string, HTMLElement>());
  const initialTarget = useRef<string | null>(getLastFile());

  const registerSection = useCallback((path: string, element: HTMLElement | null) => {
    if (element === null) sections.current.delete(path);
    else sections.current.set(path, element);
  }, []);

  useLayoutEffect(() => {
    scrollToFile.current = (path) => {
      const element = sections.current.get(path);
      if (element) scrollAnchor?.scrollTo(element);
    };
    return () => {
      scrollToFile.current = null;
    };
  }, [scrollAnchor, scrollToFile]);

  useEffect(() => {
    if (scrollAnchor === null) return;
    const { scroller } = scrollAnchor;
    const onScroll = () => {
      if (scrollAnchor.isPinned) return;
      const scrollerTop = scroller.getBoundingClientRect().top;
      const rects: FileSectionRect[] = [];
      for (const { file } of plan.files) {
        const element = sections.current.get(file.path);
        if (element) rects.push({ path: file.path, bottom: element.getBoundingClientRect().bottom - scrollerTop });
      }
      const next = findActiveFile(rects);
      if (next !== null) onActiveChange(next);
    };
    scroller.addEventListener("scroll", onScroll, { passive: true });
    return () => scroller.removeEventListener("scroll", onScroll);
  }, [scrollAnchor, plan.files, onActiveChange]);

  useEffect(() => {
    if (scrollAnchor === null || initialTarget.current === null) return;
    const target = initialTarget.current;
    initialTarget.current = null;
    const element = sections.current.get(target);
    if (element) scrollAnchor.scrollTo(element);
  }, [scrollAnchor]);

  return (
    <div className="pb-24">
      {plan.files.map((item) => (
        <FileSection
          key={item.file.path}
          item={item}
          session={session}
          layout={layout}
          isCollapsed={collapsed.has(item.file.path)}
          onSetCollapsed={onSetCollapsed}
          registerSection={registerSection}
        />
      ))}
    </div>
  );
}

interface FileSectionProps {
  item: PlannedFile;
  session: ReadingSession;
  layout: DiffStyle;
  isCollapsed: boolean;
  onSetCollapsed(path: string, isCollapsed: boolean): void;
  registerSection(path: string, element: HTMLElement | null): void;
}

const FileSection = memo(function FileSection({
  item,
  session,
  layout,
  isCollapsed,
  onSetCollapsed,
  registerSection,
}: FileSectionProps) {
  const { plan, read, setRead } = session;
  const { file } = item;
  const box = useRef<HTMLElement>(null!);
  const scrollAnchor = useScrollAnchor();
  const scroller = useScroller();
  const needsDiff = hasChangedLines(file);
  const [isNear, setNear] = useState(false);

  useLayoutEffect(() => {
    registerSection(file.path, box.current);
    return () => registerSection(file.path, null);
  }, [registerSection, file.path]);

  useEffect(() => {
    // Wait until `PageScroller` mounts `scroller`, because `root: null` would observe the window viewport.
    if (isCollapsed || !needsDiff || isNear || scroller === null) return;
    const observer = new IntersectionObserver(([entry]) => entry?.isIntersecting && setNear(true), {
      root: scroller,
      rootMargin: LOAD_MARGIN,
    });
    observer.observe(box.current);
    return () => observer.disconnect();
  }, [isCollapsed, needsDiff, isNear, scroller]);

  const notes = useMemo(() => (isCollapsed ? null : placeNotes(file, plan.routes)), [isCollapsed, file, plan.routes]);
  const delta = useMemo(() => countDelta([item]), [item]);
  const move = describeMove(file);
  const isRead = isFileRead(read, item);
  const isEdited = item.parts.some((part) => read.isEdited(part));

  const collapse = () => {
    flushSync(() => onSetCollapsed(file.path, true));
    box.current.scrollIntoView({ block: "nearest" });
    // What the anchor keeps may stand below the closed file, and putting it back would push the header off screen.
    scrollAnchor?.holdAbove(box.current);
  };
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

  // The `group` class stays on the button, because Chromium restyles every diff line inside on ancestor hover.
  return (
    <section ref={box} className="border-b border-border-seam">
      <div
        {...toggleArea(toggle)}
        className={cn(
          "flex min-h-8 cursor-pointer items-center bg-surface-recessed-solid pr-1",
          !isCollapsed && "sticky top-0 z-10 border-b border-border-seam",
        )}
      >
        <button
          aria-expanded={!isCollapsed}
          onClick={toggle}
          className="group/toggle flex min-w-0 flex-1 cursor-pointer items-start gap-2 py-1.5 pr-2 pl-3 text-left focus-visible:outline-none"
        >
          <Icon
            name="ChevronRight"
            className={cn(
              "mt-[3px] size-3.5 shrink-0 text-subtle-foreground transition-transform group-hover/toggle:text-foreground group-focus-visible/toggle:text-ring",
              !isCollapsed && "rotate-90",
            )}
          />
          <span className="flex min-w-0 flex-1 flex-wrap items-baseline gap-x-3 group-focus-visible/toggle:underline">
            <FileTitle file={file} />
            {move ? (
              <span className="max-w-full truncate text-[12px] leading-5 text-subtle-foreground">{move}</span>
            ) : null}
            {isEdited ? <EditedLabel /> : null}
          </span>
          <LineDelta {...delta} />
        </button>
        <ReadCheckbox checked={isRead} onChange={toggleRead} className="self-stretch" />
      </div>
      {!isCollapsed && notes ? (
        <>
          {notes.unplaced.length > 0 ? (
            <NoteList notes={notes.unplaced} className="border-b border-border-seam px-4 py-2" />
          ) : null}
          {/* Permanent wrapper keeps `ScrollAnchor` from anchoring to an ephemeral loading `Notice`. */}
          <div data-places>
            {!needsDiff || isNear ? (
              <LoadedDiff session={session} file={file}>
                {(diff) => <FoldedDiff session={session} diff={diff} layout={layout} notes={notes} />}
              </LoadedDiff>
            ) : (
              <Notice>Загрузка…</Notice>
            )}
          </div>
        </>
      ) : null}
    </section>
  );
});
