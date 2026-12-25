import { useRef, useState, type MouseEvent } from "react";
import { flushSync } from "react-dom";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { cn } from "@/lib/utils";
import type { ChangedFile } from "../domain/diff";
import { selectFileLines } from "../domain/read-lines";
import { LineDelta } from "./components/file-info";
import { FileNotes } from "./components/file-notes";
import { EditedLabel, ReadIcon } from "./components/progress";
import { ViewButtons } from "./components/view-buttons";
import { InlineDiff, type LineAnchor } from "./diff/inline-diff";
import { KeyCode } from "./diff/key-code";
import { LoadedDiff } from "./diff/loaded-diff";
import { readRowLine } from "./diff/paint-rows";
import type { ReadingRoute, RouteFile } from "./state/reading-plan";
import { useDiffStyle } from "./state/use-diff-style";
import type { ReadingSession } from "./state/use-reading-session";

interface RouteFileItemProps {
  route: ReadingRoute;
  item: RouteFile;
  session: ReadingSession;
}

export function RouteFileItem({ route, item, session }: RouteFileItemProps) {
  const { plan, read, mark } = session;
  const { file, lines, note, keyCode } = item;
  const box = useRef<HTMLLIElement>(null!);
  const style = useDiffStyle(box);
  const [opened, setOpened] = useState<{ anchor: LineAnchor | null } | null>(null);
  const whole = selectFileLines(file, [{ file: file.path, lines: null }]);
  const isRead = read.hasAll([whole]);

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
    <li ref={box}>
      <div className={cn("flex items-start gap-2", opened && "sticky top-0 z-10 -my-1 bg-sidebar py-1")}>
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
            <span className="flex items-baseline gap-3">
              <span className="min-w-0 truncate font-mono text-[13px] leading-5 text-foreground">
                {plan.fileNames.get(file.path)}
              </span>
              <LineDelta lines={opened ? whole.lines : lines} />
              {FILE_KINDS[file.kind] ? (
                <span className="shrink-0 text-[12px] leading-5 text-subtle-foreground">{FILE_KINDS[file.kind]}</span>
              ) : null}
              {read.hasEdited([item]) ? <EditedLabel /> : null}
              {read.hasAll([item]) ? (
                <span className="self-center">
                  <ReadIcon />
                </span>
              ) : null}
            </span>
            {note ? (
              <span className="block max-w-[720px] text-[13px] leading-5 text-muted-foreground">{note}</span>
            ) : null}
          </span>
        </button>
        {opened ? (
          <>
            <ViewButtons {...session} {...style} />
            <Button
              size="sm"
              variant="outline"
              className="text-[13px]"
              onClick={() => {
                mark([whole], !isRead);
                if (!isRead) close();
              }}
            >
              {isRead ? "Снять отметку" : "Прочитано"}
            </Button>
          </>
        ) : null}
      </div>
      {opened ? (
        <div className="mb-3">
          <FileNotes
            routes={plan.routes.filter((other) => other !== route)}
            path={file.path}
            className="max-w-[720px] pb-2 pl-6"
          />
          <LoadedDiff guideId={plan.guide.id} file={file}>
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
          <KeyCode guideId={plan.guide.id} piece={keyCode} />
        </div>
      ) : null}
    </li>
  );
}

const FILE_KINDS: Partial<Record<ChangedFile["kind"], string>> = {
  added: "новый файл",
  deleted: "файл удалён",
  renamed: "переименован",
};
