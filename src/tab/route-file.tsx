import { useMemo, useRef, useState, type MouseEvent } from "react";
import { flushSync } from "react-dom";
import { Icon } from "@/components/ui/icon";
import { cn } from "@/lib/utils";
import { countDelta, selectFileLines } from "../domain/route-files";
import { CodeText } from "./components/code-text";
import { FilePath, LineDelta } from "./components/file-info";
import { FileNotes } from "./components/file-notes";
import { EditedLabel, ReadCheckbox } from "./components/progress";
import { ViewButtons } from "./components/view-buttons";
import { InlineDiff, type LineAnchor } from "./diff/inline-diff";
import { KeyCode } from "./diff/key-code";
import { LoadedDiff } from "./diff/loaded-diff";
import { readRowLine } from "./diff/paint-rows";
import { findFocus } from "./diff/route-focus";
import { describeOrigin } from "./labels";
import type { ReadingRoute, RouteFile } from "./state/reading-plan";
import { useDiffStyle } from "./state/use-diff-style";
import type { ReadingSession } from "./state/use-reading-session";

interface RouteFileItemProps {
  route: ReadingRoute;
  item: RouteFile;
  session: ReadingSession;
}

export function RouteFileItem({ route, item, session }: RouteFileItemProps) {
  const { plan, read, setRead } = session;
  const { file, note, keyCode } = item;
  const box = useRef<HTMLDivElement>(null!);
  const style = useDiffStyle(box);
  const [opened, setOpened] = useState<{ anchor: LineAnchor | null } | null>(null);
  const focus = useMemo(() => findFocus(item), [item]);
  const whole = selectFileLines(file, [{ file: file.path, lines: null }]);
  const shown = opened ? whole : item;
  const delta = countDelta([shown]);
  const origin = describeOrigin(item.file);
  const isRead = read.isRead(item);

  const close = () => {
    flushSync(() => setOpened(null));
    box.current.scrollIntoView({ block: "nearest" });
  };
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
      <div ref={box} className="scroll-mt-(--route-header) rounded-md border border-border bg-background">
        <div
          className={cn(
            "flex items-center gap-1 rounded-md bg-background pr-1",
            opened && "sticky top-(--route-header) z-10 rounded-b-none border-b border-border",
          )}
        >
          <button
            aria-expanded={opened !== null}
            onClick={() => (opened ? close() : setOpened({ anchor: null }))}
            className="flex min-w-0 flex-1 items-start gap-1.5 rounded-md px-2 py-1.5 text-left hover:bg-accent"
          >
            <Icon
              name="ChevronRight"
              className={cn("mt-[3px] size-3.5 shrink-0 text-subtle-foreground", opened && "rotate-90")}
            />
            <span className="flex min-w-0 flex-1 flex-wrap items-baseline gap-x-3">
              <FilePath path={file.path} className="text-[13px] leading-5" />
              <LineDelta {...delta} />
              {origin ? (
                <span className="max-w-full truncate text-[12px] leading-5 text-subtle-foreground">{origin}</span>
              ) : null}
              {read.isEdited(item) ? <EditedLabel /> : null}
            </span>
          </button>
          {opened ? <ViewButtons {...session} {...style} /> : null}
          <ReadCheckbox checked={isRead} onChange={toggleRead} className="self-stretch" />
        </div>
        {note ? (
          <p
            className={cn(
              "max-w-[760px] pr-3 pb-2 pl-[28px] text-[13px] leading-5 text-muted-foreground",
              opened && "pt-2",
            )}
          >
            <CodeText text={note} />
          </p>
        ) : null}
        {opened ? (
          <>
            <FileNotes
              routes={plan.routes.filter((other) => other !== route)}
              file={file}
              className="max-w-[760px] pr-3 pb-2 pl-[28px]"
            />
            <div className="border-t border-border">
              <LoadedDiff session={session} file={file}>
                {(diff) => (
                  <InlineDiff
                    session={session}
                    route={route}
                    file={file}
                    diff={diff}
                    diffStyle={style.diffStyle}
                    focus={focus}
                    anchor={opened.anchor}
                  />
                )}
              </LoadedDiff>
            </div>
          </>
        ) : keyCode ? (
          <div onClick={openFromCode} className="cursor-pointer border-t border-border">
            <KeyCode session={session} piece={keyCode} />
          </div>
        ) : null}
      </div>
    </li>
  );
}
