import { cliCommand } from "@get-bb/plugin-sdk";
import { NOTE_LIMIT } from "../domain/texts";
import { fileArgument, guideOption, routeArgument } from "./arguments";
import type { CliDependencies } from "./dependencies";
import { printYaml } from "./output";

export const fileCommands = ({ editor, selector }: CliDependencies) => ({
  "file describe": cliCommand({
    summary: "Say what a route does to a file; replaces what was said before",
    positionals: [
      routeArgument,
      fileArgument,
      {
        name: "note",
        description:
          `What was done in the file, then why when the code does not show it, one line up to ${NOTE_LIMIT} characters; ` +
          "required for every file of a main route",
        required: true,
      },
    ],
    options: guideOption,
    async run({ options, positionals: { route, file, note } }, context) {
      const id = selector.select(options.guide, context);
      return printYaml({ route, file: await editor.describeFile(id, route, file, note, context.signal) });
    },
  }),

  "file delete": cliCommand({
    summary: "Delete what a route says about a file",
    positionals: [routeArgument, { name: "file", description: "Path of the file", required: true }],
    options: guideOption,
    run({ options, positionals: { route, file } }, context) {
      editor.edit(selector.select(options.guide, context), (guide) => guide.route(route).removeFile(file));
      return printYaml({ deleted: file });
    },
  }),

  "move create": cliCommand({
    summary: "Show a deleted and a new file as one moved file",
    description:
      "For a file that was moved and rewritten so much that git takes it for two. " +
      "The diff then holds only the new path, compared with the old file. Declare moves before the steps.",
    positionals: [
      { name: "from", description: "Path of the deleted file", required: true },
      { name: "to", description: "Path of the new file that holds its code", required: true },
    ],
    options: guideOption,
    async run({ options, positionals: { from, to } }, context) {
      await editor.addMove(selector.select(options.guide, context), { from, to }, context.signal);
      return printYaml({ moved: from, to });
    },
  }),

  "move delete": cliCommand({
    summary: "Show a moved file as a deleted and a new one again",
    positionals: [{ name: "from", description: "Path of the deleted file", required: true }],
    options: guideOption,
    run({ options, positionals: { from } }, context) {
      editor.edit(selector.select(options.guide, context), (guide) => guide.removeMove(from));
      return printYaml({ deleted: from });
    },
  }),
});
