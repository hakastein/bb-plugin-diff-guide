import { NoteList } from "../components/note-list";
import type { PlacedNotes } from "./place-notes";

export function renderCodeNotes({ metadata }: Pick<PlacedNotes, "metadata">) {
  return <NoteList notes={metadata} className="px-3 py-1.5" />;
}
