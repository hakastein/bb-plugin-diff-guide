import { memo, useCallback } from "react";
import type { ReadMarks } from "../../domain/read-marks";
import { UnreadList } from "../components/unread-list";
import { FileTree } from "../file-tree";
import type { PlannedFile } from "../state/reading-plan";
import { isFileRead } from "../state/use-reading-session";

export interface FilesSidebarProps {
  files: readonly PlannedFile[];
  activePath: string;
  read: ReadMarks;
  onOpen(path: string): void;
}

export const FilesSidebar = memo(function FilesSidebar({ files, activePath, read, onOpen }: FilesSidebarProps) {
  const isRead = useCallback((item: PlannedFile) => isFileRead(read, item), [read]);
  return (
    <UnreadList items={files} isRead={isRead}>
      {(shown) => <FileTree files={shown} activePath={activePath} read={read} onOpen={onOpen} />}
    </UnreadList>
  );
});
