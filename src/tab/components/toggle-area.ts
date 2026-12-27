import type { MouseEvent } from "react";

const OWN_CLICK = "button, a, label";

export function toggleArea(name: "route" | "file", onToggle: () => void) {
  return {
    "data-toggle": name,
    onClick({ target, currentTarget }: MouseEvent<HTMLElement>) {
      // React brings here the clicks in the portals of the area too, though their targets are outside of it.
      if (!(target instanceof Element) || !currentTarget.contains(target)) return;
      if (target.closest(OWN_CLICK) || document.getSelection()?.isCollapsed === false) return;
      onToggle();
    },
  };
}
