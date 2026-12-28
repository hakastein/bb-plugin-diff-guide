/**
 * Paints `--tint` over the page background. Themes may define their colors as translucent, so an element that covers
 * a card of the same tint needs a background of its own to come out in the same color.
 */
export const TINTED = "[background:linear-gradient(var(--tint)_0_0),var(--background)]";
