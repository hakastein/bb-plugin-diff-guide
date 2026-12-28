import { useMemo, useRef, useState, type MouseEvent } from "react";
import { flushSync } from "react-dom";
import { Icon } from "@/components/ui/icon";
import { cn } from "@/lib/utils";
import { countDelta, selectFileLines } from "../domain/route-files";
import { CodeText } from "./components/code-text";
import { FileTitle, LineDelta } from "./components/file-info";
import { NoteList } from "./components/note-list";
import { EditedLabel, ReadCheckbox } from "./components/progress";
import { TINTED } from "./components/tinted";
import { toggleArea } from "./components/toggle-area";
import { ViewButtons } from "./components/view-buttons";
import { InlineDiff, type LineAnchor } from "./diff/inline-diff";
import { KeyCode } from "./diff/key-code";
import { LoadedDiff } from "./diff/loaded-diff";
import { readRowLine } from "./diff/paint-rows";
import { placeNotes } from "./diff/place-notes";
import { findFocus } from "./diff/route-focus";
import { describeMove } from "./labels";
import type { RouteFile } from "./state/reading-plan";
import { useDiffStyle } from "./state/use-diff-style";
import type { ReadingSession } from "./state/use-reading-session";

const SURFACE =
  "[--tint:transparent] has-[[data-toggle=file]:hover,[data-toggle=file]>button:focus-visible]:[--tint:color-mix(in_oklab,var(--secondary)_45%,transparent)]";

interface RouteFileItemProps {
  item: RouteFile;
  session: ReadingSession;
}

export function RouteFileItem({ item, session }: RouteFileItemProps) {
  const { plan, read, setRead } = session;
  const { file, note, keyCode } = item;
  const box = useRef<HTMLDivElement>(null!);
  const style = useDiffStyle(box);
  const [opened, setOpened] = useState<{ anchor: LineAnchor | null } | null>(null);
  const focus = useMemo(() => findFocus(item), [item]);
  const isOpened = opened !== null;
  const notes = useMemo(() => (isOpened ? placeNotes(file, plan.routes) : null), [isOpened, file, plan.routes]);
  const whole = selectFileLines(file, [{ file: file.path, lines: null }]);
  const shown = opened ? whole : item;
  const delta = countDelta([shown]);
  const move = describeMove(file);
  const isRead = read.isRead(item);

  const close = () => {
    flushSync(() => setOpened(null));
    box.current.scrollIntoView({ block: "nearest" });
  };
  const toggle = () => (opened ? close() : setOpened({ anchor: null }));
  const toggleRead = (checked: boolean) => {
    setRead([item], checked);
    if (checked && opened !== null) close();
  };
  const openFromCode = ({ nativeEvent, currentTarget }: MouseEvent) => {
    const root = currentTarget.querySelector("diffs-container")?.shadowRoot;
    const [selected] = (root && document.getSelection()?.getComposedRanges({ shadowRoots: [root] })) ?? [];
    if (selected && !selected.collapsed) return;
    const [pressed] = nativeEvent.composedPath();
    const row = pressed instanceof Element ? pressed.closest("[data-line]") : null;
    const line = row && readRowLine(row)?.changed;
    setOpened({ anchor: line ? { line, top: row.getBoundingClientRect().top } : null });
  };
  return (
    <li>
      <div ref={box} className={cn("group/file scroll-mt-(--route-header) overflow-clip rounded-md", TINTED, SURFACE)}>
        <div
          {...toggleArea("file", toggle)}
          className={cn(
            "flex cursor-pointer items-center pr-0.5",
            opened && [TINTED, "sticky top-(--route-header) z-10"],
          )}
        >
          <button
            aria-expanded={opened !== null}
            onClick={toggle}
            className="group/toggle flex min-w-0 flex-1 cursor-pointer items-start gap-2 p-2 text-left focus-visible:outline-none"
          >
            <Icon
              name="ChevronRight"
              className={cn(
                "mt-[3px] size-3.5 shrink-0 text-subtle-foreground transition-transform group-has-[[data-toggle=file]:hover]/file:text-foreground group-focus-visible/toggle:text-ring",
                opened && "rotate-90",
              )}
            />
            <span className="flex min-w-0 flex-1 flex-wrap items-baseline gap-x-3">
              <FileTitle file={file} />
              {move ? (
                <span className="max-w-full truncate text-[12px] leading-5 text-subtle-foreground">{move}</span>
              ) : null}
              {read.isEdited(item) ? <EditedLabel /> : null}
            </span>
            <LineDelta {...delta} />
          </button>
          {opened ? <ViewButtons {...session} {...style} /> : null}
          <ReadCheckbox checked={isRead} onChange={toggleRead} className="self-stretch" />
        </div>
        {note && !opened ? (
          <div {...toggleArea("file", toggle)} className="cursor-pointer pr-4 pb-3 pl-[30px]">
            <p className="max-w-[760px] text-[13px] leading-5 text-foreground">
              <CodeText text={note} />
            </p>
          </div>
        ) : null}
        {opened && notes ? (
          <>
            {notes.unplaced.length > 0 ? (
              <div {...toggleArea("file", toggle)} className="cursor-pointer px-2 pb-3">
                <NoteList notes={notes.unplaced} />
              </div>
            ) : null}
            <LoadedDiff session={session} file={file}>
              {(diff) => (
                <InlineDiff
                  session={session}
                  file={file}
                  diff={diff}
                  diffStyle={style.diffStyle}
                  focus={focus}
                  anchor={opened.anchor}
                  notes={notes}
                />
              )}
            </LoadedDiff>
          </>
        ) : keyCode ? (
          <div data-toggle="file" onClick={openFromCode} className="cursor-pointer">
            <KeyCode session={session} piece={keyCode} />
          </div>
        ) : null}
      </div>
    </li>
  );
}
