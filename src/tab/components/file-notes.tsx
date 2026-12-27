import { cn } from "@/lib/utils";
import { hasChangedLines, type ChangedFile } from "../../domain/diff";
import type { ReadingRoute } from "../state/reading-plan";
import { CodeText } from "./code-text";

interface FileNotesProps {
  routes: readonly ReadingRoute[];
  file: ChangedFile;
  className?: string;
}

/** Notes about a file without changed lines: its diff has no code to put them at. */
export function FileNotes({ routes, file, className }: FileNotesProps) {
  if (hasChangedLines(file)) return null;
  const notes = routes.flatMap((route) =>
    route.files.flatMap(({ file: { path }, note }) =>
      path === file.path && note ? [{ id: route.id, title: route.title, note }] : [],
    ),
  );
  if (notes.length === 0) return null;
  return (
    <ul className={cn("space-y-1 text-[13px] leading-5", className)}>
      {notes.map(({ id, title, note }) => (
        <li key={id}>
          <span className="text-subtle-foreground">
            <CodeText text={title} />:
          </span>{" "}
          <span className="text-foreground">
            <CodeText text={note} />
          </span>
        </li>
      ))}
    </ul>
  );
}
