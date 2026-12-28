import { useMemo, useRef, useState, type CSSProperties } from "react";
import { flushSync } from "react-dom";
import { useResizeObserver } from "usehooks-ts";
import { Icon } from "@/components/ui/icon";
import { cn } from "@/lib/utils";
import { countDelta } from "../domain/route-files";
import { CodeText } from "./components/code-text";
import { FileName, LineDelta } from "./components/file-info";
import { useScrollAnchor } from "./components/page-scroller";
import { EditedLabel, ProgressBar, ReadIcon } from "./components/progress";
import { FILE_GROUP_TITLES, formatFileOf, nameFiles } from "./labels";
import { toggleArea } from "./components/toggle-area";
import { RouteFlow } from "./route-flow";
import { RouteFileItem } from "./route-file";
import { groupFiles, type FileGroupId } from "./state/file-groups";
import type { ReadingRoute, RouteFile } from "./state/reading-plan";
import type { ReadingSession } from "./state/use-reading-session";

const SURFACE = "bg-(--route-surface) [--route-surface:var(--secondary)] [--route-arrow:var(--subtle-foreground)]";
// The colors are inherited, so an element with open diffs in it must not have this, or every line would be restyled.
// The arrow takes its color from here too, because `group-hover` on it needs a `group` class on the card. That class
// makes Chromium restyle the whole card on hover for bb's `group-hover` rules, even after the class is removed.
const HOVER =
  "hover:[--route-surface:color-mix(in_oklab,var(--foreground)_6%,var(--secondary))] hover:[--route-arrow:var(--foreground)]";
const STICKY_HEADER =
  "sticky top-0 z-20 after:pointer-events-none after:absolute after:inset-x-0 after:top-full after:h-1.5 after:bg-linear-to-b after:from-(--route-surface) after:to-transparent";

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
  const names = useMemo(() => nameFiles(route.files.map(({ file }) => file.path)), [route.files]);
  const card = useRef<HTMLElement>(null!);
  const header = useRef<HTMLDivElement>(null!);
  const scrollAnchor = useScrollAnchor();
  const [headerHeight, setHeaderHeight] = useState(0);
  useResizeObserver({ ref: header, box: "border-box", onResize: ({ height = 0 }) => setHeaderHeight(height) });

  const toggle = () => {
    flushSync(onToggle);
    if (!isOpen) return;
    card.current.scrollIntoView({ block: "nearest" });
    // What the anchor keeps may stand below the closed card, and putting it back would push the card under the headers.
    scrollAnchor?.holdAbove(card.current);
  };
  return (
    <section
      ref={card}
      aria-label={route.title}
      style={{ "--route-header": `${headerHeight}px` } as CSSProperties}
      className={cn("overflow-clip rounded-xl", SURFACE, !isOpen && HOVER)}
    >
      <div ref={header} className={cn("bg-(--route-surface)", isOpen && STICKY_HEADER, isOpen && HOVER)}>
        <button
          aria-expanded={isOpen}
          onClick={toggle}
          className="flex w-full cursor-pointer items-start gap-2 rounded-xl px-4 pt-3.5 pb-2 text-left focus-visible:ring-1 focus-visible:ring-ring focus-visible:outline-none focus-visible:ring-inset"
        >
          <Icon
            name="ChevronRight"
            className={cn(
              "mt-[3px] size-3.5 shrink-0 text-(--route-arrow) transition-transform",
              isOpen && "rotate-90",
            )}
          />
          <span className="min-w-0 flex-1 text-[15px] leading-5 font-semibold text-foreground">
            {number ? <span className="mr-2 font-normal text-subtle-foreground tabular-nums">{number}</span> : null}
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
        <div
          {...toggleArea(toggle)}
          className={cn(
            "cursor-pointer space-y-2 pr-4 pb-1 pl-[38px]",
            isOpen && "hover:bg-(--route-surface)",
            isOpen && HOVER,
          )}
        >
          {route.reason ? (
            <p className="max-w-[720px] text-[14px] leading-[21px] text-foreground">
              <CodeText text={route.reason} />
            </p>
          ) : null}
          {route.flow ? <RouteFlow flow={route.flow} /> : null}
        </div>
      ) : null}
      {isOpen ? (
        <div className="space-y-7 pt-4 pb-4">
          {groups.map(({ id, items }) => (
            <section key={id} aria-label={FILE_GROUP_TITLES[id]}>
              <h3 className="mb-2 px-4">
                <GroupTitle id={id} files={items} />
              </h3>
              <ul className="space-y-2.5 px-2">
                {items.map((file) => (
                  <RouteFileItem key={file.file.path} item={file} session={session} />
                ))}
              </ul>
            </section>
          ))}
        </div>
      ) : (
        <div {...toggleArea(toggle)} className="cursor-pointer space-y-3 px-4 pt-3 pb-4">
          {groups.map(({ id, items }) => (
            <span key={id} className="block">
              <GroupTitle id={id} files={items} />
              <span className="flex flex-wrap gap-x-3 pt-0.5 pl-[22px]">
                {items.map(({ file }) => (
                  <FileName key={file.path} file={file} name={names.get(file.path) ?? file.path} />
                ))}
              </span>
            </span>
          ))}
        </div>
      )}
    </section>
  );
}

const GROUP_ICONS: Record<FileGroupId, string> = { code: "Code", tests: "Beaker", docs: "FileText" };

function GroupTitle({ id, files }: { id: FileGroupId; files: readonly RouteFile[] }) {
  return (
    <span className="flex items-center gap-2 text-[12px] leading-5 font-medium text-muted-foreground">
      <Icon name={GROUP_ICONS[id]} aria-hidden className="size-3.5 shrink-0 text-subtle-foreground" />
      {FILE_GROUP_TITLES[id]}
      <span className="font-normal text-subtle-foreground tabular-nums">{files.length}</span>
      <LineDelta {...countDelta(files)} />
    </span>
  );
}
