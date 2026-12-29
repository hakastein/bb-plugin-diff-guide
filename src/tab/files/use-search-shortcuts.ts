import { useEffect, type RefObject } from "react";
import { experimental_useTabVisible as useTabVisible } from "@get-bb/plugin-sdk/app";
import { isFindNextShortcut, isFindShortcut } from "./diff-search";

const MAX_FIND_SEED_LENGTH = 120;

interface UseSearchShortcutsOptions {
  screenRef: RefObject<HTMLDivElement | null>;
  isOpen: boolean;
  onOpen(seed: string | null): void;
  onClose(): void;
  onStep(direction: 1 | -1): void;
}

export function useSearchShortcuts({ screenRef, isOpen, onOpen, onClose, onStep }: UseSearchShortcutsOptions): void {
  const isVisible = useTabVisible();

  // Listen on `[data-diff-guide]` so Ctrl+F still works right after clicking the Файлы tab button in Header.
  useEffect(() => {
    const element = screenRef.current;
    if (!isVisible || element === null) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.isComposing) return;
      if (isFindShortcut(event)) {
        consumeKey(event);
        onOpen(readFindSeed(element));
        return;
      }
      if (!isOpen) return;
      if (event.key === "Escape") {
        consumeKey(event);
        onClose();
        return;
      }
      if (isFindNextShortcut(event)) {
        consumeKey(event);
        onStep(event.shiftKey ? -1 : 1);
      }
    };
    element.addEventListener("keydown", onKeyDown);
    return () => element.removeEventListener("keydown", onKeyDown);
  }, [isVisible, screenRef, isOpen, onOpen, onClose, onStep]);
}

function consumeKey(event: KeyboardEvent): void {
  event.preventDefault();
  event.stopPropagation();
}

function readFindSeed(container: HTMLElement): string | null {
  if (document.activeElement instanceof Element && document.activeElement.closest('[role="search"]')) return null;
  const selection = document.getSelection();
  if (!selection || selection.isCollapsed || selection.rangeCount === 0) return null;
  const range = selection.getRangeAt(0);
  if (!container.contains(range.commonAncestorContainer)) return null;
  const text = selection.toString();
  if (text.length === 0 || text.length > MAX_FIND_SEED_LENGTH || /[\r\n]/.test(text)) return null;
  return text;
}
