import { useCallback, useEffect, useState } from 'react';

export function useLatestQuery(load) {
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState(null);
  const reload = useCallback(() => setAttempt((previous) => previous + 1), []);

  useEffect(() => {
    if (!load) return;
    const controller = new AbortController();
    const { signal } = controller;
    load(signal)
      .then((data) => {
        if (!signal.aborted) setResult({ load, attempt, data });
      })
      .catch((error) => {
        if (!signal.aborted) setResult({ load, attempt, error: error.message || 'No se pudo completar la consulta.' });
      });
    return () => controller.abort();
  }, [load, attempt]);

  const current = result && result.load === load && result.attempt === attempt ? result : null;
  return {
    data: current?.data ?? null,
    error: current?.error ?? '',
    loading: Boolean(load) && !current,
    reload,
  };
}
