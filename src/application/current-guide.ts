import type { WorktreeDiff } from "../domain/diff";
import type { Guide, StepRef } from "../domain/guide";
import { followMarks, type ReadMark } from "../domain/read-marks";
import { listRouteFiles, type RouteFile } from "../domain/route-files";
import type { CodeReader } from "./code-reader";
import { getGuide } from "./get-guide";
import type { GuideRepository, ReadMarkRepository } from "./ports";

export interface CurrentGuide {
  guide: Guide;
  diff: WorktreeDiff;
  edited: StepRef[];
  files: RouteFile[];
  savedMarks: ReadMark[];
  marks: ReadMark[];
}

/** Loads a guide with its marks moved to the code as it is now. */
export async function readCurrentGuide(
  guides: GuideRepository,
  code: CodeReader,
  marksRepo: ReadMarkRepository,
  id: string,
  signal?: AbortSignal,
): Promise<CurrentGuide> {
  const initial = getGuide(guides, id);
  const initialMarks = marksRepo.list(id);
  const { diff, edits } = await code.read(initial.source, [...initial.placements, ...initialMarks], signal);
  const guide = getGuide(guides, id);
  const savedMarks = marksRepo.list(id);
  const edited = guide.follow(diff.files, edits);
  const files = listRouteFiles(guide, diff.files);
  const marks = followMarks(savedMarks, files, edits);
  return { guide, diff, edited, files, savedMarks, marks };
}
