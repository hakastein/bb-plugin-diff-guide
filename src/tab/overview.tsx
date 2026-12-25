import { useRef, useState, type CSSProperties } from "react";
import { flushSync } from "react-dom";
import { useResizeObserver } from "usehooks-ts";
import { Virtualizer } from "@pierre/diffs/react";
import { Markdown } from "@get-bb/plugin-sdk/app";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { cn } from "@/lib/utils";
import { CodeText } from "./components/code-text";
import { EditedLabel, ProgressBar, ReadIcon } from "./components/progress";
import { QuoteButton } from "./components/quote-button";
import { Diagram } from "./diagram/diagram";
import { formatFileCount, formatLineCount, quoteRoute } from "./labels";
import { RouteFileItem } from "./route-file";
import type { ReadingRoute } from "./state/reading-plan";
import type { ReadingSession } from "./state/use-reading-session";

export function Overview({ session }: { session: ReadingSession }) {
  const { plan, read } = session;
  const { guide, routes, files } = plan;
  const page = useRef<HTMLDivElement>(null);
  const [openIds, setOpenIds] = useState<ReadonlySet<string>>(
    () => new Set(routes.length === 1 ? routes.map(({ id }) => id) : []),
  );
  const toggle = ({ id }: ReadingRoute) => setOpenIds((ids) => ids.symmetricDifference(new Set([id])));
  const openFromDiagram = (route: ReadingRoute) => {
    flushSync(() => setOpenIds((ids) => ids.union(new Set([route.id]))));
    page.current?.querySelector(`[data-route="${route.id}"]`)?.scrollIntoView({ block: "start" });
  };
  return (
    <Virtualizer className="min-h-0 flex-1 overflow-y-auto">
      <div ref={page} className="px-4 py-6 @4xl:px-8">
        <h1 className="max-w-[720px] text-[20px] leading-7 font-medium text-balance text-foreground">{guide.title}</h1>
        <p className="mt-1 text-[13px] leading-5 text-subtle-foreground">
          {formatFileCount(files.length)} · {formatLineCount(read.count(files).total)} · относительно {guide.base}
        </p>
        {guide.overview ? (
          <Markdown content={guide.overview} className="mt-5 max-w-[720px] text-[14px] leading-6" />
        ) : null}
        {guide.nodes.length > 0 ? (
          <div className="mt-8">
            <Diagram session={session} onOpenRoute={openFromDiagram} />
          </div>
        ) : null}
        <ul aria-label="Маршруты" className="mt-8 space-y-1.5">
          {routes.map((route, index) => (
            <li key={`${route.kind}/${route.id}`}>
              <RouteCard
                route={route}
                number={route.kind === "main" ? index + 1 : null}
                session={session}
                isOpen={openIds.has(route.id)}
                onToggle={() => toggle(route)}
              />
            </li>
          ))}
        </ul>
      </div>
    </Virtualizer>
  );
}

const COMPACT_FLOW = `%%{init: ${JSON.stringify({
  flowchart: { nodeSpacing: 24, rankSpacing: 28, padding: 10 },
  themeVariables: { fontSize: "13px" },
})}}%%`;

interface RouteCardProps {
  route: ReadingRoute;
  number: number | null;
  session: ReadingSession;
  isOpen: boolean;
  onToggle(): void;
}

function RouteCard({ route, number, session, isOpen, onToggle }: RouteCardProps) {
  const { plan, read, mark } = session;
  const lines = read.count(route.files);
  const isStarted = lines.read > 0 && lines.read < lines.total;
  const isRead = read.hasAll(route.files);
  const card = useRef<HTMLElement>(null!);
  const header = useRef<HTMLDivElement>(null!);
  const [headerHeight, setHeaderHeight] = useState(0);
  useResizeObserver({ ref: header, box: "border-box", onResize: ({ height = 0 }) => setHeaderHeight(height) });

  const toggle = () => {
    flushSync(onToggle);
    if (isOpen) card.current.scrollIntoView({ block: "nearest" });
  };
  return (
    <section
      ref={card}
      aria-label={route.title}
      data-route={route.id}
      style={{ "--route-header": `${headerHeight}px` } as CSSProperties}
      className="rounded-lg bg-sidebar"
    >
      <div
        ref={header}
        className={cn("flex items-start gap-1 rounded-lg bg-sidebar pr-2", isOpen && "sticky top-0 z-20")}
      >
        <button
          aria-expanded={isOpen}
          onClick={toggle}
          className="flex min-w-0 flex-1 items-start gap-2 rounded-lg px-3 py-2.5 text-left hover:bg-accent"
        >
          <Icon
            name="ChevronRight"
            className={cn("mt-[3px] size-3.5 shrink-0 text-subtle-foreground", isOpen && "rotate-90")}
          />
          <span className="w-4 shrink-0 text-[13px] leading-5 text-subtle-foreground tabular-nums">{number}</span>
          <span className="min-w-0 flex-1">
            <span className="block text-[14px] leading-5 font-medium text-foreground">
              <CodeText text={route.title} />
            </span>
            {isOpen ? null : (
              <span className="mt-0.5 block font-mono text-[12px] leading-5 text-subtle-foreground">
                {route.files.map(({ file }) => plan.fileNames.get(file.path)).join(", ")}
              </span>
            )}
          </span>
          {!isOpen && read.hasEdited(route.files) ? <EditedLabel /> : null}
          <span className="shrink-0 text-[13px] leading-5 text-subtle-foreground tabular-nums">
            {isStarted ? `${lines.read} из ` : ""}
            {formatLineCount(lines.total)}
          </span>
          {isRead ? (
            <span className="flex w-20 shrink-0 justify-end">
              <ReadIcon />
            </span>
          ) : (
            <ProgressBar {...lines} className="mt-2 w-20 shrink-0" />
          )}
        </button>
        <QuoteButton quote={quoteRoute(plan.guide.id, route)} className="mt-1.5" />
      </div>
      {isOpen ? (
        <div className="pr-3 pb-3 pl-[58px]">
          {route.reason ? (
            <p className="max-w-[720px] text-[14px] leading-5 text-foreground">
              <CodeText text={route.reason} />
            </p>
          ) : null}
          {route.flow ? (
            <Markdown content={`\`\`\`mermaid\n${COMPACT_FLOW}\n${route.flow}\n\`\`\``} className="my-3" />
          ) : null}
          <ul aria-label="Файлы" className="mt-1.5 -ml-1 space-y-1">
            {route.files.map((file) => (
              <RouteFileItem key={file.file.path} route={route} item={file} session={session} />
            ))}
          </ul>
          {route.kind === "mechanical" && !isRead ? (
            <Button size="sm" variant="outline" className="mt-2 text-[13px]" onClick={() => mark(route.files)}>
              Отметить всё прочитанным
            </Button>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}
