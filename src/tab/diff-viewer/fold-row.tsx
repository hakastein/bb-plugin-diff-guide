import { Icon } from "@/components/ui/icon";
import { OPEN_STEP, type Fold, type FoldPart } from "../diff/diff-items";
import { describeFold, formatLineCount } from "../labels";

interface FoldRowProps {
  fold: Fold;
  isFirst: boolean;
  isLast: boolean;
  onOpen(part: FoldPart): void;
}

const BUTTON = "flex h-8 items-center bg-(--fold-background) hover:text-foreground";

export function FoldRow({ fold, isFirst, isLast, onOpen }: FoldRowProps) {
  const isLong = fold.changedLines === 0 && fold.last - fold.first >= OPEN_STEP;
  const labelPart = !isLong ? "all" : isFirst ? "end" : isLast ? "start" : "both";
  const step = formatLineCount(OPEN_STEP);
  return (
    <div className="diff-fold flex gap-0.5 text-[13px] text-subtle-foreground select-none">
      {isLong && !isFirst ? (
        <ArrowButton icon="ArrowDown" label={`Показать ${step} ниже`} onClick={() => onOpen("start")} />
      ) : null}
      {isLong && !isLast ? (
        <ArrowButton icon="ArrowUp" label={`Показать ${step} выше`} onClick={() => onOpen("end")} />
      ) : null}
      <button
        type="button"
        title={isLong ? "Shift+клик — показать все строки" : undefined}
        onClick={(event) => onOpen(event.shiftKey ? "all" : labelPart)}
        className={`${BUTTON} min-w-0 flex-1 gap-2 px-2 text-left hover:underline`}
      >
        {isLong ? null : <Icon name="ArrowUpDown" className="size-3.5 shrink-0" />}
        <span className="truncate">{describeFold(fold)}</span>
      </button>
    </div>
  );
}

function ArrowButton({ icon, label, onClick }: { icon: string; label: string; onClick(): void }) {
  return (
    <button type="button" aria-label={label} title={label} onClick={onClick} className={`${BUTTON} px-2`}>
      <Icon name={icon} className="size-3.5" />
    </button>
  );
}
