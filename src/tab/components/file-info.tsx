import { cn } from "@/lib/utils";
import type { ChangedFile } from "../../domain/diff";
import { FILE_COLORS, getFileName } from "../labels";

type NamedFile = Pick<ChangedFile, "path" | "kind">;

export function FilePath({
  file: { path, kind },
  name = path,
  className,
}: {
  file: NamedFile;
  name?: string;
  className?: string;
}) {
  return (
    <span title={path} className={cn("min-w-0 font-mono break-all", className)}>
      <span className="text-subtle-foreground">{name.slice(0, name.lastIndexOf("/") + 1)}</span>
      <span style={{ color: FILE_COLORS[kind] }}>{getFileName(path)}</span>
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
