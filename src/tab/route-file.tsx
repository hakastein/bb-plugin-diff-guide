import { useMemo, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { Icon } from "@/components/ui/icon";
import { cn } from "@/lib/utils";
import { countDelta, selectFileLines } from "../domain/route-files";
import { CodeText } from "./components/code-text";
import { FileTitle, LineDelta } from "./components/file-info";
import { NoteList } from "./components/note-list";
import { useScrollAnchor } from "./components/page-scroller";
import { EditedLabel, ReadCheckbox } from "./components/progress";
import { toggleArea } from "./components/toggle-area";
import { ViewButtons } from "./components/view-buttons";
import type { RowAnchor } from "./diff-viewer/diff-viewer";
import { FoldedDiff } from "./diff/folded-diff";
import { KeyCode } from "./diff/key-code";
import { LoadedDiff } from "./diff/loaded-diff";
import { placeNotes } from "./diff/place-notes";
import { describeMove } from "./labels";
import type { RouteFile } from "./state/reading-plan";
import { useDiffStyle } from "./state/use-diff-style";
import type { ReadingSession } from "./state/use-reading-session";

const SURFACE = "bg-(--file-surface) [--file-surface:var(--background)] [--file-arrow:var(--subtle-foreground)]";
// The colors are inherited, so an element with an open diff in it must not have this, or every line would be restyled.
// The arrow takes its color from here too, because `group-hover` on it needs a `group` class on the card. That class
// makes Chromium restyle the whole card on hover for bb's `group-hover` rules, even after the class is removed.
const HOVER =
  "hover:[--file-surface:color-mix(in_oklab,var(--secondary)_45%,var(--background))] hover:[--file-arrow:var(--foreground)]";

interface RouteFileItemProps {
  item: RouteFile;
  session: ReadingSession;
}

export function RouteFileItem({ item, session }: RouteFileItemProps) {
  const { plan, read, setRead } = session;
  const { file, note, keyCode } = item;
  const box = useRef<HTMLDivElement>(null!);
  const style = useDiffStyle(box);
  const scrollAnchor = useScrollAnchor();
  const [opened, setOpened] = useState<{ anchor: RowAnchor | null } | null>(null);
  const isOpened = opened !== null;
  const notes = useMemo(
    () => (isOpened ? placeNotes(file, plan.routes, item.route) : null),
    [isOpened, file, plan.routes, item.route],
  );
  const whole = selectFileLines(file, [{ file: file.path, lines: null }]);
  const shown = opened ? whole : item;
  const delta = countDelta([shown]);
  const move = describeMove(file);
  const isRead = read.isRead(item);

  const close = () => {
    flushSync(() => setOpened(null));
    box.current.scrollIntoView({ block: "nearest" });
    // What the anchor keeps may stand below the closed card, and putting it back would push the card under the headers.
    scrollAnchor?.holdAbove(box.current);
  };
  const toggle = () => (opened ? close() : setOpened({ anchor: null }));
  const toggleRead = (checked: boolean) => {
    setRead([item], checked);
    if (checked && opened !== null) close();
  };
  return (
    <li>
      <div ref={box} className={cn("scroll-mt-(--route-header) overflow-clip rounded-md", SURFACE, !opened && HOVER)}>
        <div
          {...toggleArea(toggle)}
          className={cn(
            "flex cursor-pointer items-center bg-(--file-surface) pr-2",
            opened && "sticky top-(--route-header) z-10",
            opened && HOVER,
          )}
        >
          <button
            aria-expanded={opened !== null}
            onClick={toggle}
            className="flex min-w-0 flex-1 cursor-pointer items-start gap-2 rounded-md px-2 py-[5px] text-left focus-visible:ring-1 focus-visible:ring-ring focus-visible:outline-none focus-visible:ring-inset"
          >
            <Icon
              name="ChevronRight"
              className={cn(
                "mt-[3px] size-3.5 shrink-0 text-(--file-arrow) transition-transform",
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
          <div {...toggleArea(toggle)} className="cursor-pointer py-2 pr-4 pl-[30px]">
            <p className="max-w-[760px] text-[13px] leading-5 text-foreground">
              <CodeText text={note} />
            </p>
          </div>
        ) : null}
        {opened && notes ? (
          <>
            {notes.unplaced.length > 0 ? (
              <div {...toggleArea(toggle)} className={cn("cursor-pointer px-2 py-2 hover:bg-(--file-surface)", HOVER)}>
                <NoteList notes={notes.unplaced} />
              </div>
            ) : null}
            <LoadedDiff session={session} file={file}>
              {(diff) => (
                <div className="overflow-clip bg-background">
                  <FoldedDiff
                    session={session}
                    diff={diff}
                    layout={style.diffStyle}
                    notes={notes}
                    routeLines={item.lines}
                    anchor={opened.anchor}
                  />
                </div>
              )}
            </LoadedDiff>
          </>
        ) : keyCode ? (
          <div className="cursor-pointer">
            <KeyCode session={session} piece={keyCode} onPress={(anchor) => setOpened({ anchor })} />
          </div>
        ) : null}
      </div>
    </li>
  );
}
