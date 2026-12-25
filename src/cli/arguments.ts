import { KEY_CODE_LIMIT, ROUTE_KINDS, ROUTE_LINE_LIMIT } from "../domain/route";
import { FLOW_LIMIT, NOTE_LIMIT, OVERVIEW_LIMIT, REASON_LIMIT, TITLE_LIMIT } from "../domain/texts";

export const PIECE_NOTATION =
  "src/a.ts:10-42,50 for new lines, src/a.ts:old:8-9 for removed ones, src/a.ts for the whole file. " +
  "New lines bring along the removed lines shown inside or next to them.";

export const titleArgument = {
  name: "title",
  description: `Title, up to ${TITLE_LIMIT} characters`,
  required: true,
} as const;
export const routeArgument = { name: "route", description: "Route id", required: true } as const;
export const stepArgument = { name: "step", description: "Step, for example create/2", required: true } as const;

export const guideOption = {
  guide: { type: "string", description: "Guide id; defaults to the latest guide of the current thread" },
} as const;
export const titleOption = { type: "string", description: `New title, up to ${TITLE_LIMIT} characters` } as const;
export const noteOption = {
  type: "string",
  description: `One line shown under the title, up to ${NOTE_LIMIT} characters; "" removes it`,
} as const;
export const reasonOption = {
  type: "string",
  description:
    `Which decision was made and why, in two to four short sentences up to ${REASON_LIMIT} characters; ` +
    "required to publish a main route",
} as const;
export const flowOption = {
  type: "string",
  description:
    `Mermaid flowchart shown on the card of the route, up to ${FLOW_LIMIT} characters, ` +
    'starts with "flowchart TD" or "flowchart LR"; "" removes it',
} as const;
export const fileArgument = {
  name: "file",
  description:
    "Changed file; with one range of lines, src/a.ts:10-14 or src/a.ts:old:8-9, " +
    `the card shows them as key code, up to ${KEY_CODE_LIMIT} lines per route`,
  required: true,
} as const;
export const overviewOption = {
  type: "string",
  description: `What the change does, Markdown up to ${OVERVIEW_LIMIT} characters; required to publish`,
} as const;
export const kindOption = {
  type: "enum",
  values: ROUTE_KINDS,
  description:
    `main: up to ${ROUTE_LINE_LIMIT} changed lines. ` +
    "mechanical: imports, renames, lock files and generated code; one per guide, always last, any length",
} as const;
