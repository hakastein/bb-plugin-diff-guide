import { useMemo, useRef, useState } from "react";
import { cn } from "@/lib/utils";
import { countDelta, selectFileLines } from "../domain/route-files";
import { CodeText } from "./components/code-text";
import { FileHeader } from "./components/file-info";
import { NoteList } from "./components/note-list";
import { collapseCard, useScrollAnchor } from "./components/page-scroller";
import { toggleArea } from "./components/toggle-area";
import { ViewButtons } from "./components/view-buttons";
import type { RowAnchor } from "./diff-viewer/diff-viewer";
import { FoldedDiff } from "./diff/folded-diff";
import { KeyCode } from "./diff/key-code";
import { LoadedDiff } from "./diff/loaded-diff";
import { placeNotes } from "./diff/place-notes";
import type { RouteFile } from "./state/reading-plan";
import { useDiffStyle } from "./state/use-diff-style";
import type { ReadingSession } from "./state/use-reading-session";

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
  const isRead = read.isRead(item);

  const close = () => collapseCard(box.current, scrollAnchor, () => setOpened(null));
  const toggle = () => (opened ? close() : setOpened({ anchor: null }));
  const toggleRead = (checked: boolean) => {
    setRead([item], checked);
    if (checked && opened !== null) close();
  };

  return (
    <li>
      <div ref={box} className="scroll-mt-(--route-header) overflow-clip rounded-md bg-background">
        <FileHeader
          file={file}
          delta={delta}
          isExpanded={isOpened}
          isEdited={read.isEdited(item)}
          isRead={isRead}
          onToggle={toggle}
          onToggleRead={toggleRead}
          actions={opened ? <ViewButtons {...session} {...style} /> : null}
          className={cn("pr-0.5", opened && "sticky top-(--route-header) z-10 bg-background")}
          buttonClassName="p-2"
        />
        {note && !opened ? (
          <div {...toggleArea(toggle)} className="cursor-pointer pr-4 pb-3 pl-[30px]">
            <p className="max-w-[760px] text-[13px] leading-5 text-foreground">
              <CodeText text={note} />
            </p>
          </div>
        ) : null}
        {opened && notes ? (
          <>
            {notes.unplaced.length > 0 ? (
              <div {...toggleArea(toggle)} className="cursor-pointer px-2 pb-3">
                <NoteList notes={notes.unplaced} />
              </div>
            ) : null}
            <LoadedDiff guideId={plan.guide.id} file={file}>
              {(diff) => (
                <div className="overflow-clip bg-background">
                  <FoldedDiff
                    routes={plan.routes}
                    isWrapped={session.isWrapped}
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
