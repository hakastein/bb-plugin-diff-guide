import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/** A line of text in place of content that is loading, missing or broken. */
export function Notice({ children, isError = false }: { children: ReactNode; isError?: boolean }) {
  return (
    <p
      role={isError ? "alert" : undefined}
      className={cn("p-4 text-[14px] leading-5", isError ? "text-destructive-text" : "text-subtle-foreground")}
    >
      {children}
    </p>
  );
}
