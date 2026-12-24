import { useEffect, useState } from "react";
import { experimental_useTabVisible as useTabVisible, useRealtime, useRpc } from "@get-bb/plugin-sdk/app";
import type { OpenGuide } from "../../application/guide-reader";
import { PUBLISHED_CHANNEL, type tabContract } from "../../rpc/contract";
import { isUnavailable } from "../labels";
import { findChanges, type GuideChanges } from "./guide-changes";

/** Pause between two reads of the diff. */
const CHECK_INTERVAL = 10_000;

/** `error` says why the code cannot be read any more. */
type Answer = { changes: GuideChanges | null } | { error: unknown };

/** Compares the guide on the screen with the current one while the tab is visible. */
export function useGuideChanges(opened: OpenGuide): Answer {
  const rpc = useRpc<typeof tabContract>();
  const isVisible = useTabVisible();
  const [found, setFound] = useState<{ opened: OpenGuide; answer: Answer } | null>(null);
  const [publications, setPublications] = useState(0);
  useRealtime(PUBLISHED_CHANNEL, () => setPublications((count) => count + 1));

  useEffect(() => {
    if (!isVisible) return;
    let isCurrent = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const check = async () => {
      const answer = await rpc.call("readVersion", { id: opened.guide.id }).then(
        (current): Answer => ({ changes: findChanges(opened, current) }),
        (error: unknown): Answer | null => (isUnavailable(error) ? { error } : null),
      );
      if (!isCurrent) return;
      if (answer !== null) setFound({ opened, answer });
      timer = setTimeout(check, CHECK_INTERVAL);
    };
    void check();
    return () => {
      isCurrent = false;
      clearTimeout(timer);
    };
  }, [rpc, opened, isVisible, publications]);

  return found?.opened === opened ? found.answer : { changes: null };
}
