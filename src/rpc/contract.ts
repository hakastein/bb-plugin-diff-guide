import { defineRpcContract } from "@get-bb/plugin-sdk";
import { z } from "zod";
import type { GuideVersion, OpenGuide, SeenFile } from "../application/guide-reader";
import type { ChangedLine } from "../domain/piece";
import type { FileMarks } from "../domain/read-lines";

export interface GuideSummary {
  id: string;
  title: string;
  isFinished: boolean;
}

const changedLine = z.templateLiteral([z.enum(["+", "-"]), z.int().positive()]) satisfies z.ZodType<ChangedLine>;

const fileMarks = z.strictObject({
  file: z.string(),
  version: z.string(),
  lines: z.array(changedLine),
}) satisfies z.ZodType<FileMarks>;

const seenFile = z.strictObject({
  route: z.string(),
  file: z.string(),
  version: z.string(),
  lines: z.array(changedLine),
}) satisfies z.ZodType<SeenFile>;

/** What the tab asks of the server. A `conflict` means that the code of a guide cannot be read, or that marks are outdated. */
export const tabContract = defineRpcContract({
  listGuides: { input: z.strictObject({ threadId: z.string() }), output: z.custom<GuideSummary[]>() },
  readTitle: { input: z.strictObject({ id: z.string() }), output: z.string() },
  openGuide: { input: z.strictObject({ id: z.string() }), output: z.custom<OpenGuide>() },
  readVersion: { input: z.strictObject({ id: z.string() }), output: z.custom<GuideVersion>() },
  readPatch: {
    input: z.strictObject({ id: z.string(), version: z.string() }),
    output: z.string(),
  },
  setRead: {
    input: z.strictObject({ id: z.string(), items: z.array(seenFile), isRead: z.boolean() }),
    output: z.null(),
  },
  markLines: {
    input: z.strictObject({ id: z.string(), marks: z.array(fileMarks) }),
    output: z.null(),
  },
});

/** The realtime channel that announces published guides. */
export const PUBLISHED_CHANNEL = "guides";
