import { useState } from "react";
import { Button } from "@/components/ui/button";
import { FilePath, LineDelta } from "./components/file-info";
import { Notice } from "./components/notice";
import { Split } from "./components/split";
import { UnreadList } from "./components/unread-list";
import { ViewButtons } from "./components/view-buttons";
import { DiffView } from "./diff/diff-view";
import { FileTree } from "./file-tree";
import { formatFileCount, getFileName } from "./labels";
import type { ReadingSession } from "./state/use-reading-session";

/** Every changed file, whatever the routes are. */
export function Files({ session }: { session: ReadingSession }) {
  const { plan, read, mark, filePath, openFile } = session;
  const [isListOpen, setListOpen] = useState(false);
  const current = plan.files.find(({ file }) => file.path === filePath) ?? plan.files[0];
  if (current === undefined) return <Notice>В ветке нет изменений</Notice>;
  const { file } = current;
  const isRead = read.hasAll([current]);
  return (
    <Split
      id="files"
      label="Файлы"
      barTitle={getFileName(file.path)}
      barCount={formatFileCount(plan.files.length)}
      isListOpen={isListOpen}
      onToggleList={() => setListOpen(!isListOpen)}
      onCodeResize={session.setCodeWidth}
      list={
        <UnreadList items={plan.files} isRead={(item) => read.hasAll([item])} current={current}>
          {(shown) => (
            <FileTree
              files={shown}
              current={current}
              read={read}
              onOpen={(path) => {
                openFile(path);
                setListOpen(false);
              }}
            />
          )}
        </UnreadList>
      }
    >
      {(listButton) => (
        <>
          <div className="flex h-12 shrink-0 items-center gap-3 border-b border-border-seam px-4">
            {listButton}
            <FilePath path={file.path} className="flex-1" />
            <LineDelta lines={current.lines} />
            <ViewButtons {...session} />
            <Button size="sm" variant="outline" className="text-[13px]" onClick={() => mark([current], !isRead)}>
              {isRead ? "Снять отметку" : "Прочитано"}
            </Button>
          </div>
          <DiffView key={file.path} session={session} file={file} place={null} />
        </>
      )}
    </Split>
  );
}
