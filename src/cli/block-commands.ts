import { cliCommand } from "@get-bb/plugin-sdk";
import { blockArgument, guideOption, summaryOption, titleArgument, titleOption } from "./arguments";
import type { CliDependencies } from "./dependencies";
import { printYaml } from "./output";

export const blockCommands = ({ editor, selector }: CliDependencies) => ({
  "block create": cliCommand({
    summary: "Add a block that groups related routes",
    positionals: [
      { ...blockArgument, description: "New block id: lowercase letters, digits and dashes" },
      titleArgument,
    ],
    options: {
      summary: summaryOption,
      before: { type: "string", description: "Put it before this block; defaults to the end" },
      ...guideOption,
    },
    run({ options: { guide: guideId, ...options }, positionals: { block: id, title } }, context) {
      editor.edit(selector.select(guideId, context), (guide) => guide.addBlock({ id, title, ...options }));
      return printYaml({ block: id });
    },
  }),

  "block update": cliCommand({
    summary: "Change a block; the parts you do not pass stay",
    positionals: [blockArgument],
    options: {
      title: titleOption,
      summary: summaryOption,
      before: { type: "string", description: "Move it before this block" },
      ...guideOption,
    },
    run({ options: { guide: guideId, ...changes }, positionals: { block } }, context) {
      editor.edit(selector.select(guideId, context), (guide) => guide.updateBlock(block, changes));
      return printYaml({ block });
    },
  }),

  "block delete": cliCommand({
    summary: "Delete a block with its diagram; its routes stay",
    positionals: [blockArgument],
    options: guideOption,
    run({ options, positionals: { block } }, context) {
      editor.edit(selector.select(options.guide, context), (guide) => guide.removeBlock(block));
      return printYaml({ deleted: block });
    },
  }),
});
