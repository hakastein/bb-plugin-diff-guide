import { expect, it } from "vitest";
import { hideRead } from "../../src/tab/state/unread-first";

const isRead = (item: string) => item.startsWith("read");

it("hides what is read, except the current item", () => {
  expect(hideRead(["read 1", "a", "read 2", "b"], isRead)).toEqual({ shown: ["a", "b"], hiddenCount: 2 });
  expect(hideRead(["read 1", "a", "read 2"], isRead, "read 2")).toEqual({ shown: ["a", "read 2"], hiddenCount: 1 });
});

it("shows a list that is read as a whole", () => {
  expect(hideRead(["read 1", "read 2"], isRead)).toEqual({ shown: ["read 1", "read 2"], hiddenCount: 0 });
});
