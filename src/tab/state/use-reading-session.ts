import { useMemo, useState } from "react";
import type { OpenGuide } from "../../application/guide-reader";
import type { ReadLines } from "../../domain/read-lines";
import { buildReadingPlan, createBookmark, findPosition, type ReadingPlan, type Stop } from "./reading-plan";
import { useReadLines, type MarkLines } from "./use-read-lines";

export type Section = "overview" | "routes" | "files";

/** One guide on the screen: what is read and where the reader is. */
export interface ReadingSession {
  plan: ReadingPlan;
  read: ReadLines;
  mark: MarkLines;
  section: Section;
  show(section: Section): void;
  /** Index of the current stop in `plan.places`. */
  position: number;
  openStop(stop: Stop): void;
  previous(): void;
  /** Marks the current stop as read and opens the next one; after the last one, the overview. */
  next(): void;
  filePath: string | null;
  openFile(path: string): void;
  isWrapped: boolean;
  toggleWrap(): void;
}

export function useReadingSession(opened: OpenGuide, reload: () => void): ReadingSession {
  const plan = useMemo(() => buildReadingPlan(opened), [opened]);
  const { read, mark } = useReadLines(opened.guide.id, opened.read, reload);
  const [section, show] = useState<Section>("overview");
  const [bookmark, setBookmark] = useState(() =>
    createBookmark(
      plan.places,
      Math.max(
        0,
        plan.places.findIndex(({ stop }) => !read.hasAll([stop])),
      ),
    ),
  );
  const [filePath, setFilePath] = useState(() => plan.files.find((item) => !read.hasAll([item]))?.file.path ?? null);
  const [isWrapped, setWrapped] = useState(true);
  const position = findPosition(plan.places, bookmark);
  const setPosition = (next: number) => setBookmark(createBookmark(plan.places, next));

  return {
    plan,
    read,
    mark,
    section,
    show,
    position,
    openStop(stop) {
      setPosition(plan.places.findIndex((place) => place.stop === stop));
      show("routes");
    },
    previous: () => setPosition(Math.max(0, position - 1)),
    next() {
      const current = plan.places[position];
      if (current && !read.hasAll([current.stop])) mark([current.stop], true);
      if (position + 1 < plan.places.length) setPosition(position + 1);
      else show("overview");
    },
    filePath,
    openFile(path) {
      setFilePath(path);
      show("files");
    },
    isWrapped,
    toggleWrap: () => setWrapped(!isWrapped),
  };
}
