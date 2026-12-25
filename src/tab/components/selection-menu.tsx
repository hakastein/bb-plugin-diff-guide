import { useMemo, type RefObject } from "react";
import * as Popover from "@radix-ui/react-popover";
import { experimental_appendQuoteToDraft as appendQuoteToDraft, useComposer } from "@get-bb/plugin-sdk/app";
import { Icon } from "@/components/ui/icon";
import { usePortalScopeProps } from "@/lib/portal-scope";

/** Marks the menu at the selection: a click in it leaves the selection as it is. */
const SELECTION_MENU = "data-selection-menu";

export function isInSelectionMenu({ target }: Event): boolean {
  return target instanceof Element && target.closest(`[${SELECTION_MENU}]`) !== null;
}

/** Where the menu goes; it moves with the selected text. */
export interface SelectionAnchor {
  contextElement: Element;
  getBoundingClientRect(): DOMRect;
}

interface SelectionMenuProps {
  anchor: SelectionAnchor;
  /** The side of the anchor that is free of the selected text. */
  side: "top" | "bottom";
  boundary?: Element | null;
  /** The selection as a quote; null when there is nothing to quote. */
  readQuote(): string | null;
  onClose(): void;
}

/** A menu like the one bb shows at the selected text of a message. */
export function SelectionMenu({ anchor, side, boundary, readQuote, onClose }: SelectionMenuProps) {
  const composer = useComposer();
  const scope = usePortalScopeProps();
  const virtual = useMemo(() => ({ current: anchor }), [anchor]);
  const add = () => {
    const quote = readQuote();
    if (quote !== null) composer.replace((draft) => appendQuoteToDraft(draft, quote));
    onClose();
    composer.focus();
  };
  return (
    <Popover.Root open onOpenChange={(isOpen) => isOpen || onClose()}>
      <Popover.Anchor virtualRef={virtual as RefObject<SelectionAnchor>} />
      <Popover.Portal>
        <Popover.Content
          {...scope}
          {...{ [SELECTION_MENU]: true }}
          aria-label="Действия с выделенным"
          side={side}
          sideOffset={6}
          collisionBoundary={boundary ?? []}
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
