import { useRef, useState, type CSSProperties, type RefObject } from "react";
import { flushSync } from "react-dom";
import { useResizeObserver } from "usehooks-ts";
import { Markdown } from "@get-bb/plugin-sdk/app";
import { Icon } from "@/components/ui/icon";
import { cn } from "@/lib/utils";
import { countDelta } from "../domain/route-files";
import { CodeText } from "./components/code-text";
import { LineDelta } from "./components/file-info";
import { EditedLabel, ProgressBar, ReadIcon } from "./components/progress";
import { formatFileOf } from "./labels";
import { RouteFileItem } from "./route-file";
import type { ReadingRoute } from "./state/reading-plan";
import type { ReadingSession } from "./state/use-reading-session";

const COMPACT_FLOW = `%%{init: ${JSON.stringify({
  flowchart: { nodeSpacing: 24, rankSpacing: 28, padding: 10 },
  themeVariables: { fontSize: "13px" },
})}}%%`;

export function useOpenRoutes(routes: readonly ReadingRoute[], page: RefObject<HTMLElement | null>) {
  const [openIds, setOpenIds] = useState<ReadonlySet<string>>(
    () => new Set(routes.length === 1 ? routes.map(({ id }) => id) : []),
  );
  const toggle = ({ id }: ReadingRoute) => setOpenIds((ids) => ids.symmetricDifference(new Set([id])));
  const openFromDiagram = (id: string) => {
    flushSync(() => setOpenIds((ids) => ids.union(new Set([id]))));
    page.current?.querySelector(`[data-route="${id}"]`)?.scrollIntoView({ block: "start" });
  };
  return { openIds, toggle, openFromDiagram };
}

interface RouteListProps {
  routes: readonly ReadingRoute[];
  session: ReadingSession;
  openIds: ReadonlySet<string>;
  onToggle(route: ReadingRoute): void;
  className?: string;
}

export function RouteList({ routes, session, openIds, onToggle, className }: RouteListProps) {
  if (routes.length === 0) return null;
  return (
    <ul aria-label="Маршруты" className={cn("mt-8 space-y-1.5", className)}>
      {routes.map((route, index) => (
        <li key={route.id}>
          <RouteCard
            route={route}
            number={route.id ? index + 1 : null}
            session={session}
            isOpen={openIds.has(route.id)}
            onToggle={() => onToggle(route)}
          />
        </li>
      ))}
    </ul>
  );
}

interface RouteCardProps {
  route: ReadingRoute;
  number: number | null;
  session: ReadingSession;
  isOpen: boolean;
  onToggle(): void;
}

function RouteCard({ route, number, session, isOpen, onToggle }: RouteCardProps) {
  const { plan, read } = session;
  const progress = read.count(route.files);
  const delta = countDelta(route.files);
  const isRead = progress.total > 0 && progress.read === progress.total;
  const isEdited = route.files.some((item) => read.isEdited(item));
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
      <div ref={header} className={cn("rounded-lg bg-sidebar", isOpen && "sticky top-0 z-20")}>
        <button
          aria-expanded={isOpen}
          onClick={toggle}
          className="flex w-full items-start gap-2 rounded-lg px-3 py-2.5 text-left hover:bg-accent"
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
          {!isOpen && isEdited ? <EditedLabel /> : null}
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
        </button>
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
          <ul aria-label="Файлы" className="mt-4 space-y-4">
            {route.files.map((file) => (
              <RouteFileItem key={file.file.path} route={route} item={file} session={session} />
            ))}
          </ul>
        </div>
      ) : null}
    </section>
  );
}
