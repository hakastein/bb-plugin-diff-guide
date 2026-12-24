import { Icon } from "@/components/ui/icon";
import { cn } from "@/lib/utils";
import type { ReadingSession } from "../state/use-reading-session";

type WrapButtonProps = Pick<ReadingSession, "isWrapped" | "toggleWrap">;

export function WrapButton({ isWrapped, toggleWrap }: WrapButtonProps) {
  return (
    <button
      aria-label="Перенос строк"
      title="Перенос строк"
      aria-pressed={isWrapped}
      onClick={toggleWrap}
      className={cn(
        "grid size-7 shrink-0 place-items-center rounded-md hover:bg-accent",
        isWrapped ? "text-foreground" : "text-subtle-foreground",
      )}
    >
      <Icon name="TextWrap" className="size-4" />
    </button>
  );
}
