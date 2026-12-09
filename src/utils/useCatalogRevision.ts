import { useEffect, useState } from 'react';
import { api } from '../api/client';

/** Refresh mounted listings as background sources become available. */
export function useCatalogRevision(): number {
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    let timer: number | undefined;
    let previous: number | undefined;
    const poll = async () => {
      try {
        const { data } = await api.get<{ complete: boolean; revision: number }>('/curated/status', {
          signal: controller.signal, timeout: 10000,
        });
        if (controller.signal.aborted) return;
        if (previous !== undefined && previous !== data.revision) setRevision((value) => value + 1);
        previous = data.revision;
        if (data.complete) return;
      } catch { /* Retain the current catalog while the network recovers. */ }
      if (!controller.signal.aborted) timer = window.setTimeout(poll, 15000);
    };
    void poll();
    return () => { controller.abort(); window.clearTimeout(timer); };
  }, []);
  return revision;
}
