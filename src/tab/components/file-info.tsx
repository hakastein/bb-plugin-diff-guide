import { cn } from "@/lib/utils";
import type { ChangedFile } from "../../domain/diff";
import { FILE_COLORS, getFileName } from "../labels";
import type { Folder } from "../state/file-groups";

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

export function FolderLines({ folders }: { folders: readonly Folder<{ file: NamedFile }>[] }) {
  return folders.map(({ name, items, folders: nested }) => (
    <span key={name} className="block font-mono text-[12px] leading-5">
      <span className="block pl-6 -indent-6 break-words text-subtle-foreground">
        {name}
        {items.map(({ file }) => (
          <span key={file.path} className="mr-1 ml-2 inline-block max-w-full indent-0 break-all">
            <FileName file={file} />
          </span>
        ))}
      </span>
      {nested.length > 0 ? (
        <span className="ml-1 block border-l border-border pl-3">
          <FolderLines folders={nested} />
        </span>
      ) : null}
    </span>
  ));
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
