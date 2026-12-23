import { describe, expect, it } from "vitest";
import { GuideSelector } from "../../src/cli/guide-selector";
import { parseNeighbour, parseStepRef } from "../../src/cli/step-ref";
import { WorktreeLocator } from "../../src/cli/worktree-locator";
import { InMemoryGuideRepository } from "../application/fakes";
import { createGuide } from "../builders";

describe("step reference", () => {
  it("is a route and a number", () => {
    expect(parseStepRef("create/12")).toEqual({ route: "create", number: 12 });
    for (const text of ["create", "create/", "/1", "create/x", "a/b/1"])
      expect(() => parseStepRef(text)).toThrow("is not a step");
  });

  it("names a neighbour in the same route", () => {
    expect(parseNeighbour("create/2", "create")).toBe(2);
    expect(parseNeighbour(undefined, "create")).toBeUndefined();
    expect(() => parseNeighbour("other/2", "create")).toThrow("step other/2 is not in route create");
  });
});

it("selects the named guide or the latest one of the thread", () => {
  const guides = new InMemoryGuideRepository();
  guides.save(createGuide({ id: "first" }));
  guides.save(createGuide({ id: "second" }));
  const selector = new GuideSelector(guides);

  expect(selector.select("first", { threadId: "thread" })).toBe("first");
  expect(selector.select(undefined, { threadId: "thread" })).toBe("second");
  expect(() => selector.select(undefined, { threadId: "other" })).toThrow("this thread has no guide");
  expect(() => selector.select(undefined, {})).toThrow("this thread has no guide");
});

describe("worktree of a command", () => {
  const locator = new WorktreeLocator({ find: async (threadId) => (threadId === "thread" ? "laptop" : null) });

  it("is the current directory on the machine of the thread", async () => {
    const context = { cwd: "/repo", threadId: "thread" };
    expect(await locator.locate({ worktree: "." }, context)).toEqual({ hostId: "laptop", worktree: "/repo" });
    expect(await locator.locate({ worktree: "../other", machine: "desktop" }, context)).toEqual({
      hostId: "desktop",
      worktree: "/other",
    });
  });

  it("needs --machine and an absolute path where they cannot be derived", async () => {
    await expect(locator.locate({ worktree: "." }, { cwd: "/repo" })).rejects.toThrow("which machine");
    await expect(locator.locate({ worktree: "." }, { cwd: "/repo", threadId: "hostless" })).rejects.toThrow(
      "which machine",
    );
    await expect(locator.locate({ worktree: "src" }, { threadId: "thread" })).rejects.toThrow("cannot resolve src");
  });
});
