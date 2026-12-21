import { useCallback, useEffect, useRef, useState } from "react";

import { SOCIAL_ERROR_TEXT, SocialError } from "@/lib/social/client";

const messageOf = (caught: unknown) =>
  caught instanceof SocialError ? SOCIAL_ERROR_TEXT[caught.code] : SOCIAL_ERROR_TEXT.UNKNOWN;

/**
 * Loads something from the server for a screen: the first load, pull-to-refresh, and the error to show.
 * `load` must be stable (a module function or a `useCallback`); it runs again whenever it changes.
 */
export function useRemote<T>(load: (() => Promise<T>) | null) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const live = useRef(true);

  useEffect(() => {
    live.current = true;
    if (!load) return;
    load().then(
      (next) => {
        if (!live.current) return;
        setData(next);
        setError(null);
      },
      (caught) => {
        if (live.current) setError(messageOf(caught));
      },
    );
    return () => {
      live.current = false;
    };
  }, [load]);

  const reload = useCallback(async () => {
    if (!load) return;
    try {
      const next = await load();
      if (!live.current) return;
      setData(next);
      setError(null);
    } catch (caught) {
      if (live.current) setError(messageOf(caught));
    }
  }, [load]);

  const refresh = useCallback(async () => {
    setRefreshing(true);
    await reload();
    if (live.current) setRefreshing(false);
  }, [reload]);

  return { data, setData, error, loading: data === null && error === null, refreshing, refresh, reload };
}
