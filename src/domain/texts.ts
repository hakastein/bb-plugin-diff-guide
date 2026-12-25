import { GuideError } from "./guide-error";

export const TITLE_LIMIT = 80;
export const NOTE_LIMIT = 160;
export const REASON_LIMIT = 500;
export const OVERVIEW_LIMIT = 1500;

export function parseTitle(text: string): string {
  return parseLine("title", text, TITLE_LIMIT) ?? reject("the title is empty");
}

export function parseNote(text: string): string | null {
  return parseLine("note", text, NOTE_LIMIT);
}

export function parseReason(text: string): string | null {
  return parseLine("reason", text, REASON_LIMIT);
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
