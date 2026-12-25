import { Markdown } from "@get-bb/plugin-sdk/app";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import type { ChangedFile } from "../domain/diff";
import type { ReadLines } from "../domain/read-lines";
import { LineDelta } from "./components/file-info";
import { ProgressBar, ReadIcon } from "./components/progress";
import { UnreadList } from "./components/unread-list";
import { Diagram } from "./diagram/diagram";
import { KeyCode } from "./diff/key-code";
import { formatFileCount, formatLineCount } from "./labels";
import { listStops, type ReadingRoute, type RouteFile, type Stop } from "./state/reading-plan";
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
              <ul aria-label="Маршруты" className="space-y-3">
                {shown.map((route) => (
                  <li key={`${route.kind}/${route.id}`}>
                    <RouteCard
                      route={route}
                      number={route.kind === "main" ? routes.indexOf(route) + 1 : null}
                      session={session}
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

const COMPACT_FLOW = `%%{init: ${JSON.stringify({
  flowchart: { nodeSpacing: 24, rankSpacing: 28, padding: 10 },
  themeVariables: { fontSize: "13px" },
})}}%%`;

interface RouteCardProps {
  route: ReadingRoute;
  number: number | null;
  session: ReadingSession;
  onOpen(): void;
}

function RouteCard({ route, number, session, onOpen }: RouteCardProps) {
  const { plan, read, openStop } = session;
  const stops = listStops(route);
  const lines = read.count(stops);
  const isStarted = lines.read > 0 && lines.read < lines.total;
  const isDescribed = route.files.some(({ note }) => note !== null);
  return (
    <section aria-label={route.title} className="rounded-lg bg-sidebar p-1">
      <button onClick={onOpen} className="flex w-full items-start gap-3 rounded-md px-3 py-2 text-left hover:bg-accent">
        <span className="w-5 shrink-0 text-[13px] leading-5 text-subtle-foreground tabular-nums">{number}</span>
        <span className="min-w-0 flex-1">
          <span className="flex items-start gap-3">
            <span className="min-w-0 flex-1 text-[14px] leading-5 font-medium text-foreground">{route.title}</span>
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
          </span>
          {route.reason ? (
            <span className="mt-1 block max-w-[640px] text-[14px] leading-5 text-foreground">{route.reason}</span>
          ) : null}
          {isDescribed ? null : <FileNames files={route.files} names={plan.fileNames} />}
        </span>
      </button>
      {route.flow ? (
        <Markdown content={`\`\`\`mermaid\n${COMPACT_FLOW}\n${route.flow}\n\`\`\``} className="mt-1 mr-3 mb-2 ml-11" />
      ) : null}
      {isDescribed ? (
        <ul aria-label="Файлы" className="mr-3 mb-2 ml-8 space-y-1">
          {route.files.map((file) => (
            <li key={file.file.path}>
              <FileRow
                file={file}
                name={plan.fileNames.get(file.file.path) ?? file.file.path}
                onOpen={() => openStop(file.firstStop)}
              />
              {file.keyCode ? (
                <div className="mt-1 mb-3 ml-3">
                  <KeyCode guideId={plan.guide.id} piece={file.keyCode} />
                </div>
              ) : null}
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  );
}

function FileRow({ file: { file, lines, note }, name, onOpen }: { file: RouteFile; name: string; onOpen(): void }) {
  return (
    <button onClick={onOpen} title={file.path} className="block w-full rounded-md px-3 py-1 text-left hover:bg-accent">
      <span className="flex items-baseline gap-3">
        <span className="min-w-0 truncate font-mono text-[13px] leading-5 text-foreground">{name}</span>
        <LineDelta lines={lines} />
        {FILE_KINDS[file.kind] ? (
          <span className="shrink-0 text-[12px] leading-5 text-subtle-foreground">{FILE_KINDS[file.kind]}</span>
        ) : null}
      </span>
      {note ? <span className="block max-w-[640px] text-[13px] leading-5 text-muted-foreground">{note}</span> : null}
    </button>
  );
}

const FILE_KINDS: Partial<Record<ChangedFile["kind"], string>> = {
  added: "новый файл",
  deleted: "файл удалён",
  renamed: "переименован",
};

const SHOWN_FILES = 4;

function FileNames({ files, names }: { files: readonly RouteFile[]; names: ReadonlyMap<string, string> }) {
  const hidden = files.length - SHOWN_FILES;
  return (
    <span className="mt-1.5 flex flex-wrap gap-x-3 font-mono text-[12px] leading-5 text-subtle-foreground">
      {files.slice(0, SHOWN_FILES).map(({ file: { path } }) => (
        <span key={path} title={path}>
          {names.get(path)}
        </span>
      ))}
      {hidden > 0 ? <span className="font-sans">и ещё {formatFileCount(hidden)}</span> : null}
    </span>
  );
}

function openFirstUnread(stops: readonly Stop[], read: ReadLines, open: (stop: Stop) => void): void {
  const target = stops.find((stop) => !read.hasAll([stop])) ?? stops[0];
  if (target) open(target);
}
