import { listOwners, type ReadingRoute } from "../state/reading-plan";
import { NoteList } from "./note-list";

interface NotesWithoutCodeProps {
  routes: readonly ReadingRoute[];
  path: string;
  className?: string;
}

export function NotesWithoutCode({ routes, path, className }: NotesWithoutCodeProps) {
  const owners = listOwners(routes, path);
  const notes = owners
    .filter(({ item }) => item.lines.length === 0 && item.note !== null)
    .map(({ route, item }) => ({
      route: route.id,
      title: owners.length > 1 ? route.title : null,
      text: item.note,
    }));
  return notes.length > 0 ? <NoteList notes={notes} className={className} /> : null;
}
