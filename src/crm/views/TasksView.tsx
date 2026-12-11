import { useEffect, useState } from 'react';
import { CheckCircle2, Pencil, Plus, Trash2 } from 'lucide-react';
import type { Client, List, Task } from '../client';
import { buttonClass, prettyDate, primaryClass } from '../client';
import { box, Empty, Pager } from './shared';

export function TasksView({
  client,
  revision,
  onNew,
  onEdit,
  onChanged,
  onError,
}: {
  client: Client;
  revision: number;
  onNew: () => void;
  onEdit: (task: Task) => void;
  onChanged: (s: string) => void;
  onError: (s: string) => void;
}) {
  const [filter, setFilter] = useState('open'),
    [page, setPage] = useState(1),
    [data, setData] = useState<List<Task>>({ items: [], total: 0, page: 1, limit: 50 }),
    [loading, setLoading] = useState(true),
    [error, setError] = useState(''),
    [busyId, setBusyId] = useState('');
  useEffect(() => {
    const controller = new AbortController();
    client<List<Task>>('tasks?' + new URLSearchParams({ status: filter === 'all' || filter === 'overdue' ? '' : filter, overdue: String(filter === 'overdue'), page: String(page) }), { signal: controller.signal })
      .then((d) => {
        setData(d);
        setError('');
      })
      .catch((e) => {
        if (e.name !== 'AbortError') setError(e.message);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [client, revision, filter, page]);
  const toggle = async (task: Task) => {
    setBusyId(task.id);
    try {
      await client('tasks/' + task.id, { method: 'PATCH', body: { status: task.status === 'done' ? 'open' : 'done', version: task.version } });
      onChanged(task.status === 'done' ? 'Task reopened.' : 'Task completed.');
    } catch (e: any) {
      onError(e.message);
    } finally {
      setBusyId('');
    }
  };
  return (
    <section className={box + ' overflow-hidden'}>
      <div className="p-5 flex justify-between flex-wrap gap-3">
        <div className="flex flex-wrap gap-2">
          {[
            ['open', 'Open'],
            ['overdue', 'Overdue'],
            ['done', 'Completed'],
            ['all', 'All tasks'],
          ].map(([id, label]) => (
            <button
              key={id}
              onClick={() => {
                setFilter(id);
                setPage(1);
              }}
              className={buttonClass + (filter === id ? ' !bg-cyan-500 !border-cyan-500' : '')}
            >
              {label}
            </button>
          ))}
        </div>
        <button className={primaryClass} onClick={onNew}>
          <Plus size={14} />
          New task
        </button>
      </div>
      {error ? (
        <p role="alert" className="p-8 text-rose-600">
          {error}
        </p>
      ) : loading ? (
        <p role="status" className="p-12 text-center text-sm text-slate-400">
          Loading tasks…
        </p>
      ) : data.items.length ? (
        <div className="px-5">
          {data.items.map((task) => {
            const overdue = task.status === 'open' && task.due_date && task.due_date < new Date().toISOString().slice(0, 10);
            return (
              <article key={task.id} className="border-t border-slate-100 py-5 flex items-start gap-4">
                <button
                  disabled={busyId === task.id}
                  aria-label={(task.status === 'done' ? 'Reopen ' : 'Complete ') + task.title}
                  onClick={() => toggle(task)}
                  className={task.status === 'done' ? 'text-emerald-500' : 'text-slate-300 hover:text-cyan-500'}
                >
                  <CheckCircle2 size={22} />
                </button>
                <div className="flex-1">
                  <button className={'font-bold text-sm text-left ' + (task.status === 'done' ? 'line-through text-slate-400' : '')} onClick={() => onEdit(task)}>
                    {task.title}
                  </button>
                  <div className="flex flex-wrap gap-3 text-[10px] text-slate-400 mt-2">
                    <span className={overdue ? 'text-rose-600 font-bold' : ''}>
                      {overdue ? 'Overdue · ' : ''}
                      {prettyDate(task.due_date)}
                    </span>
                    <span>{task.priority} priority</span>
                    <span>{task.assignee || 'Unassigned'}</span>
                    {task.contact_name && <span>{task.contact_name}</span>}
                    {task.deal_title && <span>{task.deal_title}</span>}
                  </div>
                </div>
                <button aria-label={'Edit ' + task.title} className="text-slate-400 hover:text-cyan-600" onClick={() => onEdit(task)}>
                  <Pencil size={15} />
                </button>
                <button
                  aria-label={'Delete ' + task.title}
                  className="text-slate-300 hover:text-rose-600"
                  onClick={async () => {
                    if (!confirm('Delete this task?')) return;
                    try {
                      await client('tasks/' + task.id, { method: 'DELETE', body: { version: task.version } });
                      onChanged('Task deleted.');
                    } catch (e: any) {
                      onError(e.message);
                    }
                  }}
                >
                  <Trash2 size={15} />
                </button>
              </article>
            );
          })}
        </div>
      ) : (
        <Empty
          title="No tasks in this view"
          description="Plan the next call, proposal or follow-up. Link tasks to a contact or deal to keep the context together."
          action={
            <button className={primaryClass} onClick={onNew}>
              Create task
            </button>
          }
        />
      )}
      <Pager page={page} total={data.total} limit={data.limit} onPage={setPage} />
    </section>
  );
}
