import type { Guide } from "../domain/guide";
import { GuideError } from "../domain/guide-error";
import type { GuideRepository } from "./ports";

export function getGuide(guides: GuideRepository, id: string): Guide {
  const guide = guides.find(id);
  if (guide === null) throw new GuideError("not_found", `there is no guide ${id}`);
  return guide;
}
