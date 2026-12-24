import { useCallback, useState } from "react";
import type { CodeViewLineSelection, FileDiffMetadata, SelectedLineRange } from "@pierre/diffs";
import { experimental_appendQuoteToDraft as appendQuoteToDraft, useComposer } from "@get-bb/plugin-sdk/app";
import { Icon } from "@/components/ui/icon";
import type { ChangedFile } from "../../domain/diff";
import { quoteLines } from "./quote-lines";

type GetHoveredLine = () => { lineNumber: number; side?: SelectedLineRange["side"] } | undefined;

/** Lets the reader pick lines by their numbers and quote them in the message to the agent. */
export function useLineQuote(file: ChangedFile, diff: FileDiffMetadata) {
  const composer = useComposer();
  const [selectedLines, setSelectedLines] = useState<CodeViewLineSelection | null>(null);

  /** One line is a click on its number, which marks the block as read. */
  const onSelectedLinesChange = useCallback((selection: CodeViewLineSelection | null) => {
    setSelectedLines(selection && isOneLine(selection.range) ? null : selection);
  }, []);

  const addToChat = (range: SelectedLineRange) => {
    const quote = quoteLines(file, diff, range);
    if (quote === null) return;
    composer.replace((draft) => appendQuoteToDraft(draft, quote));
    composer.focus();
    setSelectedLines(null);
  };

  /** Shown at the end of the selection, or at the line under the pointer. */
  const renderGutterUtility = (getHoveredLine: GetHoveredLine) => (
    <AddToChat
      onClick={() => {
        const line = getHoveredLine();
        const hovered = line && { start: line.lineNumber, end: line.lineNumber, side: line.side };
        const range = selectedLines?.range ?? hovered;
        if (range) addToChat(range);
      }}
    />
  );
  return { selectedLines, onSelectedLinesChange, renderGutterUtility };
}

/** Whether a click on a line number went to the button that lies over it. */
export function isAddToChat(event: Event): boolean {
  return event.composedPath().some((target) => target instanceof Element && target.matches("[data-add-to-chat]"));
}

function isOneLine({ start, end, side, endSide = side }: SelectedLineRange): boolean {
  return start === end && side === endSide;
}

function AddToChat({ onClick }: { onClick(): void }) {
  return (
    <button
      type="button"
      data-add-to-chat
      title="Add to chat"
      aria-label="Add to chat"
      className="flex h-[22px] cursor-pointer items-center rounded-sm bg-foreground px-1 text-background"
      onClick={onClick}
    >
      <Icon name="MessageSquarePlus" className="size-3.5" />
    </button>
  );
}
