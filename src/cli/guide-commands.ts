import { cliCommand } from "@get-bb/plugin-sdk";
import { formatGuideLink } from "../domain/guide-link";
import { ROUTE_LINE_LIMIT } from "../domain/route";
import { guideOption, overviewOption, titleArgument, titleOption } from "./arguments";
import type { CliDependencies } from "./dependencies";
import { describeGuide, describeListed, describeUnplaced } from "./guide-view";
import { printYaml } from "./output";

const baseOption = { type: "string", description: "Branch or commit the worktree is compared with" } as const;

export const guideCommands = ({ editor, publisher, reader, selector, locator }: CliDependencies) => ({
  create: cliCommand({
    summary: "Start a guide and print the changed lines to place",
    description:
      "The diff covers everything since the worktree forked from --base: commits, uncommitted edits and untracked files.",
    positionals: [titleArgument],
    options: {
      base: { ...baseOption, required: true },
      worktree: {
        type: "string",
        default: ".",
        description: "Path inside the worktree; defaults to the current directory",
      },
      overview: overviewOption,
      machine: {
        type: "string",
        description: "Machine id from `bb machine list`; defaults to the machine of the current thread",
      },
    },
    async run({ options: { base, overview, ...location }, positionals: { title } }, context) {
      const source = { ...(await locator.locate(location, context)), base };
      const draft = { ...source, title, overview, threadId: context.threadId ?? null };
      const { guide, unplaced } = await editor.create(draft, context.signal);
      return printYaml({ guide: guide.id, worktree: guide.source.worktree, ...describeUnplaced(unplaced) });
    },
  }),

  update: cliCommand({
    summary: "Change the title, overview or base; the parts you do not pass stay",
    options: { title: titleOption, overview: overviewOption, base: baseOption, ...guideOption },
    async run({ options: { guide, base, ...texts } }, context) {
      const id = selector.select(guide, context);
      if (base !== undefined) await editor.changeBase(id, base, context.signal);
      editor.edit(id, (edited) => edited.update(texts));
      return printYaml({ guide: id });
    },
  }),

  show: cliCommand({
    summary: "Read the diff again and print the guide",
    description:
      "Steps move with their code. `edited: true` marks a step whose code was edited after the step was written; " +
      "`step update` with pieces and `publish` remove the mark.",
    options: guideOption,
    async run({ options }, context) {
      return printYaml(describeGuide(await reader.check(selector.select(options.guide, context), context.signal)));
    },
  }),

  unplaced: cliCommand({
    summary: "Read the diff again and print the changed lines no step contains",
    options: guideOption,
    async run({ options }, context) {
      const id = selector.select(options.guide, context);
      return printYaml(describeUnplaced(await publisher.findUnplaced(id, context.signal)));
    },
  }),

  publish: cliCommand({
    summary: "Check the whole guide against the current diff and print the link the reader opens it with",
    description:
      "The guide needs an overview, steps in every route, every changed line in at least one step and " +
      `at most ${ROUTE_LINE_LIMIT} changed lines in a main route.`,
    options: guideOption,
    async run({ options }, context) {
      const id = selector.select(options.guide, context);
      const routes = await publisher.publish(id, context.signal);
      return printYaml({
        published: id,
        link: formatGuideLink(id),
        routes: routes.map(({ id: route, ...size }) => ({ route, ...size })),
      });
    },
  }),

  list: cliCommand({
    summary: "List guides, the latest first, with the changed lines the reader has read",
    options: { limit: { type: "integer", min: 1, max: 500, default: 20, description: "How many to print" } },
    async run({ options }, { signal }) {
      return printYaml((await reader.listLatest(options.limit, signal)).map(describeListed));
    },
  }),

  delete: cliCommand({
    summary: "Delete a guide",
    positionals: [{ name: "guide", description: "Guide id", required: true }],
    run({ positionals }) {
      editor.delete(positionals.guide);
      return printYaml({ deleted: positionals.guide });
    },
  }),
});
