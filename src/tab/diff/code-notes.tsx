import { CodeText } from "../components/code-text";
import type { PlacedNotes } from "./place-notes";

export function renderCodeNotes({ metadata }: PlacedNotes) {
  return (
    <ul className="my-1 mr-2 max-w-[720px] space-y-2 rounded-md border-l-2 border-timeline-accent bg-sidebar px-3 py-1.5 font-sans text-[13px] leading-5 whitespace-normal">
      {metadata.map(({ route, title, text }) => (
        <li key={route}>
          <span className="block text-subtle-foreground">
            <CodeText text={title} />
          </span>
          {text === null ? null : (
            <span className="block text-foreground">
              <CodeText text={text} />
            </span>
          )}
        </li>
      ))}
    </ul>
  );
}
