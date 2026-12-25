import { useRef, useState, type MouseEvent } from "react";
import { flushSync } from "react-dom";
import { Icon } from "@/components/ui/icon";
import { cn } from "@/lib/utils";
import { selectFileLines } from "../domain/read-lines";
import { CodeText } from "./components/code-text";
import { LineDelta } from "./components/file-info";
import { FileNotes } from "./components/file-notes";
import { EditedLabel, ReadIcon } from "./components/progress";
import { QuoteButton } from "./components/quote-button";
import { ViewButtons } from "./components/view-buttons";
import { InlineDiff, type LineAnchor } from "./diff/inline-diff";
import { KeyCode } from "./diff/key-code";
import { LoadedDiff } from "./diff/loaded-diff";
import { readRowLine } from "./diff/paint-rows";
import { describeOrigin, quoteFileNote } from "./labels";
import type { ReadingRoute, RouteFile } from "./state/reading-plan";
import { useDiffStyle } from "./state/use-diff-style";
import type { ReadingSession } from "./state/use-reading-session";

interface RouteFileItemProps {
  route: ReadingRoute;
  item: RouteFile;
  session: ReadingSession;
}

export function RouteFileItem({ route, item, session }: RouteFileItemProps) {
  const { plan, read } = session;
  const { file, note, keyCode } = item;
  const box = useRef<HTMLLIElement>(null!);
  const style = useDiffStyle(box);
  const [opened, setOpened] = useState<{ anchor: LineAnchor | null } | null>(null);
  const whole = selectFileLines(file, [{ file: file.path, lines: null }]);
  const shown = opened ? whole : item;
  const progress = read.count([shown]);
  const origin = describeOrigin(item.file);

  const close = () => {
    flushSync(() => setOpened(null));
    box.current.scrollIntoView({ block: "nearest" });
  };
  const openFromCode = ({ nativeEvent }: MouseEvent) => {
    if (document.getSelection()?.isCollapsed === false) return;
    const [pressed] = nativeEvent.composedPath();
    const row = pressed instanceof Element ? pressed.closest("[data-line]") : null;
    const line = row && readRowLine(row)?.changed;
    setOpened({ anchor: line ? { line, top: row.getBoundingClientRect().top } : null });
  };
  return (
    <li ref={box} className="group/file scroll-mt-(--route-header)">
      <div className={cn("flex items-start gap-2", opened && "sticky top-(--route-header) z-10 -my-1 bg-sidebar py-1")}>
        <button
          aria-expanded={opened !== null}
          onClick={() => (opened ? close() : setOpened({ anchor: null }))}
          title={file.path}
          className="flex min-w-0 flex-1 gap-1.5 rounded-md px-1 py-1 text-left hover:bg-accent"
        >
          <Icon
            name="ChevronRight"
            className={cn("mt-[3px] size-3.5 shrink-0 text-subtle-foreground", opened && "rotate-90")}
          />
          <span className="min-w-0 flex-1">
            <span className="flex flex-wrap items-baseline gap-x-3">
              <span className="max-w-full truncate font-mono text-[13px] leading-5 text-foreground">
                {plan.fileNames.get(file.path)}
              </span>
              <LineDelta lines={shown.lines} />
              {origin ? (
                <span className="max-w-full truncate text-[12px] leading-5 text-subtle-foreground">{origin}</span>
              ) : null}
              {progress.read > 0 && progress.read < progress.total ? (
                <span className="shrink-0 text-[12px] leading-5 text-subtle-foreground tabular-nums">
                  прочитано {progress.read} из {progress.total}
                </span>
              ) : null}
              {read.hasEdited([item]) ? <EditedLabel /> : null}
              {read.hasAll([shown]) ? (
                <span className="self-center">
                  <ReadIcon />
                </span>
              ) : null}
            </span>
            {note ? (
              <span className="block max-w-[720px] text-[13px] leading-5 text-muted-foreground">
                <CodeText text={note} />
              </span>
            ) : null}
          </span>
        </button>
        {opened ? <ViewButtons {...session} {...style} /> : null}
        <QuoteButton
          quote={quoteFileNote(plan.guide.id, route, item)}
          className={cn(
            !opened &&
              "opacity-0 group-hover/file:opacity-100 focus-visible:opacity-100 [@media(hover:none)]:opacity-100",
          )}
        />
      </div>
      {opened ? (
        <div className="mb-3">
          <FileNotes
            routes={plan.routes.filter((other) => other !== route)}
            path={file.path}
            className="max-w-[720px] pb-2 pl-6"
          />
          <LoadedDiff session={session} file={file}>
            {(diff) => (
              <InlineDiff
                session={session}
                file={file}
                diff={diff}
                diffStyle={style.diffStyle}
                anchor={opened.anchor}
              />
            )}
          </LoadedDiff>
        </div>
      ) : keyCode ? (
        <div onClick={openFromCode} className="mt-1 mb-3 ml-6 cursor-pointer rounded-md ring-border hover:ring-1">
          <KeyCode session={session} piece={keyCode} />
        </div>
      ) : null}
    </li>
  );
}
