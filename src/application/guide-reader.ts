import type { ChangedFile, FilePatch } from "../domain/diff";
import type { GuideDetails, GuideState } from "../domain/guide";
import { selectCurrentMarks, type FileMarks } from "../domain/read-lines";
import { getGuide } from "./get-guide";
import type { GuideDiffs } from "./guide-diffs";
import type { FilePatchReader, FileRef, GuideRepository, ReadMarkRepository } from "./ports";

/** A guide next to the diff as it is now. */
export interface OpenGuide {
  guide: GuideState;
  files: ChangedFile[];
  read: FileMarks[];
}

export class GuideReader {
  constructor(
    private readonly guides: GuideRepository,
    private readonly diffs: GuideDiffs,
    private readonly patches: FilePatchReader,
    private readonly marks: ReadMarkRepository,
  ) {}

  list(threadId: string): GuideDetails[] {
    return this.guides.listPublished(threadId);
  }

  async open(id: string): Promise<OpenGuide> {
    const { files } = await this.diffs.refresh(getGuide(this.guides, id));
    const guide = getGuide(this.guides, id);
    return { guide: guide.toState(), files, read: selectCurrentMarks(this.marks.list(guide.source), files) };
  }

  readPatch(id: string, file: FileRef): Promise<FilePatch> {
    return this.patches.readPatch(getGuide(this.guides, id).source, file);
  }

  mark(id: string, marks: readonly FileMarks[], isRead: boolean): void {
    const { source } = getGuide(this.guides, id);
    if (isRead) this.marks.add(source, marks);
    else this.marks.remove(source, marks);
  }
}
