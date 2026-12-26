import { GuideError } from "./guide-error";
import { parseTitle } from "./texts";

/** A node named like a block or route opens it. */
export interface DiagramNode {
  id: string;
  title: string;
}

export interface DiagramEdge {
  from: string;
  to: string;
  title: string | null;
}

export interface DiagramState {
  nodes: DiagramNode[];
  edges: DiagramEdge[];
}

/** The picture in the overview: parts of the change and how they are connected. */
export class Diagram {
  constructor(private state: DiagramState) {}

  addNode(id: string, title: string): void {
    if (this.state.nodes.some((node) => node.id === id))
      throw new GuideError("already_exists", `node ${id} already exists`);
    this.state = { ...this.state, nodes: [...this.state.nodes, { id, title: parseTitle(title) }] };
  }

  renameNode(id: string, title: string): void {
    const node = this.node(id);
    const renamed = { id, title: parseTitle(title) };
    this.state = { ...this.state, nodes: this.state.nodes.map((other) => (other === node ? renamed : other)) };
  }

  /** Removes the node with its edges. */
  removeNode(id: string): void {
    const node = this.node(id);
    this.state = {
      nodes: this.state.nodes.filter((other) => other !== node),
      edges: this.state.edges.filter(({ from, to }) => from !== id && to !== id),
    };
  }

  connect(from: string, to: string, title?: string): void {
    this.node(from);
    this.node(to);
    if (this.findEdge(from, to)) throw new GuideError("already_exists", `edge ${from} ${to} already exists`);
    const edge = { from, to, title: title === undefined ? null : parseTitle(title) };
    this.state = { ...this.state, edges: [...this.state.edges, edge] };
  }

  disconnect(from: string, to: string): void {
    const edge = this.findEdge(from, to);
    if (edge === undefined) throw new GuideError("not_found", `there is no edge ${from} ${to}`);
    this.state = { ...this.state, edges: this.state.edges.filter((other) => other !== edge) };
  }

  toState(): DiagramState {
    return this.state;
  }

  private node(id: string): DiagramNode {
    const node = this.state.nodes.find((candidate) => candidate.id === id);
    if (node === undefined) throw new GuideError("not_found", `there is no node ${id}`);
    return node;
  }

  private findEdge(from: string, to: string): DiagramEdge | undefined {
    return this.state.edges.find((edge) => edge.from === from && edge.to === to);
  }
}
