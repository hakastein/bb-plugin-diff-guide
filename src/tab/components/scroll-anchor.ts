export interface ReadingSpot {
  row: number;
  /** The notes above the row, or the screen line of the row that has this character. */
  start: "notes" | number;
}

/** What a viewer tells the anchor about its rows, in px from its top. */
export interface ViewerRows {
  /** The first spot that begins from `y` down to `limit`; when none does, one of the entry that covers `y`. */
  spotAt(y: number, limit: number): { spot: ReadingSpot; top: number } | null;
  /** Null when the viewer does not have the row of `spot`. */
  topOf(spot: ReadingSpot): number | null;
}

/** What the reader sees first, `y` px below the scroller's top. */
type Place = { y: number } & ({ viewer: Element; spot: ReadingSpot } | { element: Element });

interface Walk {
  top: number;
  /** The bottom of the headers stuck over the top of the scroller. */
  edge: number;
  bottom: number;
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
    const y = this.#measure(place);
    if (y !== null) this.#move(y - place.y);
  };

  jump(viewer: HTMLElement, spot: ReadingSpot, y: number): void {
    this.#place = { viewer, spot, y };
    this.restore();
  }

  /** Keeps `spot` from now on if what is kept stands below it, so that new lines at `spot` do not go up off the screen. */
  holdAbove(viewer: HTMLElement, spot: ReadingSpot): void {
    if (this.#place === null) return;
    const y = this.#measure({ viewer, spot, y: 0 });
    const kept = this.#measure(this.#place);
    if (y !== null && (kept === null || kept > y)) this.#place = { viewer, spot, y };
  }

  // Recording only on scroll keeps the place while viewers lay their rows out one by one: with some of them laid out
  // anew and some not, what stands at the edge is not what the reader sees after all of them.
  readonly #record = (): void => {
    const { top, bottom, width } = this.scroller.getBoundingClientRect();
    if (width === 0) return;
    const walk: Walk = { top, edge: top, bottom, covering: null };
    this.#place = this.scroller.scrollTop > 0 ? (this.#findPlace(this.scroller, walk) ?? walk.covering) : null;
  };

  /**
   * Walks down the content of `parent` to the first spot or element that begins on the screen below the edge. What
   * stands across the edge can change its height under the headers and move everything after it, so it is only the
   * last resort. A sticky element over the edge is a stuck header, so the edge moves down to its bottom.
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
      if (box.top >= walk.bottom) return null;
      if (box.top >= walk.edge) return place;
      const found = this.#viewers.get(child)?.spotAt(walk.edge - box.top, walk.bottom - box.top);
      if (found) {
        const top = box.top + found.top;
        const spot = { viewer: child, spot: found.spot, y: top - walk.top };
        if (top >= walk.edge) return spot;
        walk.covering = spot;
        continue;
      }
      walk.covering = place;
      const inner = this.#findPlace(child, walk);
      if (inner !== null) return inner;
    }
    return null;
  }

  #measure(place: Place): number | null {
    const edge = this.scroller.getBoundingClientRect().top;
    if ("element" in place) return place.element.isConnected ? place.element.getBoundingClientRect().top - edge : null;
    const top = this.#viewers.get(place.viewer)?.topOf(place.spot);
    return top == null ? null : place.viewer.getBoundingClientRect().top + top - edge;
  }

  #move(distance: number): void {
    if (Math.abs(distance) < 0.5) return;
    this.scroller.scrollTop += distance;
    for (const listener of this.#listeners) listener();
  }
}
