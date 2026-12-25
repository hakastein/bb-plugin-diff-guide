import { useMemo, useState } from "react";
import type { OpenGuide } from "../../application/guide-reader";
import type { ReadLines } from "../../domain/read-lines";
import { buildReadingPlan, type ReadingPlan } from "./reading-plan";
import { useReadLines, type MarkLines } from "./use-read-lines";

export type Section = "guide" | "files";

/** One guide on the screen: what is read and where the reader is. */
export interface ReadingSession {
  plan: ReadingPlan;
  read: ReadLines;
  mark: MarkLines;
  section: Section;
  show(section: Section): void;
  chosenPath: string | null;
  chooseFile(path: string): void;
  isWrapped: boolean;
  toggleWrap(): void;
}

export function useReadingSession(opened: OpenGuide, reload: () => void): ReadingSession {
  const plan = useMemo(() => buildReadingPlan(opened), [opened]);
  const { read, mark } = useReadLines(opened.guide.id, opened.read, reload);
  const [section, show] = useState<Section>("guide");
  const [chosenPath, chooseFile] = useState(() => plan.files.find((item) => !read.hasAll([item]))?.file.path ?? null);
  const [isWrapped, setWrapped] = useState(true);
  return {
    plan,
    read,
    mark,
    section,
    show,
    chosenPath,
    chooseFile,
    isWrapped,
    toggleWrap: () => setWrapped(!isWrapped),
  };
}
