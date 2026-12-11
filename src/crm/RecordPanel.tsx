import React, { useEffect, useState } from 'react';
import { ArrowLeft, Plus, Pencil, Trash2, MessageCircle, Mail, ExternalLink, CheckCircle2 } from 'lucide-react';
import type { Client, CRMContact, Deal, Task, Note, List, Pipeline } from './client';
import { buttonClass, primaryClass, inputClass, moneyLabel, prettyDate } from './client';
type Props = {
  client: Client;
  kind: 'contact' | 'deal';
  id: string;
  revision: number;
  pipelines: Pipeline[];
  onBack: () => void;
  onEdit: (kind: 'contact' | 'deal', record: any) => void;
  onTask: (initial: Partial<Task>) => void;
  onDeal: (initial: Partial<Deal>) => void;
  onChanged: (message: string) => void;
  onError: (message: string) => void;
};
export function RecordPanel({ client, kind, id, revision, pipelines, onBack, onEdit, onTask, onDeal, onChanged, onError }: Props) {
  const [record, setRecord] = useState<CRMContact | Deal | null>(null),
    [notes, setNotes] = useState<Note[]>([]),
    [tasks, setTasks] = useState<Task[]>([]),
    [deals, setDeals] = useState<Deal[]>([]),
    [loading, setLoading] = useState(true),
    [error, setError] = useState(''),
    [body, setBody] = useState(''),
    [editing, setEditing] = useState<Note | null>(null),
    [busy, setBusy] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    const link = kind + '_id=' + encodeURIComponent(id);
    Promise.all([
      client<CRMContact | Deal>((kind === 'contact' ? 'contacts/' : 'deals/') + id, { signal: controller.signal }),
      client<{ items: Note[] }>('notes?' + link, { signal: controller.signal }),
      client<List<Task>>('tasks?limit=100&' + link, { signal: controller.signal }),
      kind === 'contact' ? client<List<Deal>>('deals?limit=100&contact_id=' + id, { signal: controller.signal }) : Promise.resolve({ items: [] }),
    ])
      .then(([record, notes, tasks, deals]) => {
        setRecord(record);
        setNotes(notes.items);
        setTasks(tasks.items);
        setDeals(deals.items);
        setError('');
      })
      .catch((e) => {
        if (e.name !== 'AbortError') setError(e.message);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [client, kind, id, revision]);
  const saveNote = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await client('notes' + (editing ? '/' + editing.id : ''), { method: editing ? 'PATCH' : 'POST', body: editing ? { body, version: editing.version } : { body, [kind + '_id']: id } });
      setBody('');
      setEditing(null);
      onChanged(editing ? 'Note updated.' : 'Note added.');
    } catch (e: any) {
      onError(e.message);
    } finally {
      setBusy(false);
    }
  };
  const removeRecord = async () => {
    if (!record || !confirm('Delete this ' + kind + ' and its notes? Linked tasks' + (kind === 'contact' ? ' and deals' : '') + ' will be retained.')) return;
    setBusy(true);
    try {
      await client((kind === 'contact' ? 'contacts/' : 'deals/') + id, { method: 'DELETE', body: { version: record.version } });
      onChanged(kind === 'contact' ? 'Contact deleted.' : 'Deal deleted.');
      onBack();
    } catch (e: any) {
      onError(e.message);
    } finally {
      setBusy(false);
    }
  };
  const completeTask = async (task: Task) => {
    try {
      await client('tasks/' + task.id, { method: 'PATCH', body: { status: task.status === 'done' ? 'open' : 'done', version: task.version } });
      onChanged('Task updated.');
    } catch (e: any) {
      onError(e.message);
    }
  };
  if (loading) return <div className="bg-white rounded-2xl border p-12 text-center text-sm text-slate-400">Loading {kind}…</div>;
  if (error || !record)
    return (
      <div className="bg-white rounded-2xl border p-8">
        <button className={buttonClass} onClick={onBack}>
          <ArrowLeft size={14} />
          Back
        </button>
        <p role="alert" className="mt-4 text-rose-700">
          {error || 'Record not found.'}
        </p>
      </div>
    );
  const contact = kind === 'contact' ? (record as CRMContact) : null,
    deal = kind === 'deal' ? (record as Deal) : null,
    pipeline = deal ? pipelines.find((p) => p.id === deal.pipeline_id) : null;
  const heading = contact?.name || deal?.title;
  return (
    <section className="space-y-5">
      <button className={buttonClass} onClick={onBack}>
        <ArrowLeft size={14} />
        Back to {kind === 'contact' ? 'contacts' : 'pipeline'}
      </button>
      <article className="bg-white rounded-2xl border border-slate-200 p-6">
        <div className="flex flex-wrap justify-between gap-4">
          <div>
            <p className="text-[10px] uppercase tracking-[.2em] text-cyan-700 font-bold">{kind} profile</p>
            <h2 className="text-2xl font-extrabold mt-2">{heading}</h2>
            {contact?.company && <p className="text-sm text-slate-400 mt-2">{contact.company}</p>}
          </div>
          <div className="flex gap-2 self-start">
            <button className={buttonClass} disabled={busy} onClick={() => onEdit(kind, record)}>
              <Pencil size={14} />
              Edit
            </button>
            <button aria-label={'Delete ' + kind} className={buttonClass + ' text-rose-600'} disabled={busy} onClick={removeRecord}>
              <Trash2 size={14} />
            </button>
          </div>
        </div>
        {contact ? (
          <>
            <div className="grid sm:grid-cols-3 gap-4 mt-6">
              {[
                ['Phone', contact.phone || 'Not provided'],
                ['Email', contact.email || 'Not provided'],
                ['Status', contact.status],
                ['Location', [contact.city, contact.country].filter(Boolean).join(', ') || 'Not provided'],
                ['Owner', contact.owner || 'Unassigned'],
                ['Tags', contact.tags || 'None'],
              ].map(([label, value]) => (
                <div className="rounded-xl bg-slate-50 p-4" key={label}>
                  <p className="text-[10px] uppercase tracking-wider text-slate-400">{label}</p>
                  <p className="text-sm mt-2 break-words">{value}</p>
                </div>
              ))}
            </div>
            <div className="flex flex-wrap gap-3 mt-5">
              {contact.phone && (
                <a className={buttonClass + ' text-cyan-700'} href={'https://wa.me/' + contact.phone.replace(/\D/g, '')} target="_blank" rel="noreferrer">
                  <MessageCircle size={14} />
                  Open WhatsApp
                </a>
              )}
              {contact.email && (
                <a className={buttonClass} href={'mailto:' + contact.email}>
                  <Mail size={14} />
                  Open email
                </a>
              )}
              {contact.source_url && (
                <a className={buttonClass} href={contact.source_url} target="_blank" rel="noreferrer">
                  <ExternalLink size={14} />
                  Source
                </a>
              )}
              <button className={primaryClass} onClick={() => onDeal({ contact_id: id })}>
                <Plus size={14} />
                Add deal
              </button>
              <button className={buttonClass} onClick={() => onTask({ contact_id: id })}>
                <Plus size={14} />
                Add task
              </button>
            </div>
            <p className="text-[10px] text-slate-400 leading-5 mt-4">{contact.evidence} · Opening WhatsApp or email lets you compose a message yourself; no message is sent automatically.</p>
          </>
        ) : (
          deal && (
            <>
              <div className="grid sm:grid-cols-3 gap-4 mt-6">
                {[
                  ['Value', moneyLabel(deal.value_minor, pipeline?.currency)],
                  ['Pipeline', pipeline?.name || deal.pipeline_id],
                  ['Stage', pipeline?.stages.find((s) => s.id === deal.stage_id)?.name || ''],
                  ['Expected close', prettyDate(deal.expected_close)],
                  ['Owner', deal.owner || 'Unassigned'],
                ].map(([label, value]) => (
                  <div className="rounded-xl bg-slate-50 p-4" key={label}>
                    <p className="text-[10px] uppercase text-slate-400">{label}</p>
                    <p className="text-sm mt-2">{value}</p>
                  </div>
                ))}
              </div>
              <button className={buttonClass + ' mt-5'} onClick={() => onTask({ deal_id: id, contact_id: deal.contact_id })}>
                <Plus size={14} />
                Add linked task
              </button>
            </>
          )
        )}
      </article>
      <div className="grid lg:grid-cols-2 gap-5">
        <section className="rounded-2xl border bg-white p-6">
          <h3 className="font-bold">Notes</h3>
          <form onSubmit={saveNote} className="mt-4">
            <textarea
              required
              maxLength={4000}
              aria-label="CRM note"
              placeholder="Add context, conversation notes or the next step…"
              className={inputClass + ' min-h-28'}
              value={body}
              onChange={(e) => setBody(e.target.value)}
            />
            <div className="flex gap-2 mt-3">
              <button className={primaryClass} disabled={busy || !body.trim()}>
                {editing ? 'Save note changes' : 'Add note'}
              </button>
              {editing && (
                <button
                  type="button"
                  className={buttonClass}
                  onClick={() => {
                    setEditing(null);
                    setBody('');
                  }}
                >
                  Cancel edit
                </button>
              )}
            </div>
          </form>
          <div className="space-y-3 mt-6">
            {notes.map((note) => (
              <article className="rounded-xl bg-slate-50 p-4" key={note.id}>
                <p className="text-xs whitespace-pre-wrap leading-6">{note.body}</p>
                <div className="flex justify-between items-center gap-4 mt-3">
                  <time className="text-[10px] text-slate-400">{prettyDate(note.created_at)}</time>
                  <div className="flex gap-3">
                    <button
                      className="text-xs text-cyan-700"
                      onClick={() => {
                        setEditing(note);
                        setBody(note.body);
                      }}
                    >
                      Edit
                    </button>
                    <button
                      className="text-xs text-rose-600"
                      onClick={async () => {
                        if (!confirm('Delete this note?')) return;
                        try {
                          await client('notes/' + note.id, { method: 'DELETE', body: { version: note.version } });
                          if (editing?.id === note.id) {
                            setEditing(null);
                            setBody('');
                          }
                          onChanged('Note deleted.');
                        } catch (e: any) {
                          onError(e.message);
                        }
                      }}
                    >
                      Delete
                    </button>
                  </div>
                </div>
              </article>
            ))}
            {!notes.length && <p className="text-xs text-slate-400">No notes yet.</p>}
          </div>
        </section>
        <div className="space-y-5">
          <section className="rounded-2xl border bg-white p-6">
            <h3 className="font-bold">Linked tasks</h3>
            <div className="mt-4 space-y-3">
              {tasks.map((task) => (
                <div className="flex gap-3 items-start border-b border-slate-100 pb-3" key={task.id}>
                  <button aria-label={(task.status === 'done' ? 'Reopen ' : 'Complete ') + task.title} onClick={() => completeTask(task)} className={task.status === 'done' ? 'text-emerald-500' : 'text-slate-300'}>
                    <CheckCircle2 size={19} />
                  </button>
                  <div>
                    <p className={'text-xs ' + (task.status === 'done' ? 'line-through text-slate-400' : 'font-semibold')}>{task.title}</p>
                    <p className="text-[10px] text-slate-400 mt-1">
                      {prettyDate(task.due_date)} · {task.priority}
                    </p>
                  </div>
                </div>
              ))}
              {!tasks.length && <p className="text-xs text-slate-400">No linked tasks yet.</p>}
            </div>
          </section>
          {contact && (
            <section className="rounded-2xl border bg-white p-6">
              <h3 className="font-bold">Linked deals</h3>
              <div className="mt-4 space-y-3">
                {deals.map((deal) => (
                  <div key={deal.id} className="flex justify-between gap-4 border-b pb-3 border-slate-100">
                    <div>
                      <button className="text-xs text-cyan-700 font-bold" onClick={() => onEdit('deal', deal)}>
                        {deal.title}
                      </button>
                      <p className="text-[10px] text-slate-400 mt-1">{deal.stage_name}</p>
                    </div>
                    <span className="text-xs font-bold">{moneyLabel(deal.value_minor, deal.currency)}</span>
                  </div>
                ))}
                {!deals.length && <p className="text-xs text-slate-400">No deals linked yet.</p>}
              </div>
            </section>
          )}
        </div>
      </div>
    </section>
  );
}
