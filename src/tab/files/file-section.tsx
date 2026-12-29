import { memo, useCallback, useLayoutEffect, useMemo, useRef } from "react";
import { cn } from "@/lib/utils";
import { hasChangedLines, type ChangedFile } from "../../domain/diff";
import { countDelta } from "../../domain/route-files";
import { FileHeader } from "../components/file-info";
import { NoteList } from "../components/note-list";
import { FoldedDiff } from "../diff/folded-diff";
import { LoadedDiff } from "../diff/loaded-diff";
import { placeNotes } from "../diff/place-notes";
import type { PlannedFile, ReadingPlan } from "../state/reading-plan";
import type { DiffStyle } from "../state/use-diff-style";
import type { SetRead } from "../state/use-read-marks";
import { estimateDiffHeight, resolveReservedHeight, type ReservedHeight } from "./file-window";
import { useSectionRegistry } from "./section-registry";

export interface FileSectionActions {
  setRead: SetRead;
  collapse(path: string): void;
  expand(path: string): void;
  openFoldRows(file: ChangedFile, added: readonly number[]): void;
}

export interface FileSectionProps {
  item: PlannedFile;
  plan: ReadingPlan;
  isWrapped: boolean;
  isRead: boolean;
  isEdited: boolean;
  layout: DiffStyle;
  isCollapsed: boolean;
  isMounted: boolean;
  measuredHeight: number | undefined;
  openedRows: ReadonlySet<number>;
  actions: FileSectionActions;
}

export const FileSection = memo(function FileSection({
  item,
  plan,
  isWrapped,
  isRead,
  isEdited,
  layout,
  isCollapsed,
  isMounted,
  measuredHeight,
  openedRows,
  actions,
}: FileSectionProps) {
  const { file } = item;
  const box = useRef<HTMLElement>(null!);
  const registry = useSectionRegistry();
  const needsDiff = hasChangedLines(file);
  const lastReserved = useRef<ReservedHeight | null>(null);

  useLayoutEffect(() => {
    registry.registerSection(file.path, box.current);
    return () => registry.registerSection(file.path, null);
  }, [registry, file.path]);

  const setBody = useCallback(
    (element: HTMLDivElement | null) => registry.registerBody(file.path, element),
    [registry, file.path],
  );

  const onOpenRows = useCallback((added: readonly number[]) => actions.openFoldRows(file, added), [actions, file]);

  const notes = useMemo(() => (isCollapsed ? null : placeNotes(file, plan.routes)), [isCollapsed, file, plan.routes]);
  const delta = useMemo(() => countDelta([item]), [item]);

  const reserved = resolveReservedHeight({
    version: file.version,
    isCollapsed,
    needsDiff,
    isMounted,
    measuredHeight,
    previous: lastReserved.current,
    estimate: () => estimateDiffHeight(file, layout, notes?.placed.length ?? 0, openedRows),
  });
  lastReserved.current = reserved;
  const reservedHeight = reserved?.height;

  const toggle = () => (isCollapsed ? actions.expand(file.path) : actions.collapse(file.path));
  const toggleRead = (checked: boolean) => {
    actions.setRead(item.parts, checked);
    if (checked && !isCollapsed) actions.collapse(file.path);
  };

  return (
    <section ref={box} className="border-b border-border-seam">
      <FileHeader
        file={file}
        delta={delta}
        isExpanded={!isCollapsed}
        isEdited={isEdited}
        isRead={isRead}
        onToggle={toggle}
        onToggleRead={toggleRead}
        className={cn(
          "min-h-8 bg-surface-recessed-solid pr-1",
          !isCollapsed && "sticky top-0 z-10 border-b border-border-seam",
        )}
        buttonClassName="py-1.5 pr-2 pl-3"
      />
      {!isCollapsed && notes ? (
        <>
          {notes.unplaced.length > 0 ? (
            <NoteList notes={notes.unplaced} className="border-b border-border-seam px-4 py-2" />
          ) : null}
          {/* Permanent wrapper keeps `ScrollAnchor` from anchoring to an ephemeral loading `Notice`. */}
          <div ref={setBody} data-places style={!isMounted && needsDiff ? { minHeight: reservedHeight } : undefined}>
            {!needsDiff || isMounted ? (
              <LoadedDiff guideId={plan.guide.id} file={file} placeholderHeight={reservedHeight}>
                {(diff) => (
                  <FoldedDiff
                    routes={plan.routes}
                    isWrapped={isWrapped}
                    diff={diff}
                    layout={layout}
                    notes={notes}
                    opened={openedRows}
                    onOpenRows={onOpenRows}
                  />
                )}
              </LoadedDiff>
            ) : null}
          </div>
        </>
      ) : null}
    </section>
  );
});
