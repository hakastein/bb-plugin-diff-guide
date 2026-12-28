import { useCallback, useMemo, useRef, useState } from "react";
import type { OpenGuide } from "../../application/guide-reader";
import type { ReadMarks } from "../../domain/read-marks";
import { buildReadingPlan, type PlannedFile, type ReadingPlan } from "./reading-plan";
import { useReadMarks, type SetRead } from "./use-read-marks";

export type Section = "guide" | "files";

/** One guide on the screen: what is read and where the reader is. */
export interface ReadingSession {
  plan: ReadingPlan;
  read: ReadMarks;
  setRead: SetRead;
  section: Section;
  show(section: Section): void;
  blockId: string | null;
  openBlock(id: string | null): void;
  getLastFile(): string | null;
  rememberFile(path: string): void;
  isWrapped: boolean;
  toggleWrap(): void;
}

export function isFileRead(read: ReadMarks, item: PlannedFile): boolean {
  const { read: done, total } = read.count(item.parts);
  return total > 0 && done === total;
}

export function useReadingSession(opened: OpenGuide): ReadingSession {
  const plan = useMemo(() => buildReadingPlan(opened), [opened]);
  const { read, setRead } = useReadMarks(opened.guide.id, opened.marks);
  const [section, show] = useState<Section>("guide");
  const [selectedBlockId, openBlock] = useState<string | null>(null);
  const blockId =
    selectedBlockId !== null && plan.blocks.some((block) => block.id === selectedBlockId) ? selectedBlockId : null;
  const lastFile = useRef<string | null>(null);
  const getLastFile = useCallback(() => lastFile.current, []);
  const rememberFile = useCallback((path: string) => {
    lastFile.current = path;
  }, []);
  const [isWrapped, setWrapped] = useState(true);
  return {
    plan,
    read,
    setRead,
    section,
    show,
    blockId,
    openBlock,
    getLastFile,
    rememberFile,
    isWrapped,
    toggleWrap: () => setWrapped(!isWrapped),
  };
}
