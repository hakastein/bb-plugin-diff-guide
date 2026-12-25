import { GuideError } from "./guide-error";
import { insertBefore } from "./ordered-list";
import type { ChangedFile } from "./diff";
import { movePiece, type PlacedPiece } from "./piece";
import { parseNote, parseReason, parseTitle } from "./texts";
import type { VersionEdits } from "./version-edits";

/** Changed lines a main route may hold; more than that is hard to review in one sitting. */
export const ROUTE_LINE_LIMIT = 400;

export const ROUTE_KINDS = ["main", "mechanical"] as const;
export type RouteKind = (typeof ROUTE_KINDS)[number];

export interface StepState {
  /** Stays the same when the step moves. */
  number: number;
  title: string;
  note: string | null;
  pieces: PlacedPiece[];
}

export interface RouteState {
  id: string;
  title: string;
  reason: string | null;
  kind: RouteKind;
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
}

export class Route {
  constructor(private state: RouteState) {}

  static create(id: string, kind: RouteKind, { title, reason = "" }: RouteTexts): Route {
    if (!/^[a-z0-9][a-z0-9-]*$/.test(id)) {
      throw new GuideError("invalid_id", `"${id}" is not lowercase letters, digits and dashes`);
    }
    return new Route({ id, title: parseTitle(title), reason: parseReason(reason), kind, steps: [] });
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

  get steps(): readonly StepState[] {
    return this.state.steps;
  }

  update({
    title,
    reason,
    kind,
  }: { [K in keyof RouteTexts]?: string | undefined } & { kind?: RouteKind | undefined }): void {
    this.state = {
      ...this.state,
      ...(title !== undefined && { title: parseTitle(title) }),
      ...(reason !== undefined && { reason: parseReason(reason) }),
      ...(kind !== undefined && { kind }),
    };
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

  /** Moves the steps to the files as they are now; returns the numbers of those whose code was edited. */
  follow(files: ReadonlyMap<string, ChangedFile>, edits: VersionEdits): number[] {
    const moved = this.steps.map((step) => {
      const pieces = step.pieces.map((piece) => movePiece(piece, files.get(piece.file), edits));
      return {
        step: { ...step, pieces: pieces.flatMap(({ piece }) => piece ?? []) },
        isEdited: pieces.some(({ isEdited }) => isEdited),
      };
    });
    this.state = { ...this.state, steps: moved.map(({ step }) => step) };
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
