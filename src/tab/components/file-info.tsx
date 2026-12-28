import type { ChangedFile } from "../../domain/diff";
import { FILE_COLORS, getFileName, getFolder } from "../labels";

type NamedFile = Pick<ChangedFile, "path" | "kind">;

interface FileNameProps {
  file: NamedFile;
  name: string;
}

export function FileName({ file: { path, kind }, name }: FileNameProps) {
  return (
    <span title={path} className="min-w-0 text-[13px] leading-5 font-medium wrap-anywhere">
      <span className="font-normal text-subtle-foreground">{name.slice(0, name.lastIndexOf("/") + 1)}</span>
      <span style={{ color: FILE_COLORS[kind] }}>{getFileName(name)}</span>
    </span>
  );
}

export function FileTitle({ file: { path, kind } }: { file: NamedFile }) {
  return (
    <span className="min-w-0 text-[13px] leading-5 wrap-anywhere">
      <span className="mr-2 font-medium" style={{ color: FILE_COLORS[kind] }}>
        {getFileName(path)}
      </span>
      <span className="text-[12px] text-subtle-foreground">{getFolder(path)}</span>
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
