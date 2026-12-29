import { useCallback, useRef, useState, type RefObject } from "react";
import { Notice } from "../components/notice";
import { Split } from "../components/split";
import { formatFileCount, getFileName } from "../labels";
import type { ReadingSession } from "../state/use-reading-session";
import type { FileStreamHandle } from "./file-stream";
import { resolveFilePath } from "./file-window";
import { FilesPane } from "./files-pane";
import { FilesSidebar } from "./files-sidebar";

export interface FilesProps {
  session: ReadingSession;
  lastFile: RefObject<string | null>;
  screenRef: RefObject<HTMLDivElement | null>;
}

/** Every changed file in tree order as one continuous scroll. */
export function Files({ session, lastFile, screenRef }: FilesProps) {
  const { plan, read, setRead, isWrapped, toggleWrap } = session;
  const [isListOpen, setListOpen] = useState(false);
  const initialPath = useRef(lastFile.current).current;
  const [activePath, setActivePath] = useState<string | null>(() => resolveFilePath(plan.files, initialPath));
  const stream = useRef<FileStreamHandle | null>(null);

  const currentPath = resolveFilePath(plan.files, activePath);
  const getCurrentPath = useCallback(() => resolveFilePath(plan.files, lastFile.current), [plan.files, lastFile]);

  const onActiveChange = useCallback(
    (path: string) => {
      setActivePath(path);
      lastFile.current = path;
    },
    [lastFile],
  );

  const openFile = useCallback(
    (path: string) => {
      setActivePath(path);
      lastFile.current = path;
      setListOpen(false);
      stream.current?.openFile(path);
    },
    [lastFile],
  );

  const toggleList = useCallback(() => setListOpen((open) => !open), []);

  if (currentPath === null) return <Notice>В ветке нет изменений</Notice>;

  return (
    <Split
      id="files"
      label="Файлы"
      barTitle={getFileName(currentPath)}
      barCount={formatFileCount(plan.files.length)}
      isListOpen={isListOpen}
      onToggleList={toggleList}
      list={<FilesSidebar files={plan.files} activePath={currentPath} read={read} onOpen={openFile} />}
    >
      {(listButton) => (
        <FilesPane
          stream={stream}
          plan={plan}
          read={read}
          setRead={setRead}
          isWrapped={isWrapped}
          toggleWrap={toggleWrap}
          initialPath={initialPath}
          getCurrentPath={getCurrentPath}
          screenRef={screenRef}
          listButton={listButton}
          onActiveChange={onActiveChange}
        />
      )}
    </Split>
  );
}
