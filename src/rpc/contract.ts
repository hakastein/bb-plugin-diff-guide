import { defineRpcContract } from "@get-bb/plugin-sdk";
import { z } from "zod";
import type { OpenGuide } from "../application/guide-reader";
import type { FilePatch } from "../domain/diff";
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

/** What the tab asks of the server. */
export const tabContract = defineRpcContract({
  listGuides: { input: z.strictObject({ threadId: z.string() }), output: z.custom<GuideSummary[]>() },
  openGuide: { input: z.strictObject({ id: z.string() }), output: z.custom<OpenGuide>() },
  readPatch: {
    input: z.strictObject({ id: z.string(), path: z.string(), oldPath: z.string().nullable() }),
    output: z.custom<FilePatch>(),
  },
  markLines: {
    input: z.strictObject({ id: z.string(), marks: z.array(fileMarks), isRead: z.boolean() }),
    output: z.null(),
  },
});

/** The realtime channel that announces published guides. */
export const PUBLISHED_CHANNEL = "guides";
