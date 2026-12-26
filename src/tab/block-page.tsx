import { useRef } from "react";
import { Virtualizer } from "@pierre/diffs/react";
import { Icon } from "@/components/ui/icon";
import { countDelta } from "../domain/route-files";
import { CodeText } from "./components/code-text";
import { LineDelta } from "./components/file-info";
import { Diagram } from "./diagram/diagram";
import { formatFileOf } from "./labels";
import { RouteList, useOpenRoutes } from "./route-list";
import type { ReadingBlock } from "./state/reading-plan";
import type { ReadingSession } from "./state/use-reading-session";

interface BlockPageProps {
  block: ReadingBlock;
  session: ReadingSession;
}

export function BlockPage({ block, session }: BlockPageProps) {
  const { plan, read, openBlock } = session;
  const page = useRef<HTMLDivElement>(null);
  const { openIds, toggle, openFromDiagram } = useOpenRoutes(block.routes, page);
  const progress = read.count(block.files);
  const delta = countDelta(block.files);
  return (
    <div className="flex min-h-0 flex-1 flex-col bg-background">
      <nav
        aria-label="Навигация"
        className="flex h-10 shrink-0 items-center gap-1.5 border-b border-border-seam bg-sidebar px-4 text-[13px] @4xl:px-8"
      >
        <button
          onClick={() => openBlock(null)}
          className="min-w-0 truncate text-subtle-foreground hover:text-foreground"
        >
          {plan.guide.title}
        </button>
        <Icon name="ChevronRight" className="size-3.5 shrink-0 text-subtle-foreground" />
        <span className="min-w-0 truncate font-medium text-foreground">{block.title}</span>
      </nav>
      <Virtualizer className="min-h-0 flex-1 overflow-y-auto">
        <div ref={page} className="px-4 py-6 @4xl:px-8">
          <h1 className="max-w-[720px] text-[20px] leading-7 font-medium text-balance text-foreground">
            <CodeText text={block.title} />
          </h1>
          <p className="mt-1 flex flex-wrap items-baseline gap-x-1.5 text-[13px] leading-5 text-subtle-foreground tabular-nums">
            <span>{formatFileOf(progress.read, progress.total)}</span>
            {delta.added > 0 || delta.removed > 0 ? (
              <>
                <span>·</span>
                <LineDelta {...delta} />
              </>
            ) : null}
          </p>
          {block.summary ? (
            <p className="mt-4 max-w-[720px] text-[14px] leading-6 text-foreground">
              <CodeText text={block.summary} />
            </p>
          ) : null}
          {block.diagram.nodes.length > 0 ? (
            <div className="mt-8">
              <Diagram diagram={block.diagram} items={block.routes} read={read} onOpen={openFromDiagram} />
            </div>
          ) : null}
          <RouteList routes={block.routes} session={session} openIds={openIds} onToggle={toggle} />
        </div>
      </Virtualizer>
    </div>
  );
}
