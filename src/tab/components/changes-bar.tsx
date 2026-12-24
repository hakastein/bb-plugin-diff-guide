import { Button } from "@/components/ui/button";
import { describeChanges, describeError } from "../labels";
import type { useGuideChanges } from "../state/use-guide-changes";

interface ChangesBarProps {
  found: ReturnType<typeof useGuideChanges>;
  isUpdating: boolean;
  onUpdate(): void;
}

/** Tells that the code is no longer the one on the screen, which stays until the reader updates it. */
export function ChangesBar({ found, isUpdating, onUpdate }: ChangesBarProps) {
  if ("changes" in found && found.changes === null) return null;
  return (
    <div
      role="status"
      className="flex min-h-10 shrink-0 items-center gap-3 border-b border-border-seam bg-accent px-4 py-1 text-[14px] leading-5 text-foreground"
    >
      <span className="min-w-0 flex-1">
        {"changes" in found ? found.changes && describeChanges(found.changes) : describeError(found.error)}
      </span>
      {"changes" in found ? (
        <Button size="sm" variant="outline" className="text-[13px]" disabled={isUpdating} onClick={onUpdate}>
          Обновить
        </Button>
      ) : null}
    </div>
  );
}
