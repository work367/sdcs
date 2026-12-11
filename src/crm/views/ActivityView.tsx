import { useEffect, useState } from 'react';
import type { Client, Activity } from '../client';
import { buttonClass } from '../client';
import { box } from './shared';

export function ActivityView({ client, revision }: { client: Client; revision: number }) {
  const [items, setItems] = useState<Activity[]>([]),
    [next, setNext] = useState<number | null>(null),
    [error, setError] = useState(''),
    [busy, setBusy] = useState(true);
  const load = async (before?: number) => {
    setBusy(true);
    try {
      const result = await client<{ items: Activity[]; next: number | null }>('activity' + (before ? '?before=' + before : ''));
      setItems((prev) => (before ? [...prev, ...result.items] : result.items));
      setNext(result.next);
      setError('');
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };
  useEffect(() => {
    const controller = new AbortController();
    client<{ items: Activity[]; next: number | null }>('activity', { signal: controller.signal })
      .then((result) => {
        setItems(result.items);
        setNext(result.next);
        setError('');
      })
      .catch((e) => {
        if (e.name !== 'AbortError') setError(e.message);
      })
      .finally(() => {
        if (!controller.signal.aborted) setBusy(false);
      });
    return () => controller.abort();
  }, [client, revision]);
  return (
    <section className={box + ' p-6'}>
      <h3 className="font-bold">Workspace activity</h3>
      <p className="text-xs text-slate-400 mt-2">Database changes are recorded automatically. This shared PIN workspace does not identify individual operators.</p>
      {error && (
        <p role="alert" className="mt-4 text-xs text-rose-600">
          {error}
        </p>
      )}
      <div className="mt-6 space-y-5">
        {items.map((event) => (
          <article key={event.id} className="flex gap-4 border-b border-slate-100 pb-4">
            <span className="text-[9px] uppercase rounded-lg bg-cyan-50 text-cyan-700 px-2 py-1 self-start">{event.entity_type}</span>
            <div>
              <p className="text-xs leading-6">{event.summary}</p>
              <time className="text-[10px] text-slate-400">{new Date(event.created_at).toLocaleString()}</time>
            </div>
          </article>
        ))}
      </div>
      {!items.length && !busy && <p className="text-center text-sm text-slate-400 p-10">No activity yet.</p>}
      {next && (
        <button disabled={busy} className={buttonClass + ' mt-5'} onClick={() => load(next)}>
          Load older activity
        </button>
      )}
    </section>
  );
}
