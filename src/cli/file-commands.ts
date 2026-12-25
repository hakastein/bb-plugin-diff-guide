import { cliCommand } from "@get-bb/plugin-sdk";
import { NOTE_LIMIT } from "../domain/texts";
import { fileArgument, guideOption, routeArgument } from "./arguments";
import type { CliDependencies } from "./dependencies";
import { printYaml } from "./output";

export const fileCommands = ({ editor, selector }: CliDependencies) => ({
  "file describe": cliCommand({
    summary: "Say why a route touches a file; replaces what was said before",
    positionals: [
      routeArgument,
      fileArgument,
      {
        name: "note",
        description:
          `Why the edit is in this file and why it is done this way, one line up to ${NOTE_LIMIT} characters; ` +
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
});
