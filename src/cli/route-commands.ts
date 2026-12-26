import { cliCommand } from "@get-bb/plugin-sdk";
import { flowOption, guideOption, reasonOption, routeArgument, titleArgument, titleOption } from "./arguments";
import type { CliDependencies } from "./dependencies";
import { printYaml } from "./output";

export const routeCommands = ({ editor, selector }: CliDependencies) => ({
  "route create": cliCommand({
    summary: "Add a route: one path through the change",
    positionals: [
      { ...routeArgument, description: "New route id: lowercase letters, digits and dashes" },
      titleArgument,
    ],
    options: {
      block: { type: "string", description: "Put the route in this block" },
      reason: reasonOption,
      flow: flowOption,
      before: { type: "string", description: "Put it before this route of the same block; defaults to the end" },
      ...guideOption,
    },
    run({ options: { guide: guideId, ...options }, positionals: { route: id, title } }, context) {
      editor.edit(selector.select(guideId, context), (guide) => guide.addRoute({ id, title, ...options }));
      return printYaml({ route: id });
    },
  }),

  "route update": cliCommand({
    summary: "Change a route; the parts you do not pass stay",
    positionals: [routeArgument],
    options: {
      block: { type: "string", description: "Move the route into this block" },
      title: titleOption,
      reason: reasonOption,
      flow: flowOption,
      before: { type: "string", description: "Move it before this route of the same block" },
      ...guideOption,
    },
    run({ options: { guide: guideId, ...changes }, positionals: { route } }, context) {
      editor.edit(selector.select(guideId, context), (guide) => guide.updateRoute(route, changes));
      return printYaml({ route });
    },
  }),

  "route delete": cliCommand({
    summary: "Delete a route with its steps",
    positionals: [routeArgument],
    options: guideOption,
    run({ options, positionals: { route } }, context) {
      editor.edit(selector.select(options.guide, context), (guide) => guide.removeRoute(route));
      return printYaml({ deleted: route });
    },
  }),
});
