/** A copy of the list with the item right before `next`, or at the end without it. */
export function insertBefore<T>(list: readonly T[], item: T, next: T | undefined): T[] {
  if (item === next) return [...list];
  const others = list.filter((other) => other !== item);
  const index = next === undefined ? others.length : others.indexOf(next);
  return others.toSpliced(index, 0, item);
}
