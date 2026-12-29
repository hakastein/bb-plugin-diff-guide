import type { ReactNode } from "react";
import { Icon } from "@/components/ui/icon";
import { cn } from "@/lib/utils";
import type { ChangedFile } from "../../domain/diff";
import { describeMove, FILE_COLORS, getFileName, getFolder } from "../labels";
import { EditedLabel, ReadCheckbox } from "./progress";
import { toggleArea } from "./toggle-area";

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

export interface FileHeaderProps {
  file: ChangedFile;
  delta: { added: number; removed: number };
  isExpanded: boolean;
  isEdited: boolean;
  isRead: boolean;
  onToggle(): void;
  onToggleRead(checked: boolean): void;
  actions?: ReactNode;
  className?: string;
  buttonClassName?: string;
}

export function FileHeader({
  file,
  delta,
  isExpanded,
  isEdited,
  isRead,
  onToggle,
  onToggleRead,
  actions,
  className,
  buttonClassName,
}: FileHeaderProps) {
  const move = describeMove(file);
  // Keep `group/toggle` on the button so Chromium does not restyle every diff line inside the card on hover.
  return (
    <div {...toggleArea(onToggle)} className={cn("flex cursor-pointer items-center", className)}>
      <button
        aria-expanded={isExpanded}
        onClick={onToggle}
        className={cn(
          "group/toggle flex min-w-0 flex-1 cursor-pointer items-start gap-2 text-left focus-visible:outline-none",
          buttonClassName,
        )}
      >
        <Icon
          name="ChevronRight"
          className={cn(
            "mt-[3px] size-3.5 shrink-0 text-subtle-foreground transition-transform group-hover/toggle:text-foreground group-focus-visible/toggle:text-ring",
            isExpanded && "rotate-90",
          )}
        />
        <span className="flex min-w-0 flex-1 flex-wrap items-baseline gap-x-3 group-focus-visible/toggle:underline">
          <FileTitle file={file} />
          {move ? (
            <span className="max-w-full truncate text-[12px] leading-5 text-subtle-foreground">{move}</span>
          ) : null}
          {isEdited ? <EditedLabel /> : null}
        </span>
        <LineDelta {...delta} />
      </button>
      {actions}
      <ReadCheckbox checked={isRead} onChange={onToggleRead} className="self-stretch" />
    </div>
  );
}
