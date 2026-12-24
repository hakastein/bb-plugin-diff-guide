import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { cn } from "@/lib/utils";
import { EditedLabel, ReadIcon } from "./components/progress";
import { UnreadList } from "./components/unread-list";
import { formatFileCount } from "./labels";
import {
  groupByFile,
  listPaths,
  listStops,
  type Place,
  type ReadingRoute,
  type ReadingStep,
  type Stop,
} from "./state/reading-plan";
import type { ReadingSession } from "./state/use-reading-session";

interface RouteListProps {
  session: ReadingSession;
  current: Place;
  onOpenStop(stop: Stop): void;
}

export function RouteList({ session, current, onOpenStop }: RouteListProps) {
  const { plan, read } = session;
  const scroller = useRef<HTMLDivElement>(null);
  useEffect(() => {
    scroller.current?.querySelector('[aria-current="true"]')?.scrollIntoView({ block: "nearest" });
  }, [current.step.key]);
  return (
    <div ref={scroller} className="min-h-0 flex-1 overflow-y-auto p-2">
      <UnreadList items={plan.routes} isRead={(route) => read.hasAll(listStops(route))} current={current.route}>
        {(routes) =>
          routes.map((route) => (
            <RouteItem
              key={`${route.kind}/${route.id}`}
              session={session}
              route={route}
              current={current}
              onOpenStop={onOpenStop}
            />
          ))
        }
      </UnreadList>
    </div>
  );
}

function RouteItem({ session, route, current, onOpenStop }: RouteListProps & { route: ReadingRoute }) {
  const { plan, read, mark } = session;
  /** Null until the reader opens or closes the route; the current one is open by itself. */
  const [chosen, setChosen] = useState<boolean | null>(null);
  const isOpen = chosen ?? current.route === route;
  const stops = listStops(route);
  const lines = read.count(stops);
  const isDone = read.hasAll(stops);
  return (
    <section className={isOpen ? "mb-3" : undefined}>
      <button
        aria-expanded={isOpen}
        onClick={() => setChosen(!isOpen)}
        className="flex min-h-9 w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-[14px] font-medium text-foreground hover:bg-accent"
      >
        <Icon
          name="ChevronRight"
          className={cn("size-3.5 shrink-0 text-subtle-foreground transition-transform", isOpen && "rotate-90")}
        />
        <span className="min-w-0 flex-1">{route.title}</span>
        {isDone ? (
          <ReadIcon />
        ) : (
          <span
            title="Прочитано строк"
            className="shrink-0 text-[13px] font-normal text-subtle-foreground tabular-nums"
          >
            {lines.read}/{lines.total}
          </span>
        )}
      </button>
      {isOpen
        ? groupByFile(route.steps).map(({ path, steps }) => (
            <div key={steps[0]?.key} className="mb-2">
              {path !== null && route.kind !== "unplaced" ? (
                <div
                  title={path}
                  className="flex items-center gap-2 px-2 pt-1 pb-0.5 text-[12px] leading-[18px] text-subtle-foreground"
                >
                  <Icon name="File" className="size-3.5 w-4 shrink-0" />
                  <span className="truncate font-mono">{plan.fileNames.get(path)}</span>
                </div>
              ) : null}
              {steps.map((step) => (
                <StepItem
                  key={step.key}
                  session={session}
                  step={step}
                  number={route.steps.indexOf(step) + 1}
                  current={current}
                  onOpenStop={onOpenStop}
                />
              ))}
            </div>
          ))
        : null}
      {isOpen && route.kind === "mechanical" && !isDone ? (
        <Button size="sm" variant="outline" className="mt-1.5 ml-8 text-[13px]" onClick={() => mark(stops, true)}>
          Отметить всё прочитанным
        </Button>
      ) : null}
    </section>
  );
}

interface StepItemProps extends RouteListProps {
  step: ReadingStep;
  number: number;
}

function StepItem({ session, step, number, current, onOpenStop }: StepItemProps) {
  const [first] = step.stops;
  const isCurrent = step === current.step;
  const isRead = session.read.hasAll(step.stops);
  const paths = listPaths(step);
  return (
    <div className={cn("rounded-md", isCurrent && "bg-accent", paths.length > 1 && "pb-1")}>
      <button
        aria-current={isCurrent ? "true" : undefined}
        onClick={() => first && onOpenStop(first)}
        className={cn(
          "flex min-h-8 w-full items-start gap-2 rounded-md px-2 py-1.5 text-left text-[14px] leading-5 hover:bg-accent",
          isRead ? "text-subtle-foreground" : "text-foreground",
          isCurrent && "font-medium text-foreground",
        )}
      >
        <span className="w-4 shrink-0 text-right text-[13px] font-normal text-subtle-foreground tabular-nums">
          {number}
        </span>
        <span className="min-w-0 flex-1">{step.title}</span>
        {session.read.hasEdited(step.stops) ? <EditedLabel /> : null}
        {isRead ? <ReadIcon /> : null}
      </button>
      {paths.length > 1 ? (
        <StepFiles session={session} step={step} paths={paths} current={current} onOpenStop={onOpenStop} />
      ) : null}
    </div>
  );
}

/** Files listed under a step; the rest are counted. */
const SHOWN_FILES = 3;

function StepFiles({ session, step, paths, current, onOpenStop }: Omit<StepItemProps, "number"> & { paths: string[] }) {
  const shown = paths.length > SHOWN_FILES + 1 ? paths.slice(0, SHOWN_FILES) : paths;
  const hidden = paths.slice(shown.length);
  return (
    <div className="text-[12px] leading-[18px] text-subtle-foreground">
      {shown.map((path) => {
        const stops = step.stops.filter(({ file }) => file.path === path);
        const isCurrent = stops.includes(current.stop);
        return (
          <button
            key={path}
            title={path}
            aria-current={isCurrent ? "true" : undefined}
            onClick={() => stops[0] && onOpenStop(stops[0])}
            className={cn(
              "flex w-full items-center gap-2 rounded-md py-0.5 pr-2 pl-8 text-left hover:bg-accent hover:text-foreground",
              isCurrent && "text-foreground",
            )}
          >
            <span className="min-w-0 flex-1 truncate font-mono">{session.plan.fileNames.get(path)}</span>
            {session.read.hasAll(stops) && !session.read.hasAll(step.stops) ? <ReadIcon /> : null}
          </button>
        );
      })}
      {hidden.length > 0 ? (
        <div title={hidden.join("\n")} className="py-0.5 pl-8">
          и ещё {formatFileCount(hidden.length)}
        </div>
      ) : null}
    </div>
  );
}
