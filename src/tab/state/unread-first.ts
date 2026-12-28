/** A list split into unread items to show and read items kept collapsed or hidden. */
export interface UnreadFirst<T> {
  shown: T[];
  hidden: T[];
}

/** A list that is read as a whole is shown as a whole. */
export function hideRead<T>(items: readonly T[], isRead: (item: T) => boolean): UnreadFirst<T> {
  const shown: T[] = [];
  const hidden: T[] = [];
  for (const item of items) (isRead(item) ? hidden : shown).push(item);
  return shown.length === 0 ? { shown: [...items], hidden: [] } : { shown, hidden };
}
