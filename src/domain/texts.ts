import { GuideError } from "./guide-error";

export const TITLE_LIMIT = 80;
export const NOTE_LIMIT = 200;
export const REASON_LIMIT = 400;
export const SUMMARY_LIMIT = 400;
export const OVERVIEW_LIMIT = 1500;
export const FLOW_LIMIT = 800;

export function parseId(id: string): string {
  if (!/^[a-z0-9][a-z0-9-]*$/.test(id)) {
    throw new GuideError("invalid_id", `"${id}" is not lowercase letters, digits and dashes`);
  }
  return id;
}

export function parseTitle(text: string): string {
  return parseLine("title", text, TITLE_LIMIT) ?? reject("the title is empty");
}

export function parseNote(text: string): string | null {
  return parseLine("note", text, NOTE_LIMIT);
}

export function parseReason(text: string): string | null {
  return parseLine("reason", text, REASON_LIMIT);
}

export function parseSummary(text: string): string | null {
  return parseLine("summary", text, SUMMARY_LIMIT);
}

export function parseFileNote(text: string): string {
  return parseLine("file note", text, NOTE_LIMIT) ?? reject("the file note is empty");
}

export function parseFlow(text: string): string | null {
  const flow = parseText("flow", text, FLOW_LIMIT);
  if (flow !== null && !/^flowchart (TB|TD|LR)\s/.test(flow))
    reject('the flow must start with "flowchart TD" or "flowchart LR"');
  if (flow?.includes("```")) reject("the flow is Mermaid without a code fence");
  return flow;
}

export function parseOverview(text: string): string | null {
  return parseText("overview", text, OVERVIEW_LIMIT);
}

function parseLine(name: string, text: string, limit: number): string | null {
  if (/[\r\n]/.test(text)) reject(`the ${name} must be a single line`);
  return parseText(name, text, limit);
}

function parseText(name: string, text: string, limit: number): string | null {
  const trimmed = text.trim();
  if (trimmed.length > limit) reject(`the ${name} is ${trimmed.length} characters long, the limit is ${limit}`);
  return trimmed || null;
}

function reject(message: string): never {
  throw new GuideError("invalid_text", message);
}
