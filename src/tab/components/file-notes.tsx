import { cn } from "@/lib/utils";
import type { ReadingRoute } from "../state/reading-plan";
import { CodeText } from "./code-text";

interface FileNotesProps {
  routes: readonly ReadingRoute[];
  path: string;
  className?: string;
}

export function FileNotes({ routes, path, className }: FileNotesProps) {
  const notes = routes.flatMap((route) =>
    route.files.flatMap(({ file, note }) =>
      file.path === path && note ? [{ id: route.id, title: route.title, note }] : [],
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
