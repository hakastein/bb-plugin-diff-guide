import { cn } from "@/lib/utils";

export function FilePath({ path, className }: { path: string; className?: string }) {
  const nameStart = path.lastIndexOf("/") + 1;
  return (
    <span className={cn("min-w-0 font-mono break-all", className)}>
      <span className="text-subtle-foreground">{path.slice(0, nameStart)}</span>
      <span className="text-foreground">{path.slice(nameStart)}</span>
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
