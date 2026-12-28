import { expect, it } from "vitest";
import { hideRead } from "../../src/tab/state/unread-first";

const isRead = (item: string) => item.startsWith("read");

it("partitions unread and read items in their original order", () => {
  expect(hideRead(["read 1", "a", "read 2", "b"], isRead)).toEqual({
    shown: ["a", "b"],
    hidden: ["read 1", "read 2"],
  });
});

it("shows all items and hides none when every item is read", () => {
  expect(hideRead(["read 1", "read 2"], isRead)).toEqual({
    shown: ["read 1", "read 2"],
    hidden: [],
  });
});
