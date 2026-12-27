import { useMemo, useRef, useState, type CSSProperties } from "react";
import { flushSync } from "react-dom";
import { useResizeObserver } from "usehooks-ts";
import { Markdown } from "@get-bb/plugin-sdk/app";
import { Icon } from "@/components/ui/icon";
import { cn } from "@/lib/utils";
import { countDelta } from "../domain/route-files";
import { CodeText } from "./components/code-text";
import { FilePath, LineDelta } from "./components/file-info";
import { EditedLabel, ProgressBar, ReadIcon } from "./components/progress";
import { FILE_GROUP_TITLES, formatFileOf } from "./labels";
import { RouteFileItem } from "./route-file";
import { groupFiles } from "./state/file-groups";
import type { ReadingRoute } from "./state/reading-plan";
import type { ReadingSession } from "./state/use-reading-session";

const COMPACT_FLOW = `%%{init: ${JSON.stringify({
  flowchart: { nodeSpacing: 24, rankSpacing: 28, padding: 10 },
  themeVariables: { fontSize: "13px" },
})}}%%`;

interface RouteListProps {
  routes: readonly ReadingRoute[];
  session: ReadingSession;
  className?: string;
}

export function RouteList({ routes, session, className }: RouteListProps) {
  const [openIds, setOpenIds] = useState<ReadonlySet<string>>(
    () => new Set(routes.length === 1 ? routes.map(({ id }) => id) : []),
  );
  if (routes.length === 0) return null;
  return (
    <ul aria-label="Маршруты" className={cn("mt-8 space-y-5", className)}>
      {routes.map((route, index) => (
        <li key={route.id}>
          <RouteCard
            route={route}
            number={route.id ? index + 1 : null}
            session={session}
            isOpen={openIds.has(route.id)}
            onToggle={() => setOpenIds((ids) => ids.symmetricDifference(new Set([route.id])))}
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
  const { read } = session;
  const progress = read.count(route.files);
  const delta = countDelta(route.files);
  const isRead = progress.total > 0 && progress.read === progress.total;
  const isEdited = route.files.some((item) => read.isEdited(item));
  const groups = useMemo(() => groupFiles(route.files), [route.files]);
  const code = groups.find(({ id }) => id === "code");
  const rest = groups.filter((group) => group !== code);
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
      style={{ "--route-header": `${headerHeight}px` } as CSSProperties}
      className="rounded-lg border border-border bg-sidebar"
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
          <span className="min-w-0 flex-1 text-[14px] leading-5 font-medium text-foreground">
            <CodeText text={route.title} />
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
      {route.reason || route.flow ? (
        <div className="pr-3 pb-3 pl-[58px]">
          {route.reason ? (
            <p className="max-w-[720px] text-[14px] leading-5 text-foreground">
              <CodeText text={route.reason} />
            </p>
          ) : null}
          {route.flow ? (
            <Markdown content={`\`\`\`mermaid\n${COMPACT_FLOW}\n${route.flow}\n\`\`\``} className="mt-3" />
          ) : null}
        </div>
      ) : null}
      {isOpen ? (
        <div className="space-y-7 rounded-b-lg border-t border-border bg-background p-4">
          {groups.map(({ id, items }) => (
            <section key={id} aria-label={FILE_GROUP_TITLES[id]}>
              <h3 className="mb-2.5 text-[13px] leading-5 font-medium text-foreground">
                {FILE_GROUP_TITLES[id]} <span className="text-subtle-foreground">({items.length})</span>
              </h3>
              <ul className="space-y-3">
                {items.map((file) => (
                  <RouteFileItem key={file.file.path} item={file} session={session} />
                ))}
              </ul>
            </section>
          ))}
        </div>
      ) : (
        <button
          onClick={toggle}
          className="block w-full space-y-1.5 rounded-b-lg border-t border-border bg-background py-2.5 pr-3 pl-[58px] text-left text-[12px] leading-5 text-subtle-foreground hover:bg-accent"
        >
          {code ? (
            <span className="flex flex-wrap gap-x-4">
              {code.items.map(({ file }) => (
                <FilePath key={file.path} file={file} />
              ))}
            </span>
          ) : null}
          {rest.length > 0 ? (
            <span className="flex flex-wrap gap-x-4">
              {rest.map(({ id, items }) => (
                <span key={id}>
                  {FILE_GROUP_TITLES[id]} ({items.length})
                </span>
              ))}
            </span>
          ) : null}
        </button>
      )}
    </section>
  );
}
