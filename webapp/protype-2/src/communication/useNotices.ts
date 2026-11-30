// COMM-1 story 06 - loads MY notices and keeps the open count fresh: once on mount, then every 60 seconds
// while the page is visible (no push channel and no redis here, so a gentle poll). A failed load shows no
// badge and no error banner: a notice list that cannot load must never get in the way of the rest of the app.
import {useCallback, useEffect, useState} from 'react';
import {getMyNotices, type CommNotice} from './communicationApi';

export const NOTICE_POLL_MS = 60_000;

export interface NoticesState {
  count: number;
  items: CommNotice[];
  loading: boolean;
  error: boolean;
  reload: () => void;
}

/**
 * `countOnly` is for badges: it asks the server for the number only (no per-notice views), so a poll stays
 * cheap. Open the list (countOnly = false) only where the list is shown.
 */
export function useNotices(includeClosed = false, refreshKey: unknown = null, countOnly = false): NoticesState {
  const [count, setCount] = useState(0);
  const [items, setItems] = useState<CommNotice[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    let cancelled = false;
    getMyNotices(includeClosed, countOnly)
      .then((r) => {
        if (cancelled) return;
        setCount(Number(r.count) || 0);
        setItems(Array.isArray(r.items) ? r.items : []);
        setError(false);
      })
      .catch(() => {
        if (cancelled) return;
        setError(true);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [includeClosed, refreshKey, tick, countOnly]);

  useEffect(() => {
    const id = window.setInterval(() => {
      if (document.visibilityState === 'visible') setTick((n) => n + 1);
    }, NOTICE_POLL_MS);
    return () => window.clearInterval(id);
  }, []);

  const reload = useCallback(() => setTick((n) => n + 1), []);
  return {count, items, loading, error, reload};
}
