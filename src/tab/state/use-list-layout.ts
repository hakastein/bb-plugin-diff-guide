import { useCallback } from "react";
import { usePanelRef, type LayoutChangedMeta } from "react-resizable-panels";
import { useLocalStorage } from "usehooks-ts";

interface ListLayout {
  width: number;
  isHidden: boolean;
}

const DEFAULT_LAYOUT: ListLayout = { width: 300, isHidden: false };

export function useListLayout(id: string) {
  const panel = usePanelRef();
  const [{ width, isHidden }, setLayout] = useLocalStorage(`diff-guide.${id}`, DEFAULT_LAYOUT);
  const saveDraggedWidth = useCallback(
    (_: unknown, { isUserInteraction }: LayoutChangedMeta) => {
      if (panel.current === null || !isUserInteraction) return;
      const isCollapsed = panel.current.isCollapsed();
      const dragged = Math.round(panel.current.getSize().inPixels);
      setLayout((last) => ({ width: isCollapsed ? last.width : dragged, isHidden: isCollapsed }));
    },
    [panel, setLayout],
  );
  const toggle = () => {
    panel.current?.resize(isHidden ? width : 0);
    setLayout({ width, isHidden: !isHidden });
  };
  return { panel, panelWidth: isHidden ? 0 : width, isHidden, saveDraggedWidth, toggle };
}
