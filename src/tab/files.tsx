import { useMemo, useRef, useState, type ReactNode } from "react";
import { countDelta } from "../domain/route-files";
import { FileTitle, LineDelta } from "./components/file-info";
import { NoteList } from "./components/note-list";
import { Notice } from "./components/notice";
import { PageScroller } from "./components/page-scroller";
import { ReadCheckbox } from "./components/progress";
import { Split } from "./components/split";
import { UnreadList } from "./components/unread-list";
import { ViewButtons } from "./components/view-buttons";
import { FoldedDiff } from "./diff/folded-diff";
import { LoadedDiff } from "./diff/loaded-diff";
import { placeNotes } from "./diff/place-notes";
import { FileTree } from "./file-tree";
import { formatFileCount, getFileName } from "./labels";
import type { PlannedFile } from "./state/reading-plan";
import { useDiffStyle } from "./state/use-diff-style";
import { isFileRead, type ReadingSession } from "./state/use-reading-session";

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
        <UnreadList items={plan.files} isRead={(item) => isFileRead(read, item)} current={current}>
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
  item: PlannedFile;
  listButton: ReactNode;
}

function FilePane({ session, item, listButton }: FilePaneProps) {
  const { plan, read, setRead } = session;
  const { file } = item;
  const pane = useRef<HTMLDivElement>(null!);
  const style = useDiffStyle(pane);
  const delta = countDelta([item]);
  const notes = useMemo(() => placeNotes(file, plan.routes), [file, plan.routes]);
  return (
    <div ref={pane} className="flex min-h-0 flex-1 flex-col">
      <div className="flex min-h-8 shrink-0 items-center gap-2 border-b border-border-seam bg-surface-recessed-solid pr-2 pl-3 py-0.5">
        {listButton}
        <span className="min-w-0 flex-1">
          <FileTitle file={file} />
        </span>
        <LineDelta {...delta} />
        <ViewButtons {...session} {...style} />
        <ReadCheckbox checked={isFileRead(read, item)} onChange={(checked) => setRead(item.parts, checked)} />
      </div>
      {notes.unplaced.length > 0 ? (
        <NoteList notes={notes.unplaced} className="shrink-0 border-b border-border-seam px-4 py-2" />
      ) : null}
      <LoadedDiff session={session} file={file}>
        {(diff) => (
          <PageScroller key={file.path}>
            <div className="pb-24">
              <FoldedDiff session={session} diff={diff} layout={style.diffStyle} notes={notes} />
            </div>
          </PageScroller>
        )}
      </LoadedDiff>
    </div>
  );
}
