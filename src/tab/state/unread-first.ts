/** A list without the items that are read; the current one stays. */
export interface UnreadFirst<T> {
  shown: T[];
  hiddenCount: number;
}

/** A list that is read as a whole is shown as a whole. */
export function hideRead<T>(items: readonly T[], isRead: (item: T) => boolean, current?: T): UnreadFirst<T> {
  const shown = items.every(isRead) ? [...items] : items.filter((item) => item === current || !isRead(item));
  return { shown, hiddenCount: items.length - shown.length };
}
