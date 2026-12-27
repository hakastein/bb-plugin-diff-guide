import { expect, it } from "vitest";
import { compactFlow } from "../../src/tab/state/compact-flow";

it.each([
  ['a{"Has {id}?"} -->|yes| b["x{y}"]', 'a{{"Has {id}?"}} -->|yes| b["x{y}"]'],
  ['%% the answer "yes\na{"Ready?"} --> b', '%% the answer "yes\na{{"Ready?"}} --> b'],
  ["a{ready} --> b{{done}}", "a{{ready}} --> b{{done}}"],
])("draws the conditions of %s as hexagons", (nodes, compact) => {
  const [, ...lines] = compactFlow(`flowchart TD\n${nodes}`).split("\n");

  expect(lines.join("\n")).toBe(`flowchart TD\n${compact}`);
});
