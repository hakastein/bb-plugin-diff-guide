import { useState } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { FileLines, ReadLines } from "../domain/read-lines";
import { FilePath, LineDelta } from "./components/file-info";
import { Notice } from "./components/notice";
import { ReadIcon } from "./components/progress";
import { Split } from "./components/split";
import { UnreadList } from "./components/unread-list";
import { WrapButton } from "./components/wrap-button";
import { DiffView } from "./diff/diff-view";
import { formatFileCount, getFileName, getFolder } from "./labels";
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
      label="Файлы"
      current={file.path}
      barTitle={getFileName(file.path)}
      barCount={formatFileCount(plan.files.length)}
      isListOpen={isListOpen}
      onToggleList={() => setListOpen(!isListOpen)}
      list={
        <FileList
          files={plan.files}
          current={current}
          read={read}
          onOpen={(path) => {
            openFile(path);
            setListOpen(false);
          }}
        />
      }
    >
      <div className="flex h-12 shrink-0 items-center gap-3 border-b border-border-seam px-4">
        <FilePath path={file.path} className="flex-1" />
        <LineDelta file={file} />
        <WrapButton {...session} />
        <Button size="sm" variant="outline" className="text-[13px]" onClick={() => mark([current], !isRead)}>
          {isRead ? "Снять отметку" : "Прочитано"}
        </Button>
      </div>
      <DiffView key={file.path} session={session} file={file} place={null} />
    </Split>
  );
}

interface FileListProps {
  files: FileLines[];
  current: FileLines;
  read: ReadLines;
  onOpen(path: string): void;
}

function FileList({ files, current, read, onOpen }: FileListProps) {
  return (
    <UnreadList items={files} isRead={(item) => read.hasAll([item])} current={current}>
      {(shown) =>
        [...Map.groupBy(shown, ({ file }) => getFolder(file.path))].map(([folder, own]) => (
          <section key={folder} className="mb-3">
            <h3 title={folder} className="truncate px-2 py-1 font-mono text-[13px] leading-5 text-subtle-foreground">
              {folder || "/"}
            </h3>
            {own.map((item) => (
              <FileItem
                key={item.file.path}
                item={item}
                isCurrent={item === current}
                read={read}
                onOpen={() => onOpen(item.file.path)}
              />
            ))}
          </section>
        ))
      }
    </UnreadList>
  );
}

interface FileItemProps {
  item: FileLines;
  isCurrent: boolean;
  read: ReadLines;
  onOpen(): void;
}

function FileItem({ item, isCurrent, read, onOpen }: FileItemProps) {
  const isRead = read.hasAll([item]);
  const lines = read.count([item]);
  return (
    <button
      aria-current={isCurrent ? "true" : undefined}
      onClick={onOpen}
      className={cn(
        "flex h-8 w-full items-center gap-2 rounded-md px-2 text-left text-[14px] hover:bg-accent",
        isRead ? "text-subtle-foreground" : "text-foreground",
        isCurrent && "bg-accent font-medium text-foreground",
      )}
    >
      <span className="min-w-0 flex-1 truncate">{getFileName(item.file.path)}</span>
      {isRead ? (
        <ReadIcon />
      ) : (
        <span
          title="Не прочитано строк"
          className="shrink-0 text-[13px] font-normal text-subtle-foreground tabular-nums"
        >
          {lines.total - lines.read || ""}
        </span>
      )}
    </button>
  );
}
