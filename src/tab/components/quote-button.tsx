import { experimental_appendQuoteToDraft as appendQuoteToDraft, useComposer } from "@get-bb/plugin-sdk/app";
import { Icon } from "@/components/ui/icon";
import { cn } from "@/lib/utils";

export function QuoteButton({ quote, className }: { quote: string; className?: string }) {
  const composer = useComposer();
  return (
    <button
      type="button"
      aria-label="Add to chat"
      title="Add to chat"
      onClick={() => {
        composer.replace((draft) => appendQuoteToDraft(draft, quote));
        composer.focus();
      }}
      className={cn(
        "grid size-7 shrink-0 place-items-center rounded-md text-subtle-foreground hover:bg-accent hover:text-foreground",
        className,
      )}
    >
      <Icon name="MessageSquarePlus" className="size-4" />
    </button>
  );
}
