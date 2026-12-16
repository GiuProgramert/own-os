import { useEffect, useRef, useState } from "react";

interface AsyncState<T> {
  data?: T;
  error?: unknown;
  /** True until the data for the current `key` arrives (stale data stays visible meanwhile). */
  loading: boolean;
}

/**
 * Loads `load()` for `key` and again whenever `key` changes, so each dashboard
 * card loads on its own and a slow one doesn't hold up the others (spec 5.2).
 * While a new `key` loads, the previous data stays.
 */
export function useAsync<T>(key: string, load: () => Promise<T>): AsyncState<T> {
  const [state, setState] = useState<{ key: string; data?: T; error?: unknown } | null>(null);
  const loadRef = useRef(load);

  useEffect(() => {
    loadRef.current = load;
  });

  useEffect(() => {
    let cancelled = false;

    loadRef.current().then(
      (data) => !cancelled && setState({ key, data }),
      (error: unknown) => !cancelled && setState({ key, error }),
    );

    return () => {
      cancelled = true;
    };
  }, [key]);

  const isCurrent = state?.key === key;

  return {
    data: state?.data,
    error: isCurrent ? state.error : undefined,
    loading: !isCurrent,
  };
}
