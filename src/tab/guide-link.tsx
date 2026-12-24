import { useBbNavigate } from "@get-bb/plugin-sdk/app";
import { Icon } from "@/components/ui/icon";
import { describeError } from "./labels";
import { useGuideTitle } from "./state/use-guides";

interface GuideLinkProps {
  threadId: string;
  guideId: string;
}

/** A guide in a message of the chat; a click opens it in the side panel. */
export function GuideLink({ threadId, guideId }: GuideLinkProps) {
  const navigate = useBbNavigate();
  const { data: title, error } = useGuideTitle(guideId);
  /** The file opener reads the id from the file name; there is no such file. */
  const target = { kind: "thread-storage", threadId, path: `${guideId}.diffguide` } as const;
  return (
    <button
      type="button"
      disabled={error !== null}
      title={error === null ? undefined : describeError(error)}
      onClick={() => navigate.experimental_openFilePreview({ target, location: null, opener: "guide" })}
      className="my-3 flex w-full max-w-[560px] cursor-pointer items-center gap-3 rounded-lg border border-border bg-card px-3 py-2.5 text-left hover:bg-state-hover focus-visible:ring-1 focus-visible:ring-ring focus-visible:outline-none disabled:cursor-default disabled:opacity-60 disabled:hover:bg-card"
    >
      <Icon name="GitCompare" className="size-4 shrink-0 text-subtle-foreground" />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[14px] leading-5 font-medium text-foreground">
          {title ?? `Гайд ${guideId}`}
        </span>
        <span className="block text-[13px] leading-5 text-subtle-foreground">
          {error === null ? "Гайд по диффу" : "Гайд не найден"}
        </span>
      </span>
      {error === null ? (
        <span className="flex shrink-0 items-center gap-1 text-[13px] text-foreground">
          Открыть
          <Icon name="ChevronRight" className="size-4" />
        </span>
      ) : null}
    </button>
  );
}
