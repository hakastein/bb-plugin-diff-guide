import { Icon } from "@/components/ui/icon";
import { cn } from "@/lib/utils";

interface ProgressBarProps {
  read: number;
  total: number;
  className?: string;
}

export function ProgressBar({ read, total, className }: ProgressBarProps) {
  return (
    <span className={cn("block h-1 overflow-hidden rounded-full bg-accent", className)}>
      <span
        className="block h-full rounded-full bg-timeline-accent transition-[width]"
        style={{ width: `${total === 0 ? 0 : (read / total) * 100}%` }}
      />
    </span>
  );
}

export function ReadIcon() {
  return <Icon name="Check" aria-label="Прочитано" className="size-4 shrink-0 text-subtle-foreground" />;
}

/** Marks a step with unread edits of code that was already being read. */
export function EditedLabel({ className }: { className?: string }) {
  return <span className={cn("shrink-0 text-[13px] font-normal text-warning-text", className)}>изменён</span>;
}
