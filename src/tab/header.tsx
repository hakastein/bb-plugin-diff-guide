import { cn } from "@/lib/utils";
import type { GuideSummary } from "../rpc/contract";
import { ProgressBar } from "./components/progress";
import type { ReadingSession, Section } from "./state/use-reading-session";

const SECTIONS: { id: Section; title: string }[] = [
  { id: "overview", title: "Обзор" },
  { id: "routes", title: "Маршруты" },
  { id: "files", title: "Файлы" },
];

interface HeaderProps {
  session: ReadingSession;
  guides: GuideSummary[];
  onChoose(id: string): void;
}

export function Header({ session, guides, onChoose }: HeaderProps) {
  const lines = session.read.count(session.plan.files);
  return (
    <header className="flex h-11 shrink-0 items-stretch gap-1 border-b border-border-seam bg-sidebar px-2">
      <div role="tablist" className="flex shrink-0">
        {SECTIONS.map(({ id, title }) => {
          const isActive = session.section === id;
          return (
            <button
              key={id}
              role="tab"
              aria-selected={isActive}
              onClick={() => session.show(id)}
              className={cn(
                "-mb-px flex shrink-0 items-center border-b-2 px-2 text-[14px] @3xl:px-3",
                isActive
                  ? "border-foreground font-medium text-foreground"
                  : "border-transparent text-subtle-foreground hover:text-foreground",
              )}
            >
              {title}
            </button>
          );
        })}
      </div>
      {guides.length > 1 ? (
        <select
          aria-label="Гайд"
          value={session.plan.guide.id}
          onChange={(event) => onChoose(event.target.value)}
          className="my-1.5 ml-2 min-w-0 truncate rounded-md border border-input bg-background px-2 text-[13px] text-foreground"
        >
          {guides.filter((guide) => !guide.isFinished).map(renderOption)}
          {guides.some((guide) => guide.isFinished) ? (
            <optgroup label="Прочитанные и слитые">
              {guides.filter((guide) => guide.isFinished).map(renderOption)}
            </optgroup>
          ) : null}
        </select>
      ) : null}
      <span className="flex-1" />
      <span
        title="Прочитано строк"
        className="flex shrink-0 items-center gap-2.5 px-2 text-[13px] leading-5 text-subtle-foreground tabular-nums"
      >
        <span className="hidden @3xl:inline">Прочитано</span> {lines.read} из {lines.total}
        <ProgressBar {...lines} className="hidden w-24 @3xl:block" />
      </span>
    </header>
  );
}

function renderOption({ id, title }: GuideSummary) {
  return (
    <option key={id} value={id}>
      {title}
    </option>
  );
}
