import { memo } from "react";
import { Markdown } from "@get-bb/plugin-sdk/app";
import { Icon } from "@/components/ui/icon";
import { countDelta } from "../domain/route-files";
import { CodeText } from "./components/code-text";
import { LineDelta } from "./components/file-info";
import { PageScroller } from "./components/page-scroller";
import { EditedLabel, FileProgress } from "./components/progress";
import { formatFileCount } from "./labels";
import { RouteList } from "./route-list";
import type { ReadingBlock } from "./state/reading-plan";
import type { ReadingSession } from "./state/use-reading-session";

interface OverviewProps {
  session: ReadingSession;
  isVisible: boolean;
}

export const Overview = memo(
  function Overview({ session }: OverviewProps) {
    const { plan } = session;
    const { guide, blocks, ungrouped, files } = plan;
    const delta = countDelta(files);
    const hasBlocks = blocks.length > 0;
    return (
      <PageScroller>
        <div className="px-4 py-6 @4xl:px-8">
          <h1 className="max-w-[720px] text-[20px] leading-7 font-medium text-balance text-foreground">
            {guide.title}
          </h1>
          <p className="mt-1 flex flex-wrap items-baseline gap-x-1.5 text-[13px] leading-5 text-subtle-foreground">
            <span>{formatFileCount(files.length)}</span>
            {delta.added > 0 || delta.removed > 0 ? (
              <>
                <span>·</span>
                <LineDelta {...delta} />
              </>
            ) : null}
            <span>·</span>
            <span>относительно {guide.base}</span>
          </p>
          {guide.overview ? (
            <Markdown content={guide.overview} className="mt-5 max-w-[720px] text-[14px] leading-6" />
          ) : null}
          {hasBlocks ? (
            <ul aria-label="Блоки" className="mt-8 space-y-2">
              {blocks.map((block, index) => (
                <li key={block.id}>
                  <BlockCard block={block} number={index + 1} session={session} />
                </li>
              ))}
            </ul>
          ) : null}
          <RouteList routes={ungrouped} session={session} className={hasBlocks ? "mt-4" : undefined} />
        </div>
      </PageScroller>
    );
  },
  (_, next) => !next.isVisible,
);

interface BlockCardProps {
  block: ReadingBlock;
  number: number;
  session: ReadingSession;
}

function BlockCard({ block, number, session }: BlockCardProps) {
  const { read, openBlock } = session;
  const progress = read.count(block.files);
  const delta = countDelta(block.files);
  const isEdited = block.files.some((item) => read.isEdited(item));
  return (
    <button
      onClick={() => openBlock(block.id)}
      className="group/open flex w-full cursor-pointer items-start gap-2 rounded-xl bg-secondary px-4 py-3 text-left focus-visible:outline-none"
    >
      <span className="w-4 shrink-0 text-[15px] leading-5 text-muted-foreground tabular-nums">{number}</span>
      <span className="min-w-0 flex-1">
        <span className="block text-[15px] leading-5 font-semibold text-foreground group-focus-visible/open:underline">
          <CodeText text={block.title} />
        </span>
        {block.summary ? (
          <span className="mt-3 block max-w-[720px] text-[14px] leading-[21px] text-foreground">
            <CodeText text={block.summary} />
          </span>
        ) : null}
      </span>
      {isEdited ? <EditedLabel /> : null}
      <LineDelta {...delta} />
      <FileProgress {...progress} />
      <Icon
        name="ChevronRight"
        className="mt-[3px] -mr-1 size-3.5 shrink-0 text-subtle-foreground group-hover/open:text-foreground group-focus-visible/open:text-ring"
      />
    </button>
  );
}
