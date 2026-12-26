import { Diagram, type DiagramState } from "./diagram";
import { parseId, parseSummary, parseTitle } from "./texts";

export interface BlockState extends DiagramState {
  id: string;
  title: string;
  summary: string | null;
}

export interface BlockTexts {
  title: string;
  summary?: string | undefined;
}

export class Block {
  readonly diagram: Diagram;
  private state: Omit<BlockState, keyof DiagramState>;

  constructor({ nodes, edges, ...state }: BlockState) {
    this.state = state;
    this.diagram = new Diagram({ nodes, edges });
  }

  static create(id: string, { title, summary = "" }: BlockTexts): Block {
    return new Block({
      id: parseId(id),
      title: parseTitle(title),
      summary: parseSummary(summary),
      nodes: [],
      edges: [],
    });
  }

  get id(): string {
    return this.state.id;
  }

  get title(): string {
    return this.state.title;
  }

  get summary(): string | null {
    return this.state.summary;
  }

  update({ title, summary }: Partial<BlockTexts>): void {
    this.state = {
      ...this.state,
      ...(title !== undefined && { title: parseTitle(title) }),
      ...(summary !== undefined && { summary: parseSummary(summary) }),
    };
  }

  toState(): BlockState {
    return { ...this.state, ...this.diagram.toState() };
  }
}
