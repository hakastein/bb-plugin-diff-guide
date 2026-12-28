import { useRef, useState, type RefObject } from "react";
import { useEventListener } from "usehooks-ts";
import { isInSelectionMenu, SelectionMenu, type SelectionAnchor } from "./selection-menu";

/** Offers to quote the text the reader selects inside `pane`; code has a menu of its own. */
export function TextSelection({ pane }: { pane: RefObject<HTMLElement | null> }) {
  const [selected, setSelected] = useState<{ text: string; anchor: SelectionAnchor } | null>(null);
  const page = useRef(document);
  useEventListener("pointerdown", (event) => isInSelectionMenu(event) || setSelected(null), page, true);
  useEventListener(
    "pointerup",
    (event) => {
      if (event.button !== 0 || isInSelectionMenu(event)) return;
      requestAnimationFrame(() => setSelected(pane.current && readSelection(pane.current)));
    },
    page,
    true,
  );
  if (selected === null) return null;
  return (
    <SelectionMenu
      anchor={selected.anchor}
      side="top"
      readQuote={() => selected.text}
      onClose={() => {
        setSelected(null);
        document.getSelection()?.removeAllRanges();
      }}
    />
  );
}

/** Null for a selection that begins in code. */
function readSelection(pane: HTMLElement): { text: string; anchor: SelectionAnchor } | null {
  const selection = document.getSelection();
  if (!selection || selection.rangeCount === 0) return null;
  const range = selection.getRangeAt(0).cloneRange();
  const text = selection.toString().trim();
  const { commonAncestorContainer: common, startContainer } = range;
  if (range.collapsed || text === "" || !pane.contains(common) || isInCode(selection.anchorNode)) return null;
  const contextElement = startContainer instanceof Element ? startContainer : startContainer.parentElement;
  return (
    contextElement && { text, anchor: { contextElement, getBoundingClientRect: () => range.getBoundingClientRect() } }
  );
}

function isInCode(node: Node | null): boolean {
  const element = node instanceof Element ? node : node?.parentElement;
  return element?.closest(".diff-viewer, .diff-note")?.matches(".diff-viewer") ?? false;
}
