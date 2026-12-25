import { useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { cn } from "@/lib/utils";
import { formatPieces } from "../domain/piece-notation";
import type { ReadLines } from "../domain/read-lines";
import { Notice } from "./components/notice";
import { EditedLabel, ReadIcon } from "./components/progress";
import { Split } from "./components/split";
import { ViewButtons } from "./components/view-buttons";
import { DiffView } from "./diff/diff-view";
import { getFileName, getFolder } from "./labels";
import { RouteList } from "./route-list";
import type { Place, ReadingRoute, ReadingStep, Stop } from "./state/reading-plan";
import type { ReadingSession } from "./state/use-reading-session";

/** The guide step by step: routes on the left, the code of the current stop on the right. */
export function Routes({ session }: { session: ReadingSession }) {
  const [isListOpen, setListOpen] = useState(false);
  const place = session.plan.places[session.position];
  if (place === undefined) return <Notice>В ветке нет изменений</Notice>;
  const { route, step, stop } = place;
  const openStop = (target: Stop) => {
    session.openStop(target);
    setListOpen(false);
  };
  return (
    <Split
      id="routes"
      label="Маршруты"
      barTitle={route.title}
      barCount={`${route.steps.indexOf(step) + 1} из ${route.steps.length}`}
      isListOpen={isListOpen}
      onToggleList={() => setListOpen(!isListOpen)}
      onCodeResize={session.setCodeWidth}
      list={<RouteList session={session} current={place} onOpenStop={openStop} />}
    >
      {(listButton) => (
        <>
          <div className="shrink-0 border-b border-border-seam px-4 pt-3 pb-2">
            {route.reason && route.steps[0] === step ? <RouteReason route={route} /> : null}
            <StepHeader session={session} place={place} listButton={listButton} />
            {step.note ? <p className="max-w-3xl pb-1 text-[14px] leading-5 text-foreground">{step.note}</p> : null}
            <div className="flex min-h-8 items-center gap-3">
              <StopTabs step={step} current={stop} read={session.read} onOpen={openStop} />
              <ViewButtons {...session} />
            </div>
          </div>
          <DiffView key={stop.file.path} session={session} file={stop.file} place={place} />
        </>
      )}
    </Split>
  );
}

function RouteReason({ route }: { route: ReadingRoute }) {
  return (
    <div className="mb-2 max-w-3xl border-b border-border-seam pb-3 text-[14px] leading-5 text-foreground">
      <p className="font-medium">{route.title}</p>
      <p className="mt-1">{route.reason}</p>
    </div>
  );
}

interface StepHeaderProps {
  session: ReadingSession;
  place: Place;
  listButton: ReactNode;
}

function StepHeader({ session, place, listButton }: StepHeaderProps) {
  const { position, following, previous, next } = session;
  return (
    <div className="flex items-start gap-3">
      {listButton}
      <h2 className="min-w-0 flex-1 py-1 text-[16px] leading-6 font-medium text-foreground">{place.step.title}</h2>
      {session.read.hasEdited(place.step.stops) ? <EditedLabel className="leading-8" /> : null}
      <Button
        size="sm"
        variant="ghost"
        aria-label="Назад"
        className="w-8 px-0"
        disabled={position === 0}
        onClick={previous}
      >
        <Icon name="ChevronLeft" className="size-4" />
      </Button>
      <Button size="sm" className="max-w-[45%] text-[13px]" onClick={next}>
        <span className="truncate">
          {following === null ? "Готово" : "Дальше"}
          {following && following.route !== place.route ? (
            <span className="hidden @2xl:inline">: {following.route.title}</span>
          ) : null}
        </span>
        <Icon name="ChevronRight" className="size-4" />
      </Button>
    </div>
  );
}

interface StopTabsProps {
  step: ReadingStep;
  current: Stop;
  read: ReadLines;
  onOpen(stop: Stop): void;
}

function StopTabs({ step: { stops }, current, read, onOpen }: StopTabsProps) {
  const isOnly = stops.length === 1;
  return (
    <div role="tablist" aria-label="Места шага" className="flex min-w-0 flex-1 flex-wrap gap-1">
      {stops.map((stop, index) => {
        const isActive = stop === current;
        const pieces = formatPieces(stop.pieces);
        return (
          <button
            key={pieces.join(" ")}
            role="tab"
            aria-selected={isActive}
            title={pieces.join("\n")}
            onClick={() => onOpen(stop)}
            className={cn(
              "flex min-w-0 items-center gap-1.5 rounded-md px-2 py-0.5 font-mono text-[13px] leading-6",
              isActive ? "text-foreground" : "text-subtle-foreground hover:text-foreground",
              isOnly ? "-ml-2" : isActive && "bg-accent",
            )}
          >
            <span className="truncate">{nameStop(stop, stops[index - 1])}</span>
            {isOnly ? (
              <span className="hidden truncate text-subtle-foreground @2xl:inline">{getFolder(stop.file.path)}</span>
            ) : null}
            {!isOnly && read.hasAll([stop]) ? <ReadIcon /> : null}
          </button>
        );
      })}
    </div>
  );
}

/** The file with the lines; the lines alone when the previous stop is in the same file. */
function nameStop(stop: Stop, previous: Stop | undefined): string {
  const [piece = ""] = formatPieces(stop.pieces);
  return previous?.file === stop.file ? piece.slice(stop.file.path.length) : getFileName(piece);
}
