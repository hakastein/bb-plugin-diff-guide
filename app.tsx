import { definePluginApp, useBbContext } from "@get-bb/plugin-sdk/app";
import { GUIDE_DIRECTIVE } from "./src/domain/guide-link";
import { GuideLink } from "./src/tab/guide-link";
import { GuideTab } from "./src/tab/guide-tab";

const TITLE = "Гайд по диффу";

export default definePluginApp((app) => {
  app.slots.experimental_tab({
    context: { kind: "thread" },
    availability: "action",
    id: "guide",
    title: TITLE,
    icon: "GitCompare",
    layout: "flush",
    component: ({ threadId }) => <GuideTab threadId={threadId} />,
  });
  app.slots.fileOpener({ id: "guide", title: TITLE, extensions: ["diffguide"], component: GuideFile });
  app.slots.messageDirective({
    id: GUIDE_DIRECTIVE,
    component: ({ attributes, source, message }) =>
      attributes.id ? <GuideLink threadId={message.threadId} guideId={attributes.id} /> : <>{source}</>,
  });
});

/** `<guide id>.diffguide` opens that guide. */
function GuideFile({ path }: { path: string }) {
  const { threadId } = useBbContext();
  const [, guideId] = /([^/\\]+)\.diffguide$/.exec(path) ?? [];
  return <GuideTab threadId={threadId} guideId={guideId} />;
}
