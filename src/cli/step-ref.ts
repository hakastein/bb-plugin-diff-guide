import type { StepRef } from "../application/guide-editor";
import { GuideError } from "../domain/guide-error";

/** Reads `create/2`. */
export function parseStepRef(text: string): StepRef {
  const [, route, number] = /^([^/]+)\/(\d+)$/.exec(text) ?? [];
  if (route === undefined)
    throw new GuideError("invalid_id", `"${text}" is not a step; write it as route/number, for example create/2`);
  return { route, number: Number(number) };
}

/** Reads the step to put another one before; both belong to the same route. */
export function parseNeighbour(text: string | undefined, routeId: string): number | undefined {
  if (text === undefined) return undefined;
  const { route, number } = parseStepRef(text);
  if (route !== routeId) throw new GuideError("invalid_order", `step ${text} is not in route ${routeId}`);
  return number;
}

export function formatStepRef({ route, number }: StepRef): string {
  return `${route}/${number}`;
}
