import type { GuideEditor } from "../application/guide-editor";
import type { GuidePublisher } from "../application/guide-publisher";
import type { GuideReader } from "../application/guide-reader";
import type { GuideRepository, ReaderPanel } from "../application/ports";
import type { GuideSelector } from "./guide-selector";
import type { WorktreeLocator } from "./worktree-locator";

export interface CliDependencies {
  guides: GuideRepository;
  editor: GuideEditor;
  publisher: GuidePublisher;
  reader: GuideReader;
  panel: ReaderPanel;
  selector: GuideSelector;
  locator: WorktreeLocator;
}
