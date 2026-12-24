import { useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { hideRead } from "../state/unread-first";

interface UnreadListProps<T> {
  items: readonly T[];
  isRead(item: T): boolean;
  /** The item on the screen; shown even when it is read. */
  current?: T;
  children(items: T[]): ReactNode;
}

/** Shows what is left to read; a button below brings back the rest. */
export function UnreadList<T>({ items, isRead, current, children }: UnreadListProps<T>) {
  const [isAllShown, setAllShown] = useState(false);
  const { shown, hiddenCount } = hideRead(items, isRead, current);
  return (
    <>
      {children(isAllShown ? [...items] : shown)}
      {hiddenCount > 0 ? (
        <Button
          size="sm"
          variant="ghost"
          className="mt-1 text-[13px] text-subtle-foreground"
          onClick={() => setAllShown(!isAllShown)}
        >
          {isAllShown ? "Скрыть прочитанное" : `Показать прочитанное: ${hiddenCount}`}
        </Button>
      ) : null}
    </>
  );
}
