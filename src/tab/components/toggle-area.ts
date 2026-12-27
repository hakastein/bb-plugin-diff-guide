import type { MouseEvent } from "react";

const OWN_CLICK = "button, a, label";

/** Makes the area around a toggle button work like the button; a selection of text and the controls inside keep their clicks. */
export function toggleArea(name: "route" | "file", onToggle: () => void) {
  return {
    "data-toggle": name,
    onClick({ target, currentTarget }: MouseEvent<HTMLElement>) {
      // React also brings here the clicks of a dialog opened from the area.
      if (!(target instanceof Element) || !currentTarget.contains(target)) return;
      if (target.closest(OWN_CLICK) || document.getSelection()?.isCollapsed === false) return;
      onToggle();
    },
  };
}
