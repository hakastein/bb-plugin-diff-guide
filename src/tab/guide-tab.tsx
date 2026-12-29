import { memo, useRef, useState } from "react";
import { cn } from "@/lib/utils";
import type { OpenGuide } from "../application/guide-reader";
import type { GuideSummary } from "../rpc/contract";
import { ChangesBar } from "./components/changes-bar";
import { Notice } from "./components/notice";
import { TextSelection } from "./components/text-selection";
import { Files } from "./files/files";
import { Header } from "./header";
import { BlockPage } from "./block-page";
import { Overview } from "./overview";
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

// Skip re-rendering the hidden overview on read-mark or view toggles until it becomes visible again.
const FrozenOverview = memo(
  function FrozenOverview({ session }: { session: ReadingSession; isVisible: boolean }) {
    return <Overview session={session} />;
  },
  (_, next) => !next.isVisible,
);

function GuideScreen({ opened, isUpdating, reload, ...choice }: GuideScreenProps) {
  const session = useReadingSession(opened);
  const activeBlock =
    session.blockId === null ? null : (session.plan.blocks.find((block) => block.id === session.blockId) ?? null);
  const found = useGuideChanges(opened);
  const screen = useRef<HTMLDivElement>(null);
  const lastFile = useRef<string | null>(null);

  const isOverviewVisible = session.section === "guide" && activeBlock === null;

  return (
    <div
      ref={screen}
      tabIndex={-1}
      data-diff-guide
      className="@container flex h-full min-h-0 flex-col bg-background text-[14px] leading-5 text-foreground outline-none"
    >
      <Header session={session} {...choice} />
      <ChangesBar found={found} isUpdating={isUpdating} onUpdate={reload} />
      <div className="relative flex min-h-0 flex-1 flex-col">
        {/* Stays laid out under blocks and files, so that the reader comes back to the same place. */}
        <div className={cn("absolute inset-0 flex flex-col", !isOverviewVisible && "invisible")}>
          <FrozenOverview session={session} isVisible={isOverviewVisible} />
        </div>
        {session.section === "guide" && activeBlock !== null ? (
          <div className="absolute inset-0 flex flex-col">
            <BlockPage key={activeBlock.id} block={activeBlock} session={session} />
          </div>
        ) : null}
        {session.section === "files" ? <Files session={session} lastFile={lastFile} screenRef={screen} /> : null}
      </div>
      <TextSelection pane={screen} />
    </div>
  );
}
