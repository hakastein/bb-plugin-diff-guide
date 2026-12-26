import { useRef, useState, type MouseEvent } from "react";
import { flushSync } from "react-dom";
import { Icon } from "@/components/ui/icon";
import { cn } from "@/lib/utils";
import { selectFileLines } from "../domain/read-lines";
import { CodeText } from "./components/code-text";
import { LineDelta } from "./components/file-info";
import { FileNotes } from "./components/file-notes";
import { EditedLabel, ReadIcon } from "./components/progress";
import { ViewButtons } from "./components/view-buttons";
import { InlineDiff, type LineAnchor } from "./diff/inline-diff";
import { KeyCode } from "./diff/key-code";
import { LoadedDiff } from "./diff/loaded-diff";
import { readRowLine } from "./diff/paint-rows";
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
  const { plan, read } = session;
  const { file, note, keyCode } = item;
  const box = useRef<HTMLDivElement>(null!);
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
      {note ? (
        <p className="mb-1.5 max-w-[720px] text-[14px] leading-5 text-foreground">
          <CodeText text={note} />
        </p>
      ) : null}
      <div ref={box} className="scroll-mt-(--route-header) rounded-md border border-border">
        <div
          className={cn(
            "flex items-start gap-1 rounded-md bg-sidebar pr-1",
            opened && "sticky top-(--route-header) z-10 rounded-b-none border-b border-border",
          )}
        >
          <button
            aria-expanded={opened !== null}
            onClick={() => (opened ? close() : setOpened({ anchor: null }))}
            title={file.path}
            className="flex min-w-0 flex-1 items-start gap-1.5 rounded-md px-2 py-1.5 text-left hover:bg-accent"
          >
            <Icon
              name="ChevronRight"
              className={cn("mt-[3px] size-3.5 shrink-0 text-subtle-foreground", opened && "rotate-90")}
            />
            <span className="flex min-w-0 flex-1 flex-wrap items-baseline gap-x-3">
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
          </button>
          {opened ? <ViewButtons {...session} {...style} /> : null}
        </div>
        {opened ? (
          <>
            <FileNotes
              routes={plan.routes.filter((other) => other !== route)}
              path={file.path}
              className="max-w-[720px] px-3 py-2"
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
