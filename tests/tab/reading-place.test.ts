import { expect, it } from "vitest";
import {
  advancePendingAnchor,
  computeScrollDelta,
  DRIFT_TOLERANCE,
  hasWidthChanged,
  MAX_JUMPS,
  QUIET_FRAMES,
  reconcileReadingPlace,
  recordReadingPlace,
  SCROLL_EPSILON,
  type LayoutSnapshot,
  type PendingAnchor,
  type ReadingPlaceCommit,
  type ReadingPlaceState,
  type RowAnchor,
} from "../../src/tab/diff-viewer/reading-place";

const snapshot: LayoutSnapshot = { layout: "split", isWrapped: false, width: 800 };
const commit = (change: Partial<ReadingPlaceCommit> = {}): ReadingPlaceCommit => ({
  ...snapshot,
  anchor: null,
  ...change,
});
const fresh: ReadingPlaceState = { pending: null, reading: null, committed: null, anchor: null };
const reading: RowAnchor = { row: 50, offset: 12 };
const idle: ReadingPlaceState = { pending: null, reading, committed: snapshot, anchor: null };
const settling: ReadingPlaceState = { ...idle, pending: { row: 10, offset: 20, jumps: 7, quiet: 2 } };

it("treats only a change between two measured widths as a resize", () => {
  const cases: [LayoutSnapshot | null, number][] = [
    [null, 800],
    [{ ...snapshot, width: 0 }, 800],
    [snapshot, 0],
    [snapshot, 800],
    [snapshot, 600],
  ];

  expect(cases.map(([committed, width]) => hasWidthChanged(committed, width))).toEqual([
    false,
    false,
    false,
    false,
    true,
  ]);
});

it("jumps to the anchor the diff appears with", () => {
  const anchor = { row: 120, offset: 300 };

  expect(reconcileReadingPlace(fresh, commit({ anchor }))).toMatchObject({
    pending: { row: 120, offset: 300, jumps: 0, quiet: 0 },
    committed: snapshot,
    anchor,
  });
});

it("stays where the diff appears without an anchor", () => {
  expect(reconcileReadingPlace(fresh, commit())).toMatchObject({ pending: null, committed: snapshot, anchor: null });
});

it("does not jump again to an anchor it has already reached", () => {
  const anchor = { row: 120, offset: 300 };
  const reached = { ...reconcileReadingPlace(fresh, commit({ anchor })), pending: null };

  expect(reconcileReadingPlace(reached, commit({ anchor }))).toMatchObject({
    pending: null,
    committed: snapshot,
    anchor,
  });
});

it("drops an unfinished jump for a new anchor", () => {
  const anchor = { row: 400, offset: 80 };

  expect(reconcileReadingPlace(settling, commit({ anchor }))).toMatchObject({
    pending: { row: 400, offset: 80, jumps: 0, quiet: 0 },
    anchor,
  });
});

it("returns to the reading row after a change of columns, wrapping or width", () => {
  const changes = [commit({ layout: "unified" }), commit({ isWrapped: true }), commit({ width: 600 }), commit()];
  const back = { row: 50, offset: 12, jumps: 0, quiet: 0 };

  expect(changes.map((change) => reconcileReadingPlace(idle, change).pending)).toEqual([back, back, back, null]);
});

it("returns once per change", () => {
  const changed = reconcileReadingPlace(idle, commit({ layout: "unified" }));

  expect(reconcileReadingPlace({ ...changed, pending: null }, commit({ layout: "unified" }))).toMatchObject({
    pending: null,
    committed: { layout: "unified", isWrapped: false, width: 800 },
  });
});

it("keeps the first row through a drag of the panel width", () => {
  const steps = [commit({ width: 780 }), commit({ layout: "unified", width: 740 })];

  expect(steps.map((step) => reconcileReadingPlace(settling, step).pending)).toEqual([
    { row: 10, offset: 20, jumps: 0, quiet: 0 },
    { row: 10, offset: 20, jumps: 0, quiet: 0 },
  ]);
});

it("returns to the reading row after hiding only when the width has changed", () => {
  const hidden = reconcileReadingPlace(idle, commit({ width: 0 }));

  expect([
    hidden.pending,
    reconcileReadingPlace(hidden, commit()).pending,
    reconcileReadingPlace(hidden, commit({ width: 600 })).pending,
  ]).toEqual([null, null, { row: 50, offset: 12, jumps: 0, quiet: 0 }]);
});

it("reads the reading row only while idle at the committed width", () => {
  const row = { row: 70, offset: 4 };
  const cases: [ReadingPlaceState, number, RowAnchor | null][] = [
    [idle, 800, row],
    [idle, 800, null],
    [settling, 800, row],
    [{ ...idle, committed: null }, 800, row],
    [idle, 0, row],
    [idle, 600, row],
  ];
  const reads: number[] = [];

  const results = cases.map(([state, width, found]) => {
    let count = 0;
    const next = recordReadingPlace(state, width, () => {
      count += 1;
      return found;
    });
    reads.push(count);
    return next.reading;
  });

  expect(results).toEqual([row, null, reading, reading, reading, reading]);
  expect(reads).toEqual([1, 1, 0, 0, 0, 0]);
});

it("scrolls by the drift of the row until it is in place, lost or out of jumps", () => {
  const after = (jumps: number): PendingAnchor => ({ row: 10, offset: 20, jumps, quiet: 0 });
  const cases: [PendingAnchor, number | null][] = [
    [after(0), 30],
    [after(0), -DRIFT_TOLERANCE],
    [after(MAX_JUMPS - 1), 30],
    [after(0), DRIFT_TOLERANCE / 2],
    [after(0), -DRIFT_TOLERANCE / 2],
    [after(0), null],
    [after(MAX_JUMPS), 30],
  ];

  expect(cases.map(([pending, drift]) => computeScrollDelta(pending, drift))).toEqual([
    30,
    -DRIFT_TOLERANCE,
    30,
    0,
    0,
    null,
    null,
  ]);
});

it("counts the jumps and the frames in a row without a move", () => {
  const pending = { row: 10, offset: 20, jumps: 2, quiet: 1 };
  const moved = { row: 10, offset: 20, jumps: 3, quiet: 0 };
  const still = { row: 10, offset: 20, jumps: 3, quiet: 2 };

  expect(
    [12, -12, SCROLL_EPSILON, 0, SCROLL_EPSILON / 2].map((distance) => advancePendingAnchor(pending, distance)),
  ).toEqual([moved, moved, moved, still, still]);
  expect(pending).toEqual({ row: 10, offset: 20, jumps: 2, quiet: 1 });
});

it("ends the jump once the row stays put long enough or the jumps run out", () => {
  const anchor = { row: 10, offset: 20 };

  expect([
    advancePendingAnchor({ ...anchor, jumps: 0, quiet: QUIET_FRAMES - 1 }, 0),
    advancePendingAnchor({ ...anchor, jumps: MAX_JUMPS - 1, quiet: 0 }, 12),
    advancePendingAnchor({ ...anchor, jumps: MAX_JUMPS - 2, quiet: QUIET_FRAMES - 2 }, 0),
  ]).toEqual([null, null, { ...anchor, jumps: MAX_JUMPS - 1, quiet: QUIET_FRAMES - 1 }]);
});
