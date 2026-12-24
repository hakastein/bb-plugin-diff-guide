import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { cn } from "@/lib/utils";
import { ReadIcon } from "./components/progress";
import { UnreadList } from "./components/unread-list";
import { formatFileCount } from "./labels";
import { listPaths, listStops, type Place, type ReadingRoute, type ReadingStep, type Stop } from "./state/reading-plan";
import type { ReadingSession } from "./state/use-reading-session";

interface RouteListProps {
  session: ReadingSession;
  current: Place;
  onOpenStop(stop: Stop): void;
}

export function RouteList({ session, current, onOpenStop }: RouteListProps) {
  const { plan, read } = session;
  return (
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
        ? route.steps.map((step, index) => (
            <StepItem
              key={step.key}
              step={step}
              number={index + 1}
              fileNames={plan.fileNames}
              hasFiles={route.kind !== "unplaced"}
              isCurrent={step === current.step}
              isRead={read.hasAll(step.stops)}
              onOpenStop={onOpenStop}
            />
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

interface StepItemProps {
  step: ReadingStep;
  number: number;
  fileNames: ReadonlyMap<string, string>;
  /** False when the title of the step is the file itself. */
  hasFiles: boolean;
  isCurrent: boolean;
  isRead: boolean;
  onOpenStop(stop: Stop): void;
}

function StepItem({ step, number, fileNames, hasFiles, isCurrent, isRead, onOpenStop }: StepItemProps) {
  const [first] = step.stops;
  return (
    <button
      aria-current={isCurrent ? "true" : undefined}
      onClick={() => first && onOpenStop(first)}
      className={cn(
        "flex min-h-8 w-full items-start gap-2 rounded-md px-2 py-1.5 text-left text-[14px] leading-5 hover:bg-accent",
        isRead ? "text-subtle-foreground" : "text-foreground",
        isCurrent && "bg-accent font-medium text-foreground",
      )}
    >
      <span className="w-4 shrink-0 text-right text-[13px] font-normal text-subtle-foreground tabular-nums">
        {number}
      </span>
      <span className="min-w-0 flex-1">
        {step.title}
        {hasFiles ? <StepFiles paths={listPaths(step)} names={fileNames} /> : null}
      </span>
      {isRead ? <ReadIcon /> : null}
    </button>
  );
}

/** Files listed under a step; the rest are counted. */
const SHOWN_FILES = 3;

function StepFiles({ paths, names }: { paths: string[]; names: ReadonlyMap<string, string> }) {
  const shown = paths.length > SHOWN_FILES + 1 ? paths.slice(0, SHOWN_FILES) : paths;
  const hidden = paths.slice(shown.length);
  const line = "block truncate text-[12px] leading-[18px] font-normal text-subtle-foreground";
  return (
    <>
      {shown.map((path) => (
        <span key={path} title={path} className={`${line} font-mono`}>
          {names.get(path) ?? path}
        </span>
      ))}
      {hidden.length > 0 ? (
        <span title={hidden.join("\n")} className={line}>
          и ещё {formatFileCount(hidden.length)}
        </span>
      ) : null}
    </>
  );
}
