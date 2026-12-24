import { useCallback, useEffect, useState } from "react";

export interface Request<T> {
  /** The last answer; stays while the next one loads. */
  data: T | null;
  error: unknown;
  isLoading: boolean;
  reload(): void;
}

/** Runs `load` when the component opens, when `load` changes and on `reload`; `initial` is shown until the first answer. */
export function useRequest<T>(load: () => Promise<T>, initial: T | null = null): Request<T> {
  const [data, setData] = useState(initial);
  const [error, setError] = useState<unknown>(null);
  const [isLoading, setLoading] = useState(true);
  const [revision, setRevision] = useState(0);
  const reload = useCallback(() => setRevision((current) => current + 1), []);

  useEffect(() => {
    let isCurrent = true;
    setLoading(true);
    load().then(
      (answer) => {
        if (!isCurrent) return;
        setData(answer);
        setError(null);
        setLoading(false);
      },
      (failure: unknown) => {
        if (!isCurrent) return;
        setError(failure);
        setLoading(false);
      },
    );
    return () => {
      isCurrent = false;
    };
  }, [load, revision]);

  return { data, error, isLoading, reload };
}
