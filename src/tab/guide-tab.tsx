import { useState, type KeyboardEvent } from "react";
import type { OpenGuide } from "../application/guide-reader";
import type { GuideSummary } from "../rpc/contract";
import { Notice } from "./components/notice";
import { Files } from "./files";
import { Header } from "./header";
import { Overview } from "./overview";
import { Routes } from "./routes";
import { useOpenGuide, useThreadGuides } from "./state/use-guides";
import { useReadingSession, type ReadingSession } from "./state/use-reading-session";

interface GuideTabProps {
  threadId: string | null;
  /** The guide to open; by default the latest one of the thread with something left to read. */
  guideId?: string | undefined;
}

export function GuideTab({ threadId, guideId }: GuideTabProps) {
  const { data: guides, error } = useThreadGuides(threadId);
  const [chosenId, setChosenId] = useState(guideId);
  const latest = guides?.find((guide) => !guide.isFinished);
  if (chosenId === undefined && latest) setChosenId(latest.id); // a guide published later does not replace the open one
  if (chosenId !== undefined) {
    return <LoadedGuide key={chosenId} id={chosenId} guides={guides ?? []} onChoose={setChosenId} />;
  }
  if (error !== null) return <Notice isError>{error}</Notice>;
  if (guides === null) return <Notice>Загрузка…</Notice>;
  if (guides.length > 0) return <FinishedGuides guides={guides} onChoose={setChosenId} />;
  return <Notice>В этом треде нет гайдов. Попросите агента собрать гайд по диффу.</Notice>;
}

function FinishedGuides({ guides, onChoose }: GuideChoice) {
  return (
    <div className="p-4 text-[14px] leading-5">
      <p className="text-subtle-foreground">Непрочитанных гайдов нет. Прочитанные и слитые:</p>
      <ul className="mt-2 -ml-2">
        {guides.map(({ id, title }) => (
          <li key={id}>
            <button
              onClick={() => onChoose(id)}
              className="rounded-md px-2 py-1.5 text-left text-foreground hover:bg-accent"
            >
              {title}
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

interface GuideChoice {
  guides: GuideSummary[];
  onChoose(id: string): void;
}

function LoadedGuide({ id, ...choice }: GuideChoice & { id: string }) {
  const { data, error, reload } = useOpenGuide(id);
  if (data !== null) return <GuideScreen opened={data} reload={reload} {...choice} />;
  return error === null ? <Notice>Загрузка…</Notice> : <Notice isError>{error}</Notice>;
}

function GuideScreen({ opened, reload, ...choice }: GuideChoice & { opened: OpenGuide; reload(): void }) {
  const session = useReadingSession(opened, reload);
  return (
    <div
      data-diff-guide
      tabIndex={-1}
      className="@container flex h-full min-h-0 flex-col bg-background text-[14px] leading-5 text-foreground outline-none"
      onKeyDown={(event) => turnPage(event, session)}
    >
      <Header session={session} {...choice} />
      {session.section === "overview" ? <Overview session={session} /> : null}
      {session.section === "routes" ? <Routes session={session} /> : null}
      {session.section === "files" ? <Files session={session} /> : null}
    </div>
  );
}

function turnPage(event: KeyboardEvent, session: ReadingSession): void {
  const isTyping = event.target instanceof HTMLElement && event.target.closest("textarea,input,select") !== null;
  if (session.section !== "routes" || isTyping || event.ctrlKey || event.metaKey || event.altKey) return;
  if (event.key === "ArrowRight" || event.key === "j") session.next();
  if (event.key === "ArrowLeft" || event.key === "k") session.previous();
}
