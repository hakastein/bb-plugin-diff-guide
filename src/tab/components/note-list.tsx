import { Icon } from "@/components/ui/icon";
import { cn } from "@/lib/utils";
import type { CodeNote } from "../diff/place-notes";
import { CodeText } from "./code-text";

export function NoteList({ notes, className }: { notes: readonly CodeNote[]; className?: string }) {
  return (
    <ul className={cn("space-y-1.5 font-sans text-[13px] leading-5 whitespace-normal", className)}>
      {notes.map(({ route, title, text }) => (
        <li key={route} className="flex max-w-[760px] items-start gap-2">
          <Icon name="MessageSquare" aria-hidden className="mt-[3px] size-3.5 shrink-0 text-timeline-accent" />
          <span className="min-w-0">
            {title === null ? null : (
              <span className="block text-[12px] text-subtle-foreground">
                Этап «<CodeText text={title} />»
              </span>
            )}
            {text === null ? null : (
              <span className="block text-foreground">
                <CodeText text={text} />
              </span>
            )}
          </span>
        </li>
      ))}
    </ul>
  );
}
