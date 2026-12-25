import { useRef, useState } from "react";
import { Virtualizer } from "@pierre/diffs/react";
import { Markdown } from "@get-bb/plugin-sdk/app";
import { Button } from "@/components/ui/button";
import { CodeText } from "./components/code-text";
import { ProgressBar, ReadIcon } from "./components/progress";
import { UnreadList } from "./components/unread-list";
import { Diagram } from "./diagram/diagram";
import { formatFileCount, formatLineCount } from "./labels";
import { RouteFileItem } from "./route-file";
import type { ReadingRoute } from "./state/reading-plan";
import type { ReadingSession } from "./state/use-reading-session";

export function Overview({ session }: { session: ReadingSession }) {
  const { plan, read } = session;
  const { guide, routes, files } = plan;
  /** A card that is read now stays: hiding it would move the page under the reader. */
  const [readBefore] = useState(() => new Set(routes.filter((route) => read.hasAll(route.files)).map(({ id }) => id)));
  const page = useRef<HTMLDivElement>(null);
  const scrollToRoute = (route: ReadingRoute) =>
    page.current?.querySelector(`[data-route="${route.id}"]`)?.scrollIntoView({ block: "start" });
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
        <Contents session={session} onOpenRoute={scrollToRoute} />
        {guide.nodes.length > 0 ? (
          <div className="mt-8">
            <Diagram session={session} onOpenRoute={scrollToRoute} />
          </div>
        ) : null}
        <div className="mt-8">
          <UnreadList items={routes} isRead={({ id }) => readBefore.has(id)}>
            {(shown) => (
              <ul aria-label="Маршруты" className="space-y-3">
                {shown.map((route) => (
                  <li key={`${route.kind}/${route.id}`}>
                    <RouteCard
                      route={route}
                      number={route.kind === "main" ? routes.indexOf(route) + 1 : null}
                      session={session}
                    />
                  </li>
                ))}
              </ul>
            )}
          </UnreadList>
        </div>
      </div>
    </Virtualizer>
  );
}

interface ContentsProps {
  session: ReadingSession;
  onOpenRoute(route: ReadingRoute): void;
}

function Contents({ session: { plan, read }, onOpenRoute }: ContentsProps) {
  const routes = plan.routes.filter(({ kind }) => kind === "main");
  if (routes.length < 2) return null;
  return (
    <nav aria-label="Что сделано" className="mt-6 max-w-[720px]">
      <h2 className="text-[13px] leading-5 text-subtle-foreground">Что сделано</h2>
      <ol className="mt-1 -ml-2">
        {routes.map((route, index) => (
          <li key={route.id}>
            <button
              onClick={() => onOpenRoute(route)}
              className="flex w-full gap-2 rounded-md px-2 py-1 text-left hover:bg-accent"
            >
              <span className="w-4 shrink-0 text-[13px] leading-5 text-subtle-foreground tabular-nums">
                {index + 1}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-[14px] leading-5 text-foreground">
                  <CodeText text={route.title} />
                </span>
                <span className="block font-mono text-[12px] leading-5 text-subtle-foreground">
                  {route.files.map(({ file }) => plan.fileNames.get(file.path)).join(", ")}
                </span>
              </span>
              {read.hasAll(route.files) ? <ReadIcon /> : null}
            </button>
          </li>
        ))}
      </ol>
    </nav>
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
}

function RouteCard({ route, number, session }: RouteCardProps) {
  const { read, mark } = session;
  const lines = read.count(route.files);
  const isStarted = lines.read > 0 && lines.read < lines.total;
  const isRead = read.hasAll(route.files);
  return (
    <section
      aria-label={route.title}
      data-route={route.id}
      className="flex scroll-mt-2 gap-3 rounded-lg bg-sidebar px-4 py-3"
    >
      <span className="w-5 shrink-0 text-[13px] leading-5 text-subtle-foreground tabular-nums">{number}</span>
      <div className="min-w-0 flex-1">
        <div className="flex items-start gap-3">
          <h2 className="min-w-0 flex-1 text-[14px] leading-5 font-medium text-foreground">
            <CodeText text={route.title} />
          </h2>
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
        </div>
        {route.reason ? (
          <p className="mt-1 max-w-[720px] text-[14px] leading-5 text-foreground">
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
          <Button size="sm" variant="outline" className="mt-2 text-[13px]" onClick={() => mark(route.files, true)}>
            Отметить всё прочитанным
          </Button>
        ) : null}
      </div>
    </section>
  );
}
