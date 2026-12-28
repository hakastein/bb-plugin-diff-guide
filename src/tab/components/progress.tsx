import { Checkbox } from "@/components/ui/checkbox";
import { Icon } from "@/components/ui/icon";
import { cn } from "@/lib/utils";
import { formatFileOf } from "../labels";

interface ProgressBarProps {
  read: number;
  total: number;
  className?: string;
}

export function ProgressBar({ read, total, className }: ProgressBarProps) {
  return (
    <span className={cn("block h-1 overflow-hidden rounded-full bg-foreground/15", className)}>
      <span
        className="block h-full rounded-full bg-timeline-accent transition-[width]"
        style={{ width: `${total === 0 ? 0 : (read / total) * 100}%` }}
      />
    </span>
  );
}

function ReadIcon() {
  return <Icon name="Check" aria-label="Прочитано" className="size-4 shrink-0 text-subtle-foreground" />;
}

export function FileProgress({ read, total }: { read: number; total: number }) {
  return (
    <>
      <span className="shrink-0 text-[13px] leading-5 text-muted-foreground tabular-nums">
        {formatFileOf(read, total)}
      </span>
      {total > 0 && read === total ? (
        <span className="flex shrink-0 justify-end @3xl:w-20">
          <ReadIcon />
        </span>
      ) : (
        <ProgressBar read={read} total={total} className="mt-2 hidden w-20 shrink-0 @3xl:block" />
      )}
    </>
  );
}

export function EditedLabel({ className }: { className?: string }) {
  return <span className={cn("shrink-0 text-[13px] font-normal text-warning-text", className)}>изменён</span>;
}

interface ReadCheckboxProps {
  checked: boolean;
  onChange(checked: boolean): void;
  className?: string;
}

export function ReadCheckbox({ checked, onChange, className }: ReadCheckboxProps) {
  return (
    <label title="Прочитано" className={cn("flex shrink-0 cursor-pointer items-center px-1.5", className)}>
      <Checkbox
        aria-label="Прочитано"
        className="size-3.5"
        checked={checked}
        onCheckedChange={(value) => onChange(value === true)}
      />
    </label>
  );
}
