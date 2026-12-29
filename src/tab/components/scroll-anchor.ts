interface Place {
  element: Element;
  root: Element | null;
  names: readonly string[];
  /** Px from the scroller's top. */
  y: number;
  /** The share of the element under the headers, and their bottom in px from the scroller's top. */
  covered: { share: number; edge: number } | null;
}

interface Walk {
  /** The bottom of the headers stuck over the top of the scroller. */
  edge: number;
  bottom: number;
  covering: Element | null;
}

// Headers stick at measured, fractional heights, so a stuck one can stand a part of a pixel below the edge.
const STUCK_TOLERANCE = 1;

export class ScrollAnchor {
  #place: Place | null = null;
  #height = 0;
  #pinned = false;
  #scrollTop = 0;

  constructor(readonly scroller: HTMLElement) {}

  get isPinned(): boolean {
    return this.#pinned;
  }

  observe(content: HTMLElement): () => void {
    const observer = new ResizeObserver(this.#restore);
    observer.observe(content);
    // We watch the scroller too, because its resize can change `scrollHeight` alone, and `#record` would stay silent.
    observer.observe(this.scroller);
    this.scroller.addEventListener("scroll", this.#record, { passive: true });
    return () => {
      observer.disconnect();
      this.scroller.removeEventListener("scroll", this.#record);
    };
  }

  jump(root: Element, name: string, y: number): void {
    const element = findNamed(root, [name]);
    if (element === null) return;
    this.#place = { ...this.#toPlace(element), y };
    this.#pinned = false;
    this.#restore();
  }

  scrollTo(element: Element, y = 0): void {
    this.#place = { ...this.#toPlace(element), y };
    this.#pinned = true;
    this.#restore();
  }

  holdAbove(element: Element): void {
    const kept = this.#place && findElement(this.#place);
    if (kept && kept.getBoundingClientRect().top > element.getBoundingClientRect().top) {
      this.#place = this.#toPlace(element);
      this.#pinned = false;
    }
  }

  readonly #restore = (): void => {
    this.#height = this.scroller.scrollHeight;
    const element = this.#place && findElement(this.#place);
    if (this.#place === null || element === null || this.scroller.clientWidth === 0) return;
    const { top, height } = element.getBoundingClientRect();
    const { y, covered } = this.#place;
    const lineHeight = parseFloat(getComputedStyle(element).lineHeight);
    const wanted = covered ? covered.edge - Math.min(covered.share * height, height - lineHeight) : y;
    const distance = top - this.scroller.getBoundingClientRect().top - wanted;
    if (Math.abs(distance) >= 0.5) this.scroller.scrollTop += distance;
    this.#scrollTop = this.scroller.scrollTop;
  };

  readonly #record = (): void => {
    // The browser may scroll a page that got shorter before the place is put back in it.
    if (this.scroller.scrollHeight !== this.#height) return;
    if (this.#pinned) {
      // Ignore the scroll event from our own jump or `#restore` so a pinned target stays put while diffs load above.
      if (Math.abs(this.scroller.scrollTop - this.#scrollTop) < 1) return;
      this.#pinned = false;
    }
    const { top, bottom } = this.scroller.getBoundingClientRect();
    const walk: Walk = { edge: top, bottom, covering: null };
    const element = this.scroller.scrollTop > 0 ? (findFirst(this.scroller, walk) ?? walk.covering) : null;
    if (element === null) {
      this.#place = null;
      return;
    }
    const box = element.getBoundingClientRect();
    const hidden = walk.edge - box.top;
    this.#place = {
      ...this.#toPlace(element),
      covered: hidden > 0 ? { share: hidden / box.height, edge: walk.edge - top } : null,
    };
  };

  #toPlace(element: Element): Place {
    return {
      element,
      root: element.closest("[data-places]"),
      names: [element, element.nextElementSibling].flatMap(
        (named) => named?.getAttribute("data-place")?.split(" ") ?? [],
      ),
      y: element.getBoundingClientRect().top - this.scroller.getBoundingClientRect().top,
      covered: null,
    };
  }
}

/**
 * Walks down the content of `parent` to the first element that begins on the screen below the edge. What stands across
 * the edge can change its height under the headers and move everything after it, so it is only the last resort.
 * A sticky element over the edge is a stuck header, so the edge moves down to its bottom.
 * Inside `data-places` an element without a `data-place` is never returned and never becomes `walk.covering`, because
 * it cannot be found again when it is drawn anew. We only search its children.
 */
function findFirst(parent: Element, walk: Walk): Element | null {
  const isInPlaces = parent.closest("[data-places]") !== null;
  for (const child of parent.children) {
    const box = child.getBoundingClientRect();
    if (box.bottom <= walk.edge) continue;
    if (box.top <= walk.edge + STUCK_TOLERANCE && getComputedStyle(child).position === "sticky") {
      walk.edge = box.bottom;
      continue;
    }
    if (box.top >= walk.bottom) return null;
    const isNamed = child.hasAttribute("data-place");
    if (isNamed || !isInPlaces) {
      if (box.top >= walk.edge) return child;
      walk.covering = child;
    }
    const inner = isNamed ? null : findFirst(child, walk);
    if (inner !== null) return inner;
  }
  return null;
}

function findElement({ element, root, names }: Place): Element | null {
  if (element.isConnected) return element;
  return root?.isConnected ? findNamed(root, names) : null;
}

function findNamed(root: Element, names: readonly string[]): Element | null {
  for (const name of names) {
    const found = root.querySelector(`[data-place~="${name}"]`);
    if (found) return found;
  }
  return null;
}
