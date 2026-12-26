export type GuideErrorCode =
  | "not_found"
  | "already_exists"
  | "invalid_text"
  | "invalid_id"
  | "invalid_piece"
  | "invalid_order"
  | "invalid_move"
  | "incomplete"
  | "code_unavailable"
  | "outdated";

/** A rule of the domain that the caller broke, in words they can act on. */
export class GuideError extends Error {
  constructor(
    readonly code: GuideErrorCode,
    message: string,
  ) {
    super(message);
  }
}
