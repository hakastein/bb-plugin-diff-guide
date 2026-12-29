import { createContext, useContext } from "react";
import { hasChangedLines } from "../../domain/diff";
import type { PlannedFile } from "../state/reading-plan";
import type { FileSectionBounds } from "./file-window";

export class SectionRegistry {
  #sections = new Map<string, HTMLElement>();
  #bodies = new Map<string, HTMLElement>();

  registerSection(path: string, element: HTMLElement | null): void {
    if (element === null) this.#sections.delete(path);
    else this.#sections.set(path, element);
  }

  registerBody(path: string, element: HTMLElement | null): void {
    if (element === null) this.#bodies.delete(path);
    else this.#bodies.set(path, element);
  }

  getSection(path: string): HTMLElement | undefined {
    return this.#sections.get(path);
  }

  measureBodyHeight(path: string): number {
    return this.#bodies.get(path)?.getBoundingClientRect().height ?? 0;
  }

  measureBounds(
    scroller: HTMLElement,
    files: readonly PlannedFile[],
    isCollapsed: (path: string) => boolean,
  ): { all: FileSectionBounds[]; open: FileSectionBounds[] } {
    const scrollerTop = scroller.getBoundingClientRect().top;
    const all: FileSectionBounds[] = [];
    const open: FileSectionBounds[] = [];
    for (const { file } of files) {
      const element = this.#sections.get(file.path);
      if (element === undefined) continue;
      const rect = element.getBoundingClientRect();
      const bounds: FileSectionBounds = {
        path: file.path,
        top: rect.top - scrollerTop,
        bottom: rect.bottom - scrollerTop,
      };
      all.push(bounds);
      if (!isCollapsed(file.path) && hasChangedLines(file)) open.push(bounds);
    }
    return { all, open };
  }

  entries(): IterableIterator<[string, HTMLElement]> {
    return this.#sections.entries();
  }
}

export const SectionRegistryContext = createContext<SectionRegistry | null>(null);

export function useSectionRegistry(): SectionRegistry {
  const registry = useContext(SectionRegistryContext);
  if (registry === null) throw new Error("SectionRegistryContext is missing");
  return registry;
}
