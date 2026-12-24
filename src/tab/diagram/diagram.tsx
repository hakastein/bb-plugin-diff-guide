import { useLayoutEffect, useMemo, useRef, useState, type RefObject } from "react";
import { cn } from "@/lib/utils";
import { ProgressBar } from "../components/progress";
import { listStops, type ReadingRoute } from "../state/reading-plan";
import type { ReadingSession } from "../state/use-reading-session";
import { layOutDiagram, type DiagramLayout } from "./diagram-layout";

const ARROW_ID = "diff-guide-arrow";

interface DiagramProps {
  session: ReadingSession;
  onOpenRoute(route: ReadingRoute): void;
}

/** The guide's diagram; a node named like a route opens it and shows how much of it is read. */
export function Diagram({ session, onOpenRoute }: DiagramProps) {
  const { guide, routes } = session.plan;
  const box = useRef<HTMLDivElement>(null);
  const available = useWidth(box);
  const layout = useMemo(() => layOutDiagram(guide, available), [guide, available]);
  const { width, height } = layout;
  const scale = Math.min(1, available / Math.max(width, 1));
  const marginLeft = Math.max(0, (available - width) / 2);
  return (
    <div ref={box} style={{ height: height * scale }} className="overflow-hidden">
      <div className="relative origin-top-left" style={{ width, height, marginLeft, transform: `scale(${scale})` }}>
        <Edges layout={layout} />
        {layout.nodes.map(({ id, title, x, y }) => {
          const route = routes.find((candidate) => candidate.kind !== "unplaced" && candidate.id === id);
          return (
            <div key={id} title={title} className="absolute" style={{ ...layout.node, left: x, top: y }}>
              {route ? (
                <RouteNode
                  title={title}
                  progress={session.read.count(listStops(route))}
                  onOpen={() => onOpenRoute(route)}
                />
              ) : (
                <div className={cn(NODE, "border border-border text-foreground")}>
                  <NodeTitle>{title}</NodeTitle>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

const NODE =
  "relative flex size-full items-center overflow-hidden rounded-lg px-3 text-left text-[14px] leading-[18px]";

function NodeTitle({ children }: { children: string }) {
  return <span className="line-clamp-3 min-w-0 break-words">{children}</span>;
}

interface RouteNodeProps {
  title: string;
  progress: { read: number; total: number };
  onOpen(): void;
}

function RouteNode({ title, progress, onOpen }: RouteNodeProps) {
  return (
    <button onClick={onOpen} className={cn(NODE, "bg-accent font-medium text-foreground hover:bg-sidebar-accent")}>
      <NodeTitle>{title}</NodeTitle>
      <ProgressBar {...progress} className="absolute inset-x-0 bottom-0 h-0.5 rounded-none" />
    </button>
  );
}

function Edges({ layout: { width, height, edges, labelWidth } }: { layout: DiagramLayout }) {
  return (
    <>
      <svg
        aria-hidden
        width={width}
        height={height}
        className="absolute inset-0 text-subtle-foreground"
        fill="none"
        stroke="currentColor"
        strokeWidth={1.5}
      >
        <defs>
          <marker
            id={ARROW_ID}
            viewBox="0 0 10 10"
            refX="9"
            refY="5"
            markerWidth="9"
            markerHeight="9"
            markerUnits="userSpaceOnUse"
            orient="auto"
          >
            <path d="M2 1 L9 5 L2 9" strokeLinecap="round" strokeLinejoin="round" />
          </marker>
        </defs>
        {edges.map(({ from, to, path }) => (
          <path key={`${from} ${to}`} opacity={0.6} markerEnd={`url(#${ARROW_ID})`} d={path} />
        ))}
      </svg>
      {edges.map(({ from, to, title, label }) =>
        title === null ? null : (
          <span
            key={`${from} ${to}`}
            title={title}
            style={{ left: label.x, top: label.y, maxWidth: labelWidth }}
            className="absolute -translate-x-1/2 -translate-y-1/2 truncate bg-background px-1.5 text-[13px] leading-5 text-subtle-foreground"
          >
            {title}
          </span>
        ),
      )}
    </>
  );
}

function useWidth(box: RefObject<HTMLElement | null>): number {
  const [width, setWidth] = useState(0);
  useLayoutEffect(() => {
    const element = box.current;
    if (element === null) return;
    const measure = () => setWidth(element.clientWidth);
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    measure();
    return () => observer.disconnect();
  }, [box]);
  return width;
}
