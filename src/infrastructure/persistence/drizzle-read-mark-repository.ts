import type { ReadMarkRepository } from "../../application/ports";
import type { ReadMark, ReadMarkKey } from "../../domain/read-marks";
import type { Database } from "./database";

export class DrizzleReadMarkRepository implements ReadMarkRepository {
  constructor(private readonly db: Database) {}

  list(guideId: string): ReadMark[] {
    return [];
  }

  save(guideId: string, marks: readonly ReadMark[]): void {}

  delete(guideId: string, keys: readonly ReadMarkKey[]): void {}
}
