export interface ReadingSpot {
  row: number;
  /** The notes above the row, or the screen line of the row that has this character. */
  start: "notes" | number;
}

/** What a viewer tells the anchor about its rows, in px from its top. */
export interface ViewerRows {
  /** The first row that begins at or below `y`, or the one that covers `y` when none begins below it. */
  rowAt(y: number): { row: number; top: number } | null;
  /** Where the entry that shows `row` begins; null when the viewer does not have it. */
  topOf(row: number): number | null;
}

/** What the reader sees first, `y` px below the scroller's top. */
type Place = { y: number } & ({ viewer: Element; row: number } | { element: Element });

interface Walk {
  top: number;
  /** The bottom of the headers stuck over the top of the scroller. */
  edge: number;
  covering: Place | null;
}

// Headers stick at measured, fractional heights, so a stuck one can stand a part of a pixel below the edge.
const STUCK_TOLERANCE = 1;

/**
 * The one owner of the scroll position of a page. When the reader scrolls, it records what they see first below the
 * headers stuck at the top. It puts that back after a viewer lays its rows out anew and after the content of the page
 * changes its size.
 */
export class ScrollAnchor {
  readonly #viewers = new Map<Element, ViewerRows>();
  readonly #listeners = new Set<() => void>();
  #place: Place | null = null;

  constructor(readonly scroller: HTMLElement) {}

  /** Starts to record on scroll and to restore when `content` changes its size; returns the stop. */
  observe(content: HTMLElement): () => void {
    const observer = new ResizeObserver(this.restore);
    observer.observe(content);
    this.scroller.addEventListener("scroll", this.#record, { passive: true });
    return () => {
      observer.disconnect();
      this.scroller.removeEventListener("scroll", this.#record);
    };
  }

  register(viewer: HTMLElement, rows: ViewerRows): () => void {
    this.#viewers.set(viewer, rows);
    return () => void this.#viewers.delete(viewer);
  }

  /** `listener` hears every move of the scroll position the anchor makes; returns the unsubscription. */
  subscribe(listener: () => void): () => void {
    this.#listeners.add(listener);
    return () => void this.#listeners.delete(listener);
  }

  readonly restore = (): void => {
    const place = this.#place;
    if (place === null || this.scroller.clientWidth === 0) return;
    const edge = this.scroller.getBoundingClientRect().top;
    if ("element" in place) {
      if (place.element.isConnected) this.#move(place.element.getBoundingClientRect().top - edge - place.y);
      return;
    }
    const top = this.#viewers.get(place.viewer)?.topOf(place.row);
    if (top != null) this.#move(place.viewer.getBoundingClientRect().top + top - edge - place.y);
  };

  /** Puts `row` of `viewer` `y` px below the scroller's top and keeps it there. */
  jump(viewer: HTMLElement, row: number, y: number): void {
    this.#place = { viewer, row, y };
    this.restore();
  }

  // Recording only on scroll keeps the place while viewers lay their rows out one by one: with some of them laid out
  // anew and some not, what stands at the edge is not what the reader sees after all of them.
  readonly #record = (): void => {
    const { top, width } = this.scroller.getBoundingClientRect();
    if (width === 0) return;
    const walk: Walk = { top, edge: top, covering: null };
    this.#place = this.scroller.scrollTop > 0 ? (this.#findPlace(this.scroller, walk) ?? walk.covering) : null;
  };

  /**
   * Walks down the content of `parent` to the first row or element that begins below the edge. What stands across the
   * edge can change its height under the headers and move everything after it, so it is only the last resort.
   * A sticky element over the edge is a stuck header, so the edge moves down to its bottom.
   */
  #findPlace(parent: Element, walk: Walk): Place | null {
    for (const child of parent.children) {
      const box = child.getBoundingClientRect();
      if (box.bottom <= walk.edge) continue;
      if (box.top <= walk.edge + STUCK_TOLERANCE && getComputedStyle(child).position === "sticky") {
        walk.edge = box.bottom;
        continue;
      }
      const place = { element: child, y: box.top - walk.top };
      if (box.top >= walk.edge) return place;
      const found = this.#viewers.get(child)?.rowAt(walk.edge - box.top);
      if (found) {
        const top = box.top + found.top;
        const row = { viewer: child, row: found.row, y: top - walk.top };
        if (top >= walk.edge) return row;
        walk.covering = row;
        continue;
      }
      walk.covering = place;
      const inner = this.#findPlace(child, walk);
      if (inner !== null) return inner;
    }
    return null;
  }

  #move(distance: number): void {
    if (Math.abs(distance) < 0.5) return;
    this.scroller.scrollTop += distance;
    for (const listener of this.#listeners) listener();
  }
}
