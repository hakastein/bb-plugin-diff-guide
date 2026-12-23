import { PluginCliError, type PluginCliContext } from "@get-bb/plugin-sdk";
import type { GuideRepository } from "../application/ports";

/** Finds the guide a command works on. */
export class GuideSelector {
  constructor(private readonly guides: GuideRepository) {}

  /** The guide named by --guide, or the latest one of the current thread. */
  select(option: string | undefined, { threadId }: PluginCliContext): string {
    const id = option ?? (threadId && this.guides.findLatestInThread(threadId)?.id);
    if (id) return id;
    throw new PluginCliError("this thread has no guide", {
      code: "not_found",
      hint: "Start one with `bb diff-guide create`, or pass --guide <id> from `bb diff-guide list`.",
    });
  }
}
