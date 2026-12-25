import { useRef, useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import type { FileLines } from "../domain/read-lines";
import { FilePath, LineDelta } from "./components/file-info";
import { FileNotes } from "./components/file-notes";
import { Notice } from "./components/notice";
import { Split } from "./components/split";
import { UnreadList } from "./components/unread-list";
import { ViewButtons } from "./components/view-buttons";
import { DiffView } from "./diff/diff-view";
import { LoadedDiff } from "./diff/loaded-diff";
import { FileTree } from "./file-tree";
import { formatFileCount, getFileName } from "./labels";
import { useDiffStyle } from "./state/use-diff-style";
import type { ReadingSession } from "./state/use-reading-session";

/** Every changed file, whatever the routes are. */
export function Files({ session }: { session: ReadingSession }) {
  const { plan, read, chosenPath, chooseFile } = session;
  const [isListOpen, setListOpen] = useState(false);
  const current = plan.files.find(({ file }) => file.path === chosenPath) ?? plan.files[0];
  if (current === undefined) return <Notice>В ветке нет изменений</Notice>;
  return (
    <Split
      id="files"
      label="Файлы"
      barTitle={getFileName(current.file.path)}
      barCount={formatFileCount(plan.files.length)}
      isListOpen={isListOpen}
      onToggleList={() => setListOpen(!isListOpen)}
      list={
        <UnreadList items={plan.files} isRead={(item) => read.hasAll([item])} current={current}>
          {(shown) => (
            <FileTree
              files={shown}
              current={current}
              read={read}
              onOpen={(path) => {
                chooseFile(path);
                setListOpen(false);
              }}
            />
          )}
        </UnreadList>
      }
    >
      {(listButton) => <FilePane session={session} item={current} listButton={listButton} />}
    </Split>
  );
}

interface FilePaneProps {
  session: ReadingSession;
  item: FileLines;
  listButton: ReactNode;
}

function FilePane({ session, item, listButton }: FilePaneProps) {
  const { plan, read, mark } = session;
  const { file, lines } = item;
  const isRead = read.hasAll([item]);
  const pane = useRef<HTMLDivElement>(null!);
  const style = useDiffStyle(pane);
  return (
    <div ref={pane} className="flex min-h-0 flex-1 flex-col">
      <div className="flex h-12 shrink-0 items-center gap-3 border-b border-border-seam px-4">
        {listButton}
        <FilePath path={file.path} className="flex-1" />
        <LineDelta lines={lines} />
        <ViewButtons {...session} {...style} />
        <Button size="sm" variant="outline" className="text-[13px]" onClick={() => mark([item], !isRead)}>
          {isRead ? "Снять отметку" : "Прочитано"}
        </Button>
      </div>
      <FileNotes routes={plan.routes} path={file.path} className="shrink-0 border-b border-border-seam px-4 py-2" />
      <LoadedDiff guideId={plan.guide.id} file={file}>
        {(diff) => <DiffView key={file.path} session={session} file={file} diff={diff} diffStyle={style.diffStyle} />}
      </LoadedDiff>
    </div>
  );
}
