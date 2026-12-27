import { cn } from "@/lib/utils";
import { listOwners, type ReadingRoute } from "../state/reading-plan";
import { CodeText } from "./code-text";

interface NotesWithoutCodeProps {
  routes: readonly ReadingRoute[];
  path: string;
  className?: string;
}

export function NotesWithoutCode({ routes, path, className }: NotesWithoutCodeProps) {
  const notes = listOwners(routes, path).filter(({ item }) => item.lines.length === 0 && item.note !== null);
  if (notes.length === 0) return null;
  return (
    <ul className={cn("space-y-1 text-[13px] leading-5", className)}>
      {notes.map(({ route, item }) => (
        <li key={route.id}>
          <span className="text-subtle-foreground">
            <CodeText text={route.title} />:
          </span>{" "}
          <span className="text-foreground">
            <CodeText text={item.note ?? ""} />
          </span>
        </li>
      ))}
    </ul>
  );
}
