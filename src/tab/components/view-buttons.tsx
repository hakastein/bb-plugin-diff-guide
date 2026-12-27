import { Icon } from "@/components/ui/icon";
import { cn } from "@/lib/utils";
import type { DiffStyleState } from "../state/use-diff-style";
import type { ReadingSession } from "../state/use-reading-session";

type ViewButtonsProps = DiffStyleState & Pick<ReadingSession, "isWrapped" | "toggleWrap">;

export function ViewButtons({ diffStyle, setDiffStyle, isWrapped, toggleWrap }: ViewButtonsProps) {
  const isSplit = diffStyle === "split";
  return (
    <div className="flex shrink-0">
      <ViewButton
        label="Две колонки"
        icon="Columns2"
        isOn={isSplit}
        onClick={() => setDiffStyle(isSplit ? "unified" : "split")}
      />
      <ViewButton label="Перенос строк" icon="TextWrap" isOn={isWrapped} onClick={toggleWrap} />
    </div>
  );
}

interface ViewButtonProps {
  label: string;
  icon: string;
  isOn: boolean;
  onClick(): void;
}

function ViewButton({ label, icon, isOn, onClick }: ViewButtonProps) {
  return (
    <button
      aria-label={label}
      title={label}
      aria-pressed={isOn}
      onClick={onClick}
      className={cn(
        "grid size-6 shrink-0 cursor-pointer place-items-center rounded-md hover:bg-accent",
        isOn ? "text-foreground" : "text-subtle-foreground",
      )}
    >
      <Icon name={icon} className="size-3.5" />
    </button>
  );
}
