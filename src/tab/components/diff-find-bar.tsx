import type { KeyboardEvent, RefObject } from "react";
import { Icon } from "@/components/ui/icon";
import { cn } from "@/lib/utils";

interface DiffFindBarProps {
  query: string;
  onQueryChange(query: string): void;
  activeIndex: number;
  matchCount: number;
  isLoading: boolean;
  onStep(direction: 1 | -1): void;
  onClose(): void;
  inputRef: RefObject<HTMLInputElement | null>;
}

export function DiffFindBar({
  query,
  onQueryChange,
  activeIndex,
  matchCount,
  isLoading,
  onStep,
  onClose,
  inputRef,
}: DiffFindBarProps) {
  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "Enter") {
      event.preventDefault();
      onStep(event.shiftKey ? -1 : 1);
    } else if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      event.nativeEvent.stopPropagation();
      onClose();
    }
  };
  const current = matchCount > 0 && activeIndex >= 0 ? activeIndex + 1 : 0;

  return (
    <div
      role="search"
      aria-label="Поиск по файлам"
      className="flex h-9 shrink-0 items-center gap-1.5 border-b border-border-seam bg-surface-recessed-solid px-3"
    >
      <input
        ref={inputRef}
        type="text"
        value={query}
        onChange={(event) => onQueryChange(event.target.value)}
        onKeyDown={onKeyDown}
        placeholder="Найти в диффе"
        aria-label="Найти в диффе"
        spellCheck={false}
        autoComplete="off"
        className="h-6 min-w-0 flex-1 max-w-72 rounded-md border border-input bg-background px-2 text-[13px] leading-5 text-foreground placeholder:text-subtle-foreground focus-visible:ring-1 focus-visible:ring-ring focus-visible:outline-none"
      />
      {query.length > 0 ? (
        <span className="shrink-0 px-1 text-[12px] leading-5 text-subtle-foreground tabular-nums">
          {current}/{matchCount}
        </span>
      ) : null}
      {isLoading ? (
        <Icon
          name="Loader2"
          aria-label="Загрузка файлов"
          className="size-3.5 shrink-0 animate-spin text-subtle-foreground"
        />
      ) : null}
      <div className="flex shrink-0 items-center">
        <BarButton
          icon="ChevronUp"
          label="Предыдущее совпадение"
          disabled={matchCount === 0}
          onClick={() => onStep(-1)}
        />
        <BarButton
          icon="ChevronDown"
          label="Следующее совпадение"
          disabled={matchCount === 0}
          onClick={() => onStep(1)}
        />
        <BarButton icon="X" label="Закрыть поиск" onClick={onClose} />
      </div>
    </div>
  );
}

interface BarButtonProps {
  icon: string;
  label: string;
  disabled?: boolean;
  onClick(): void;
}

function BarButton({ icon, label, disabled = false, onClick }: BarButtonProps) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      disabled={disabled}
      onClick={onClick}
      className={cn(
        "grid size-6 shrink-0 place-items-center rounded-md text-subtle-foreground",
        disabled ? "opacity-40" : "cursor-pointer hover:bg-accent hover:text-foreground",
      )}
    >
      <Icon name={icon} className="size-3.5" />
    </button>
  );
}
