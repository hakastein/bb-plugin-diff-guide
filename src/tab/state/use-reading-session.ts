import { useMemo, useState } from "react";
import type { OpenGuide } from "../../application/guide-reader";
import type { ReadLines } from "../../domain/read-lines";
import {
  buildReadingPlan,
  createBookmark,
  findNext,
  findPosition,
  type Place,
  type ReadingPlan,
  type Stop,
} from "./reading-plan";
import { useDiffStyle, type DiffStyleState } from "./use-diff-style";
import { useReadLines, type MarkLines } from "./use-read-lines";

export type Section = "overview" | "routes" | "files";

/** One guide on the screen: what is read and where the reader is. */
export interface ReadingSession extends DiffStyleState {
  plan: ReadingPlan;
  read: ReadLines;
  mark: MarkLines;
  section: Section;
  show(section: Section): void;
  /** Index of the current stop in `plan.places`. */
  position: number;
  openStop(stop: Stop): void;
  previous(): void;
  /** The place `next` opens; null when nothing is left to read. */
  following: Place | null;
  /** Marks the current stop as read and opens the next unread one; when nothing is left, the overview. */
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
  const style = useDiffStyle();
  const position = findPosition(plan.places, bookmark);
  const setPosition = (next: number) => setBookmark(createBookmark(plan.places, next));

  const following = findNext(plan.places, position, read);

  return {
    ...style,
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
    following: following === null ? null : (plan.places[following] ?? null),
    previous: () => setPosition(Math.max(0, position - 1)),
    next() {
      const current = plan.places[position];
      if (current && !read.hasAll([current.stop])) mark([current.stop], true);
      if (following === null) show("overview");
      else setPosition(following);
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
