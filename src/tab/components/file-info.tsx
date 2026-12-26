import { cn } from "@/lib/utils";
import type { ChangedLine } from "../../domain/piece";
import { getFileName, getFolder } from "../labels";

export function FilePath({ path, className }: { path: string; className?: string }) {
  return (
    <span title={path} className={cn("flex min-w-0 items-baseline gap-2 font-mono text-[13px] leading-5", className)}>
      <span className="min-w-0 truncate text-foreground @2xl:shrink-0">{getFileName(path)}</span>
      <span className="hidden min-w-0 truncate text-subtle-foreground @2xl:inline">{getFolder(path)}</span>
    </span>
  );
}

/** Numbers of added and removed lines. */
export function LineDelta({ lines }: { lines: readonly ChangedLine[] }) {
  const added = lines.filter((line) => line.startsWith("+")).length;
  const removed = lines.length - added;
  return (
    <span className="flex shrink-0 gap-1.5 font-mono text-[12px] leading-5 tabular-nums">
      {added > 0 ? <span className="text-diff-added">+{added}</span> : null}
      {removed > 0 ? <span className="text-diff-removed">−{removed}</span> : null}
    </span>
  );
}
