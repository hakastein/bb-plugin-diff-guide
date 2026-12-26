import { useRef } from "react";
import { Virtualizer } from "@pierre/diffs/react";
import { Markdown } from "@get-bb/plugin-sdk/app";
import { Icon } from "@/components/ui/icon";
import { countDelta } from "../domain/route-files";
import { CodeText } from "./components/code-text";
import { LineDelta } from "./components/file-info";
import { EditedLabel, ProgressBar, ReadIcon } from "./components/progress";
import { Diagram } from "./diagram/diagram";
import { formatFileCount, formatFileOf } from "./labels";
import { RouteList, useOpenRoutes } from "./route-list";
import type { ReadingBlock } from "./state/reading-plan";
import type { ReadingSession } from "./state/use-reading-session";

export function Overview({ session }: { session: ReadingSession }) {
  const { plan, read, openBlock } = session;
  const { guide, blocks, ungrouped, files } = plan;
  const page = useRef<HTMLDivElement>(null);
  const { openIds, toggle, openFromDiagram } = useOpenRoutes(ungrouped, page);
  const delta = countDelta(files);
  const hasBlocks = blocks.length > 0;
  return (
    <Virtualizer className="min-h-0 flex-1 overflow-y-auto">
      <div ref={page} className="px-4 py-6 @4xl:px-8">
        <h1 className="max-w-[720px] text-[20px] leading-7 font-medium text-balance text-foreground">{guide.title}</h1>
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
        {guide.nodes.length > 0 ? (
          <div className="mt-8">
            <Diagram
              diagram={guide}
              items={hasBlocks ? blocks : ungrouped}
              read={read}
              onOpen={hasBlocks ? openBlock : openFromDiagram}
            />
          </div>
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
        <RouteList
          routes={ungrouped}
          session={session}
          openIds={openIds}
          onToggle={toggle}
          className={hasBlocks ? "mt-4" : undefined}
        />
      </div>
    </Virtualizer>
  );
}

interface BlockCardProps {
  block: ReadingBlock;
  number: number;
  session: ReadingSession;
}

function BlockCard({ block, number, session }: BlockCardProps) {
  const { read, openBlock } = session;
  const progress = read.count(block.files);
  const delta = countDelta(block.files);
  const isRead = progress.total > 0 && progress.read === progress.total;
  const isEdited = block.files.some((item) => read.isEdited(item));
  return (
    <button
      onClick={() => openBlock(block.id)}
      className="flex w-full items-start gap-2 rounded-lg bg-sidebar px-3 py-3 text-left hover:bg-accent"
    >
      <span className="w-4 shrink-0 text-[13px] leading-5 text-subtle-foreground tabular-nums">{number}</span>
      <span className="min-w-0 flex-1">
        <span className="block text-[14px] leading-5 font-medium text-foreground">
          <CodeText text={block.title} />
        </span>
        {block.summary ? (
          <span className="mt-0.5 block max-w-[720px] text-[13px] leading-5 text-subtle-foreground">
            <CodeText text={block.summary} />
          </span>
        ) : null}
      </span>
      {isEdited ? <EditedLabel /> : null}
      <LineDelta {...delta} />
      <span className="shrink-0 text-[13px] leading-5 text-subtle-foreground tabular-nums">
        {formatFileOf(progress.read, progress.total)}
      </span>
      {isRead ? (
        <span className="flex w-20 shrink-0 justify-end">
          <ReadIcon />
        </span>
      ) : (
        <ProgressBar {...progress} className="mt-2 w-20 shrink-0" />
      )}
      <Icon name="ChevronRight" className="mt-[3px] size-3.5 shrink-0 text-subtle-foreground" />
    </button>
  );
}
