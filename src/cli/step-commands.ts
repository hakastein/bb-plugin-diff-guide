import { cliCommand, type PluginCliResult } from "@get-bb/plugin-sdk";
import type { StepReport } from "../application/guide-editor";
import {
  guideOption,
  noteOption,
  PIECE_NOTATION,
  routeArgument,
  stepArgument,
  titleArgument,
  titleOption,
} from "./arguments";
import type { CliDependencies } from "./dependencies";
import { printYaml } from "./output";
import { formatStepRef, parseNeighbour, parseStepRef } from "./step-ref";

export const stepCommands = ({ editor, selector }: CliDependencies) => ({
  "step create": cliCommand({
    summary: "Add a step with the code it shows",
    positionals: [
      routeArgument,
      titleArgument,
      {
        name: "pieces",
        description: `Changed code in reading order: ${PIECE_NOTATION}`,
        required: true,
        variadic: true,
      },
    ],
    options: {
      note: noteOption,
      before: { type: "string", description: "Put it before this step; defaults to the end of the route" },
      ...guideOption,
    },
    async run({ options, positionals: { route, title, pieces } }, context) {
      const id = selector.select(options.guide, context);
      const step = { title, pieces, note: options.note, before: parseNeighbour(options.before, route) };
      return printReport(await editor.addStep(id, route, step, context.signal));
    },
  }),

  "step update": cliCommand({
    summary: "Change a step; the parts you do not pass stay",
    positionals: [
      stepArgument,
      { name: "pieces", description: `Replaces all code of the step: ${PIECE_NOTATION}`, variadic: true },
    ],
    options: {
      title: titleOption,
      note: noteOption,
      before: { type: "string", description: "Move it before this step of the same route" },
      ...guideOption,
    },
    async run({ options, positionals }, context) {
      const id = selector.select(options.guide, context);
      const ref = parseStepRef(positionals.step);
      const changes = {
        title: options.title,
        note: options.note,
        before: parseNeighbour(options.before, ref.route),
        pieces: positionals.pieces?.length ? positionals.pieces : undefined,
      };
      return printReport(await editor.updateStep(id, ref, changes, context.signal));
    },
  }),

  "step delete": cliCommand({
    summary: "Delete a step",
    positionals: [stepArgument],
    options: guideOption,
    run({ options, positionals: { step } }, context) {
      const { route, number } = parseStepRef(step);
      editor.edit(selector.select(options.guide, context), (guide) => guide.route(route).removeStep(number));
      return printYaml({ deleted: step });
    },
  }),
});

function printReport(report: StepReport): PluginCliResult {
  return printYaml({
    step: formatStepRef(report),
    step_lines: report.stepLines,
    route_lines: report.routeLines,
    unplaced_lines: report.unplacedLines,
  });
}
