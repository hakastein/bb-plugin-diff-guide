import { useId, useLayoutEffect, useMemo, useRef, useState, type RefObject } from "react";
import { cn } from "@/lib/utils";
import type { DiagramState } from "../../domain/diagram";
import type { ReadMarks } from "../../domain/read-marks";
import type { RouteFile } from "../../domain/route-files";
import { ProgressBar } from "../components/progress";
import { layOutDiagram, type DiagramLayout } from "./diagram-layout";

interface DiagramItem {
  id: string;
  files: readonly RouteFile[];
}

interface DiagramProps {
  diagram: DiagramState;
  items: readonly DiagramItem[];
  read: ReadMarks;
  onOpen(id: string): void;
}

export function Diagram({ diagram, items, read, onOpen }: DiagramProps) {
  const box = useRef<HTMLDivElement>(null);
  const available = useWidth(box);
  const layout = useMemo(() => layOutDiagram(diagram, available), [diagram, available]);
  const { width, height } = layout;
  const scale = Math.min(1, available / Math.max(width, 1));
  const marginLeft = Math.max(0, (available - width) / 2);
  return (
    <div ref={box} style={{ height: height * scale }} className="overflow-hidden">
      <div className="relative origin-top-left" style={{ width, height, marginLeft, transform: `scale(${scale})` }}>
        <Edges layout={layout} />
        {layout.nodes.map(({ id, title, x, y }) => {
          const item = items.find((candidate) => candidate.id === id);
          return (
            <div key={id} title={title} className="absolute" style={{ ...layout.node, left: x, top: y }}>
              {item ? (
                <DiagramNode title={title} progress={read.count(item.files)} onOpen={() => onOpen(id)} />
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

interface DiagramNodeProps {
  title: string;
  progress: { read: number; total: number };
  onOpen(): void;
}

function DiagramNode({ title, progress, onOpen }: DiagramNodeProps) {
  return (
    <button onClick={onOpen} className={cn(NODE, "bg-accent font-medium text-foreground hover:bg-sidebar-accent")}>
      <NodeTitle>{title}</NodeTitle>
      <ProgressBar {...progress} className="absolute inset-x-0 bottom-0 h-0.5 rounded-none" />
    </button>
  );
}

function Edges({ layout: { width, height, edges, labelWidth } }: { layout: DiagramLayout }) {
  // Unique per diagram so a block diagram does not reference the hidden guide diagram's marker.
  const arrowId = useId();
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
            id={arrowId}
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
          <path key={`${from} ${to}`} opacity={0.6} markerEnd={`url(#${arrowId})`} d={path} />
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
