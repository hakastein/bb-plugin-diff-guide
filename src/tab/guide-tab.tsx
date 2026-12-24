import { useState, type KeyboardEvent } from "react";
import type { OpenGuide } from "../application/guide-reader";
import type { GuideSummary } from "../rpc/contract";
import { ChangesBar } from "./components/changes-bar";
import { Notice } from "./components/notice";
import { Files } from "./files";
import { Header } from "./header";
import { Overview } from "./overview";
import { Routes } from "./routes";
import { describeError } from "./labels";
import { useGuideChanges } from "./state/use-guide-changes";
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
  if (error !== null) return <Notice isError>{describeError(error)}</Notice>;
  if (guides === null) return <Notice>Загрузка…</Notice>;
  if (guides.length > 0) return <Notice>Непрочитанных гайдов нет. Прошлые гайды покажет агент.</Notice>;
  return <Notice>В этом треде нет гайдов. Попросите агента собрать гайд по диффу.</Notice>;
}

interface GuideChoice {
  guides: GuideSummary[];
  onChoose(id: string): void;
}

function LoadedGuide({ id, ...choice }: GuideChoice & { id: string }) {
  const { data, error, isLoading, reload } = useOpenGuide(id);
  if (data !== null) return <GuideScreen opened={data} isUpdating={isLoading} reload={reload} {...choice} />;
  return error === null ? <Notice>Загрузка…</Notice> : <Notice isError>{describeError(error)}</Notice>;
}

interface GuideScreenProps extends GuideChoice {
  opened: OpenGuide;
  isUpdating: boolean;
  reload(): void;
}

function GuideScreen({ opened, isUpdating, reload, ...choice }: GuideScreenProps) {
  const session = useReadingSession(opened, reload);
  const found = useGuideChanges(opened);
  return (
    <div
      data-diff-guide
      tabIndex={-1}
      className="@container flex h-full min-h-0 flex-col bg-background text-[14px] leading-5 text-foreground outline-none"
      onKeyDown={(event) => turnPage(event, session)}
    >
      <Header session={session} {...choice} />
      <ChangesBar found={found} isUpdating={isUpdating} onUpdate={reload} />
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
