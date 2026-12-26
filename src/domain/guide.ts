import { Block, type BlockState } from "./block";
import { Diagram, type DiagramState } from "./diagram";
import type { ChangedFile, FileMove } from "./diff";
import { GuideError } from "./guide-error";
import { insertBefore } from "./ordered-list";
import type { PlacedPiece } from "./piece";
import { Route, type RouteState, type RouteTexts } from "./route";
import { parseOverview, parseTitle } from "./texts";
import type { VersionEdits } from "./version-edits";

/** A worktree on one of the machines. */
export interface WorktreeRef {
  hostId: string;
  worktree: string;
}

/** The diff a guide leads through: a worktree against its base. */
export interface DiffSource extends WorktreeRef {
  base: string;
  moves: FileMove[];
}

export interface GuideDetails extends DiffSource {
  id: string;
  threadId: string | null;
  title: string;
  overview: string | null;
  createdAt: string;
  updatedAt: string;
  publishedAt: string | null;
}

export interface GuideState extends GuideDetails, DiagramState {
  blocks: BlockState[];
  routes: RouteState[];
}

/** A step as commands name it. */
export interface StepRef {
  route: string;
  number: number;
}

export interface RouteDraft extends RouteTexts {
  id: string;
  block?: string | undefined;
  /** Id of the route to put this one before. */
  before?: string | undefined;
}

export interface BlockDraft {
  id: string;
  title: string;
  summary?: string | undefined;
  before?: string | undefined;
}

/** An overview and routes that lead a reader through a diff. */
export class Guide {
  readonly diagram: Diagram;
  private details: GuideDetails;
  private blockList: Block[];
  private routeList: Route[];

  constructor({ blocks, routes, nodes, edges, ...details }: GuideState) {
    this.details = details;
    this.blockList = blocks.map((block) => new Block(block));
    this.routeList = routes.map((route) => new Route(route));
    this.diagram = new Diagram({ nodes, edges });
  }

  static create(
    draft: Omit<DiffSource, "moves"> & {
      id: string;
      threadId: string | null;
      title: string;
      overview?: string | undefined;
    },
    now: Date,
  ): Guide {
    const createdAt = now.toISOString();
    return new Guide({
      ...draft,
      title: parseTitle(draft.title),
      overview: parseOverview(draft.overview ?? ""),
      createdAt,
      updatedAt: createdAt,
      publishedAt: null,
      moves: [],
      blocks: [],
      routes: [],
      nodes: [],
      edges: [],
    });
  }

  get id(): string {
    return this.details.id;
  }

  get source(): DiffSource {
    const { hostId, worktree, base, moves } = this.details;
    return { hostId, worktree, base, moves };
  }

  get title(): string {
    return this.details.title;
  }

  get publishedAt(): string | null {
    return this.details.publishedAt;
  }

  get overview(): string | null {
    return this.details.overview;
  }

  get blocks(): readonly Block[] {
    return this.blockList;
  }

  get routes(): readonly Route[] {
    return this.routeList;
  }

  /** Code of all steps. */
  get pieces(): PlacedPiece[] {
    return this.routeList.flatMap((route) => route.steps.flatMap((step) => step.pieces));
  }

  /** All code whose lines have to follow the edits of the files. */
  get placements(): PlacedPiece[] {
    return [...this.pieces, ...this.routeList.flatMap((route) => route.files.flatMap(({ keyCode }) => keyCode ?? []))];
  }

  update(changes: { title?: string | undefined; overview?: string | undefined; base?: string | undefined }): void {
    const { title, overview, base } = changes;
    this.details = {
      ...this.details,
      ...(title !== undefined && { title: parseTitle(title) }),
      ...(overview !== undefined && { overview: parseOverview(overview) }),
      ...(base !== undefined && { base }),
    };
  }

  addMove(move: FileMove): void {
    const { moves } = this.details;
    if (moves.some(({ from, to }) => from === move.from || to === move.to))
      throw new GuideError("already_exists", `${move.from} or ${move.to} is already moved`);
    this.details = { ...this.details, moves: [...moves, move] };
  }

  removeMove(from: string): void {
    const moves = this.details.moves.filter((move) => move.from !== from);
    if (moves.length === this.details.moves.length) throw new GuideError("not_found", `${from} is not moved`);
    this.details = { ...this.details, moves };
  }

  block(id: string): Block {
    const block = this.blockList.find((candidate) => candidate.id === id);
    if (block === undefined) throw new GuideError("not_found", `guide ${this.id} has no block ${id}`);
    return block;
  }

  route(id: string): Route {
    const route = this.routeList.find((candidate) => candidate.id === id);
    if (route === undefined) throw new GuideError("not_found", `guide ${this.id} has no route ${id}`);
    return route;
  }

  addRoute({ id, block, before, ...texts }: RouteDraft): void {
    if (this.routeList.some((route) => route.id === id))
      throw new GuideError("already_exists", `route ${id} already exists`);
    const targetBlock = block === undefined ? null : this.block(block).id;
    const next = this.resolveRouteBefore(before, targetBlock);
    const route = Route.create(id, texts, targetBlock);
    this.routeList = insertBefore(this.routeList, route, next);
  }

  updateRoute(id: string, { block, before, ...changes }: Partial<Omit<RouteDraft, "id">>): void {
    const route = this.route(id);
    const targetBlock = block === undefined ? route.block : this.block(block).id;
    const next = before === undefined ? undefined : this.resolveRouteBefore(before, targetBlock);
    route.update(changes);
    route.setBlock(targetBlock);
    if (before !== undefined) {
      this.routeList = insertBefore(this.routeList, route, next);
    }
  }

  removeRoute(id: string): void {
    const route = this.route(id);
    this.routeList = this.routeList.filter((other) => other !== route);
  }

  addBlock({ id, before, ...texts }: BlockDraft): void {
    if (this.blockList.some((block) => block.id === id))
      throw new GuideError("already_exists", `block ${id} already exists`);
    const next = before === undefined ? undefined : this.block(before);
    const block = Block.create(id, texts);
    this.blockList = insertBefore(this.blockList, block, next);
  }

  updateBlock(id: string, { before, ...changes }: Partial<Omit<BlockDraft, "id">>): void {
    const block = this.block(id);
    const next = before === undefined ? undefined : this.block(before);
    block.update(changes);
    if (before !== undefined) {
      this.blockList = insertBefore(this.blockList, block, next);
    }
  }

  /** Deletes a block with its diagram; its routes stay in the guide. */
  removeBlock(id: string): void {
    const block = this.block(id);
    this.blockList = this.blockList.filter((other) => other !== block);
    for (const route of this.routeList) {
      if (route.block === id) route.setBlock(null);
    }
  }

  /** The diagram of a block, or of the whole guide without one. */
  diagramOf(block?: string): Diagram {
    return block === undefined ? this.diagram : this.block(block).diagram;
  }

  /** Moves the steps to the files as they are now; returns those whose code was edited. */
  follow(files: readonly ChangedFile[], edits: VersionEdits): StepRef[] {
    const byPath = new Map(files.map((file) => [file.path, file]));
    return this.routeList.flatMap((route) =>
      route.follow(byPath, edits).map((number) => ({ route: route.id, number })),
    );
  }

  touch(now: Date): void {
    this.details = { ...this.details, updatedAt: now.toISOString() };
  }

  publish(now: Date): void {
    this.details = { ...this.details, publishedAt: now.toISOString() };
  }

  toState(): GuideState {
    const blocks = this.blockList.map((block) => block.toState());
    const routes = this.routeList.map((route) => route.toState());
    return { ...this.details, blocks, routes, ...this.diagram.toState() };
  }

  private resolveRouteBefore(before: string | undefined, block: string | null): Route | undefined {
    if (before === undefined) return undefined;
    const next = this.route(before);
    if (next.block !== block) {
      throw new GuideError("invalid_order", `route ${before} is in another block`);
    }
    return next;
  }
}
