import { Fragment } from "react";
import { cn } from "@/lib/utils";
import type { ChangedFile } from "../../domain/diff";
import { FILE_COLORS, getFileName } from "../labels";
import { groupByFolder } from "../state/file-groups";

type NamedFile = Pick<ChangedFile, "path" | "kind">;

function FileName({ file: { path, kind } }: { file: NamedFile }) {
  return <span style={{ color: FILE_COLORS[kind] }}>{getFileName(path)}</span>;
}

export function FilePath({ file, className }: { file: NamedFile; className?: string }) {
  return (
    <span className={cn("min-w-0 font-mono break-all", className)}>
      <span className="text-subtle-foreground">{file.path.slice(0, file.path.lastIndexOf("/") + 1)}</span>
      <FileName file={file} />
    </span>
  );
}

export function FileRow({ items }: { items: readonly { file: NamedFile }[] }) {
  return (
    <span className="flex flex-wrap gap-x-5 font-mono text-[12px] leading-5">
      {groupByFolder(items).map((folder) => (
        <span key={folder.path} className="min-w-0 pl-6 -indent-6 break-words text-subtle-foreground">
          {folder.path}
          {folder.items.map(({ file }, index) => (
            <Fragment key={file.path}>
              {index > 0 ? ", " : folder.items.length > 1 ? " " : null}
              {file.path.slice(folder.path.length, file.path.lastIndexOf("/") + 1)}
              <FileName file={file} />
            </Fragment>
          ))}
        </span>
      ))}
    </span>
  );
}

/** Numbers of added and removed lines. */
export function LineDelta({ added, removed }: { added: number; removed: number }) {
  if (added === 0 && removed === 0) return null;
  return (
    <span className="flex shrink-0 gap-1.5 font-mono text-[12px] leading-5 tabular-nums">
      {added > 0 ? <span className="text-diff-added">+{added}</span> : null}
      {removed > 0 ? <span className="text-diff-removed">−{removed}</span> : null}
    </span>
  );
}
