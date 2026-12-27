export function CodeText({ text }: { text: string }) {
  return text.split(/`([^`]+)`/).map((part, index) =>
    index % 2 === 0 ? (
      part
    ) : (
      <code key={index} className="rounded bg-foreground/10 px-1 py-px font-mono text-[0.92em]">
        {part}
      </code>
    ),
  );
}
