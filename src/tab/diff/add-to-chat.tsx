import { useMemo, type RefObject } from "react";
import * as Popover from "@radix-ui/react-popover";
import type { FileDiffMetadata } from "@pierre/diffs";
import { experimental_appendQuoteToDraft as appendQuoteToDraft, useComposer } from "@get-bb/plugin-sdk/app";
import { Icon } from "@/components/ui/icon";
import { usePortalScopeProps } from "@/lib/portal-scope";
import type { ChangedFile } from "../../domain/diff";
import { quoteLines } from "./quote-lines";
import { SELECTION_MENU, type CodeSelectionState, type SelectionAnchor } from "./use-code-selection";

interface AddToChatProps {
  file: ChangedFile;
  diff: FileDiffMetadata;
  selected: CodeSelectionState;
  /** The element that scrolls the diff. */
  pane: RefObject<HTMLElement | null>;
}

/** A menu at the selected code, like the one bb shows at the selected text of a message. */
export function AddToChat({ file, diff, selected, pane }: AddToChatProps) {
  const composer = useComposer();
  const scope = usePortalScopeProps();
  const { selection, clear } = selected;
  const anchor = useMemo(() => ({ current: selection?.anchor ?? null }), [selection]);
  if (selection === null) return null;

  const add = () => {
    const quote = quoteLines(file, diff, selection.lines, selection.fragment);
    if (quote !== null) composer.replace((draft) => appendQuoteToDraft(draft, quote));
    clear();
    composer.focus();
  };
  return (
    <Popover.Root open onOpenChange={(isOpen) => isOpen || clear()}>
      <Popover.Anchor virtualRef={anchor as RefObject<SelectionAnchor>} />
      <Popover.Portal>
        <Popover.Content
          {...scope}
          {...{ [SELECTION_MENU]: true }}
          aria-label="Действия с выделенным"
          side={selection.side}
          sideOffset={6}
          collisionBoundary={pane.current}
          collisionPadding={8}
          hideWhenDetached
          className="z-50 flex w-auto items-center rounded-md border bg-popover p-0.5 text-popover-foreground shadow-md outline-none"
          onOpenAutoFocus={(event) => event.preventDefault()}
          onCloseAutoFocus={(event) => event.preventDefault()}
        >
          <button
            type="button"
            className="inline-flex cursor-pointer items-center gap-1 rounded px-1.5 py-0.5 text-xs text-foreground select-none hover:bg-surface-recessed focus-visible:ring-1 focus-visible:ring-ring focus-visible:outline-none"
            onMouseDown={(event) => event.preventDefault()}
            onClick={add}
          >
            <Icon name="MessageSquarePlus" className="size-3.5 text-muted-foreground" />
            Add to chat
          </button>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
