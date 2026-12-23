import { graphlib, layout } from "@dagrejs/dagre";
import type { DiagramEdge, DiagramNode, DiagramState } from "../../domain/diagram";

interface Point {
  x: number;
  y: number;
}

interface Size {
  width: number;
  height: number;
}

export interface DiagramLayout extends Size {
  node: Size;
  /** Boxes by their top left corner. */
  nodes: (DiagramNode & Point)[];
  /** Curves with the middle of their labels. */
  edges: (DiagramEdge & { path: string; label: Point })[];
  labelWidth: number;
}

interface Style {
  node: Size;
  labelWidth: number;
  direction: "LR" | "TB";
  nodeGap: number;
  rankGap: number;
}

const WIDE_NODE = { width: 210, height: 60 };
const NARROW_NODE = { width: 138, height: 76 };

/** From the most readable to the narrowest. */
const STYLES: [Style, ...Style[]] = [
  { node: NARROW_NODE, labelWidth: 138, direction: "TB", nodeGap: 12, rankGap: 44 },
  { node: WIDE_NODE, labelWidth: 200, direction: "TB", nodeGap: 20, rankGap: 44 },
  { node: WIDE_NODE, labelWidth: 200, direction: "LR", nodeGap: 20, rankGap: 84 },
];

const CHARACTER_WIDTH = 7;
const LABEL_PADDING = 12;
const LABEL_HEIGHT = 20;

/** Lays the diagram out in the most readable style that fits the width; the narrowest one may still be wider. */
export function layOutDiagram(diagram: DiagramState, availableWidth: number): DiagramLayout {
  const [narrowest, ...wider] = STYLES;
  for (const style of wider.toReversed()) {
    const result = layOut(diagram, style);
    if (result.width <= availableWidth) return result;
  }
  return layOut(diagram, narrowest);
}

function layOut({ nodes, edges }: DiagramState, style: Style): DiagramLayout {
  const { node, labelWidth, direction: rankdir, nodeGap: nodesep, rankGap: ranksep } = style;
  const graph = new graphlib.Graph();
  graph.setGraph({ rankdir, nodesep, ranksep, marginx: 2, marginy: 2 });
  for (const { id } of nodes) graph.setNode(id, { ...node });
  for (const { from, to, title } of edges) graph.setEdge(from, to, measureLabel(title, labelWidth));
  layout(graph);

  const { width = 0, height = 0 } = graph.graph();
  return {
    width,
    height,
    node,
    labelWidth,
    nodes: nodes.map((each) => {
      const { x = 0, y = 0 } = graph.node(each.id);
      return { ...each, x: x - node.width / 2, y: y - node.height / 2 };
    }),
    edges: edges.map((each) => {
      const { points = [], x = 0, y = 0 } = graph.edge(each.from, each.to);
      return { ...each, path: drawCurve(points), label: { x, y } };
    }),
  };
}

function measureLabel(title: string | null, maxWidth: number) {
  if (title === null) return {};
  const width = Math.min(title.length * CHARACTER_WIDTH + LABEL_PADDING, maxWidth);
  return { width, height: LABEL_HEIGHT, labelpos: "c" };
}

/** An SVG path that bends at the points and ends at the last one. */
function drawCurve([start, ...rest]: readonly Point[]): string {
  if (start === undefined) return "";
  const segments = rest.map((point, index) => {
    const next = rest[index + 1];
    if (next === undefined) return `L${point.x} ${point.y}`;
    return `Q${point.x} ${point.y} ${(point.x + next.x) / 2} ${(point.y + next.y) / 2}`;
  });
  return [`M${start.x} ${start.y}`, ...segments].join(" ");
}
