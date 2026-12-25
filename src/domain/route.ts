import { GuideError } from "./guide-error";
import { insertBefore } from "./ordered-list";
import type { ChangedFile } from "./diff";
import { movePiece, type PlacedPiece } from "./piece";
import { parseFileNote, parseFlow, parseNote, parseReason, parseTitle } from "./texts";
import type { VersionEdits } from "./version-edits";

/** Changed lines a main route may hold; more than that is hard to review in one sitting. */
export const ROUTE_LINE_LIMIT = 400;

/** Lines of key code a route may show on its card. */
export const KEY_CODE_LIMIT = 12;

export const ROUTE_KINDS = ["main", "mechanical"] as const;
export type RouteKind = (typeof ROUTE_KINDS)[number];

export interface StepState {
  /** Stays the same when the step moves. */
  number: number;
  title: string;
  note: string | null;
  pieces: PlacedPiece[];
}

export interface FileNote {
  path: string;
  note: string;
  movedTo: string | null;
  keyCode: PlacedPiece | null;
}

export interface RouteState {
  id: string;
  title: string;
  reason: string | null;
  /** A flowchart in Mermaid. */
  flow: string | null;
  kind: RouteKind;
  files: FileNote[];
  steps: StepState[];
}

export interface StepDraft {
  title: string;
  note?: string | undefined;
  pieces: PlacedPiece[];
  /** Number of the step to put this one before. */
  before?: number | undefined;
}

export interface RouteTexts {
  title: string;
  reason?: string | undefined;
  flow?: string | undefined;
}

export class Route {
  constructor(private state: RouteState) {}

  static create(id: string, kind: RouteKind, { title, reason = "", flow = "" }: RouteTexts): Route {
    if (!/^[a-z0-9][a-z0-9-]*$/.test(id)) {
      throw new GuideError("invalid_id", `"${id}" is not lowercase letters, digits and dashes`);
    }
    return new Route({
      id,
      title: parseTitle(title),
      reason: parseReason(reason),
      flow: parseFlow(flow),
      kind,
      files: [],
      steps: [],
    });
  }

  get id(): string {
    return this.state.id;
  }

  get kind(): RouteKind {
    return this.state.kind;
  }

  get reason(): string | null {
    return this.state.reason;
  }

  get files(): readonly FileNote[] {
    return this.state.files;
  }

  get paths(): string[] {
    return [...new Set(this.steps.flatMap((step) => step.pieces.map((piece) => piece.file)))];
  }

  get steps(): readonly StepState[] {
    return this.state.steps;
  }

  update({
    title,
    reason,
    flow,
    kind,
  }: { [K in keyof RouteTexts]?: string | undefined } & { kind?: RouteKind | undefined }): void {
    this.state = {
      ...this.state,
      ...(title !== undefined && { title: parseTitle(title) }),
      ...(reason !== undefined && { reason: parseReason(reason) }),
      ...(flow !== undefined && { flow: parseFlow(flow) }),
      ...(kind !== undefined && { kind }),
    };
  }

  describeFile(piece: PlacedPiece, note: string, movedTo: string | null = null): void {
    const described = { path: piece.file, note: parseFileNote(note), movedTo, keyCode: piece.lines && piece };
    const others = this.files.filter(({ path }) => path !== piece.file);
    this.state = { ...this.state, files: [...others, described] };
  }

  removeFile(path: string): void {
    const files = this.files.filter((file) => file.path !== path);
    if (files.length === this.files.length)
      throw new GuideError("not_found", `route ${this.id} does not describe ${path}`);
    this.state = { ...this.state, files };
  }

  step(number: number): StepState {
    const step = this.steps.find((candidate) => candidate.number === number);
    if (step === undefined) throw new GuideError("not_found", `route ${this.id} has no step ${this.id}/${number}`);
    return step;
  }

  addStep({ title, note = "", pieces, before }: StepDraft): StepState {
    const number = Math.max(0, ...this.steps.map((step) => step.number)) + 1;
    const step = { number, title: parseTitle(title), note: parseNote(note), pieces };
    this.place(step, before);
    return step;
  }

  updateStep(number: number, { title, note, pieces, before }: Partial<StepDraft>): StepState {
    const current = this.step(number);
    const step = {
      number,
      title: title === undefined ? current.title : parseTitle(title),
      note: note === undefined ? current.note : parseNote(note),
      pieces: pieces ?? current.pieces,
    };
    const next = before === undefined ? undefined : this.step(before);
    this.state = { ...this.state, steps: this.steps.map((other) => (other === current ? step : other)) };
    if (next !== undefined && next !== current) this.place(step, next.number);
    return step;
  }

  removeStep(number: number): void {
    const step = this.step(number);
    this.state = { ...this.state, steps: this.steps.filter((other) => other !== step) };
  }

  /** Moves the code to the files as they are now; returns the numbers of the steps whose code was edited. */
  follow(files: ReadonlyMap<string, ChangedFile>, edits: VersionEdits): number[] {
    const moved = this.steps.map((step) => {
      const pieces = step.pieces.map((piece) => movePiece(piece, files.get(piece.file), edits));
      return {
        step: { ...step, pieces: pieces.flatMap(({ piece }) => piece ?? []) },
        isEdited: pieces.some(({ isEdited }) => isEdited),
      };
    });
    const described = this.files.map((file) => ({
      ...file,
      keyCode: file.keyCode && movePiece(file.keyCode, files.get(file.path), edits).piece,
    }));
    this.state = { ...this.state, files: described, steps: moved.map(({ step }) => step) };
    return moved.flatMap(({ step, isEdited }) => (isEdited ? [step.number] : []));
  }

  toState(): RouteState {
    return this.state;
  }

  private place(step: StepState, before: number | undefined): void {
    const next = before === undefined ? undefined : this.step(before);
    this.state = { ...this.state, steps: insertBefore(this.steps, step, next) };
  }
}
