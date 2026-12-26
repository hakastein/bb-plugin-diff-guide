import type { RefObject } from "react";
import type { FileDiffMetadata } from "@pierre/diffs";
import type { ChangedFile } from "../../domain/diff";
import { SelectionMenu } from "../components/selection-menu";
import { quoteLines } from "./quote-lines";
import type { CodeSelectionState } from "./use-code-selection";

interface AddToChatProps {
  file: ChangedFile;
  diff: FileDiffMetadata;
  selected: CodeSelectionState;
  /** The element the menu stays inside of. */
  pane?: RefObject<HTMLElement | null>;
}

export function AddToChat({ file, diff, selected: { selection, clear }, pane }: AddToChatProps) {
  if (selection === null) return null;
  return (
    <SelectionMenu
      anchor={selection.anchor}
      side={selection.side}
      boundary={pane?.current ?? null}
      readQuote={() => quoteLines(file, diff, selection)}
      onClose={clear}
    />
  );
}
