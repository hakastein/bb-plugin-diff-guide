/** Keeps the reader's git settings out of a diff. */
export const PLAIN_DIFF = ["--no-color", "--no-ext-diff", "--no-textconv"];

/** The whole file, so that its lines can be counted. */
export const FULL_CONTEXT = "--unified=1000000000";
