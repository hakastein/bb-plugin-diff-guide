import { Markdown } from "@get-bb/plugin-sdk/app";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import type { ReadLines } from "../domain/read-lines";
import { ProgressBar, ReadIcon } from "./components/progress";
import { UnreadList } from "./components/unread-list";
import { Diagram } from "./diagram/diagram";
import { formatFileCount, formatLineCount } from "./labels";
import { listPaths, listStops, type ReadingRoute, type Stop } from "./state/reading-plan";
import type { ReadingSession } from "./state/use-reading-session";

export function Overview({ session }: { session: ReadingSession }) {
  const { plan, read, openStop } = session;
  const { guide, routes, files, places } = plan;
  const openRoute = (route: ReadingRoute) => openFirstUnread(listStops(route), read, openStop);
  return (
    <div className="min-h-0 flex-1 overflow-y-auto">
      <div className="mx-auto max-w-[1080px] px-4 py-6 @4xl:px-8 @4xl:py-10">
        <div className="flex flex-col items-start gap-4 @3xl:flex-row">
          <div className="min-w-0 flex-1">
            <h1 className="max-w-[720px] text-[20px] leading-7 font-medium text-balance text-foreground">
              {guide.title}
            </h1>
            <p className="mt-1 text-[13px] leading-5 text-subtle-foreground">
              {formatFileCount(files.length)} · {formatLineCount(read.count(files).total)} · относительно {guide.base}
            </p>
          </div>
          <StartButton session={session} stops={places.map(({ stop }) => stop)} />
        </div>
        {guide.overview ? (
          <Markdown content={guide.overview} className="mt-5 max-w-[720px] text-[14px] leading-6" />
        ) : null}
        {guide.nodes.length > 0 ? (
          <div className="mt-8">
            <Diagram session={session} onOpenRoute={openRoute} />
          </div>
        ) : null}
        <div className="mt-8">
          <UnreadList items={routes} isRead={(route) => read.hasAll(listStops(route))}>
            {(shown) => (
              <ul aria-label="Маршруты" className="space-y-1">
                {shown.map((route) => (
                  <li key={`${route.kind}/${route.id}`}>
                    <RouteCard
                      route={route}
                      number={route.kind === "main" ? routes.indexOf(route) + 1 : null}
                      fileNames={plan.fileNames}
                      read={read}
                      onOpen={() => openRoute(route)}
                    />
                  </li>
                ))}
              </ul>
            )}
          </UnreadList>
        </div>
      </div>
    </div>
  );
}

function StartButton({ session, stops }: { session: ReadingSession; stops: Stop[] }) {
  const { plan, read, openStop } = session;
  if (stops.length === 0) return null;
  const isDone = read.hasAll(stops);
  const isStarted = read.count(plan.files).read > 0;
  return (
    <Button
      variant={isDone ? "outline" : "default"}
      className="text-[14px]"
      onClick={() => openFirstUnread(stops, read, openStop)}
    >
      {isDone ? "Прочитать ещё раз" : isStarted ? "Продолжить" : "Начать чтение"}
      <Icon name="ChevronRight" className="size-4" />
    </Button>
  );
}

interface RouteCardProps {
  route: ReadingRoute;
  number: number | null;
  fileNames: ReadonlyMap<string, string>;
  read: ReadLines;
  onOpen(): void;
}

const SHOWN_FILES = 4;

function RouteCard({ route, number, fileNames, read, onOpen }: RouteCardProps) {
  const stops = listStops(route);
  const lines = read.count(stops);
  const isStarted = lines.read > 0 && lines.read < lines.total;
  const paths = [...new Set(route.steps.flatMap(listPaths))];
  const hidden = paths.length - SHOWN_FILES;
  return (
    <button
      onClick={onOpen}
      className="flex w-full items-start gap-3 rounded-lg bg-sidebar px-4 py-3 text-left hover:bg-accent"
    >
      <span className="w-5 shrink-0 text-[13px] leading-5 text-subtle-foreground tabular-nums">{number}</span>
      <span className="min-w-0 flex-1">
        <span className="block text-[14px] leading-5 font-medium text-foreground">{route.title}</span>
        {route.reason ? (
          <span className="mt-1 mb-1.5 block max-w-[640px] text-[14px] leading-5 text-foreground">{route.reason}</span>
        ) : null}
        <span className="flex flex-wrap gap-x-3 font-mono text-[12px] leading-5 text-subtle-foreground">
          {paths.slice(0, SHOWN_FILES).map((path) => (
            <span key={path} title={path}>
              {fileNames.get(path)}
            </span>
          ))}
          {hidden > 0 ? <span className="font-sans">и ещё {formatFileCount(hidden)}</span> : null}
        </span>
      </span>
      <span className="shrink-0 text-[13px] leading-5 text-subtle-foreground tabular-nums">
        {isStarted ? `${lines.read} из ` : ""}
        {formatLineCount(lines.total)}
      </span>
      {read.hasAll(stops) ? (
        <span className="flex w-20 shrink-0 justify-end">
          <ReadIcon />
        </span>
      ) : (
        <ProgressBar {...lines} className="mt-2 w-20 shrink-0" />
      )}
    </button>
  );
}

function openFirstUnread(stops: readonly Stop[], read: ReadLines, open: (stop: Stop) => void): void {
  const target = stops.find((stop) => !read.hasAll([stop])) ?? stops[0];
  if (target) open(target);
}
