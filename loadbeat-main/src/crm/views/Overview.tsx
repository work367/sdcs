import { ArrowRight, Plus } from 'lucide-react';
import type { Dashboard } from '../client';
import { buttonClass, moneyLabel, primaryClass } from '../client';
import { box } from './shared';

export function Overview({ data, onNewContact, onNewDeal, onTasks }: { data: Dashboard | null; onNewContact: () => void; onNewDeal: () => void; onTasks: () => void }) {
  if (!data) return <div className={box + ' p-12 text-center text-sm text-slate-400'}>Loading workspace…</div>;
  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 xl:grid-cols-4 gap-3">
        {[
          [data.contacts.total || 0, 'CRM contacts', 'Stored in your shared database'],
          [data.deals.open || 0, 'Open deals', 'Across all pipelines'],
          [data.tasks.open || 0, 'Open tasks', `${data.tasks.overdue || 0} overdue`],
          [data.deals.won || 0, 'Won deals', `${data.deals.lost || 0} lost deals`],
        ].map(([value, label, subtitle]) => (
          <div key={label} className={box + ' p-5'}>
            <p className="text-[10px] text-slate-400 uppercase tracking-wider">{label}</p>
            <strong className="text-3xl font-extrabold block mt-3">{value}</strong>
            <p className="text-[10px] text-slate-400 mt-2">{subtitle}</p>
          </div>
        ))}
      </div>
      <div className="grid lg:grid-cols-[1fr_1.2fr] gap-5">
        <section className={box + ' p-6'}>
          <div className="flex justify-between gap-3">
            <h3 className="font-bold">Pipeline value</h3>
            <button className="text-xs text-cyan-700 font-bold" onClick={onNewDeal}>
              Add deal →
            </button>
          </div>
          <p className="text-xs text-slate-400 leading-6 mt-2">Open value and weighted forecast, grouped by currency. Stage probabilities inform the forecast; they do not guarantee revenue.</p>
          <div className="mt-5 space-y-4">
            {data.pipelineValues.map((value) => (
              <div key={value.currency} className="rounded-xl bg-slate-50 p-5">
                <div className="flex justify-between gap-3">
                  <span className="text-xs text-slate-400">{value.currency}</span>
                  <strong className="text-lg">{moneyLabel(value.value_minor, value.currency)}</strong>
                </div>
                <p className="text-[10px] text-slate-400 text-right mt-2">Weighted: {moneyLabel(value.weighted_minor, value.currency)}</p>
              </div>
            ))}
            {!data.pipelineValues.length && <p className="text-sm text-slate-400 py-8">No open deal value yet.</p>}
          </div>
          <div className="flex flex-wrap gap-2 mt-6">
            <button className={primaryClass} onClick={onNewContact}>
              <Plus size={14} />
              Create contact
            </button>
            <button className={buttonClass} onClick={onTasks}>
              Review tasks <ArrowRight size={14} />
            </button>
          </div>
        </section>
        <section className={box + ' p-6'}>
          <h3 className="font-bold">Recent activity</h3>
          <div className="mt-5 space-y-4">
            {data.activity.map((event) => (
              <div key={event.id} className="flex gap-3">
                <div className="w-2 h-2 bg-cyan-400 rounded-full mt-1.5 shrink-0" />
                <div>
                  <p className="text-xs leading-6">{event.summary}</p>
                  <time className="text-[10px] text-slate-400">{new Date(event.created_at).toLocaleString()}</time>
                </div>
              </div>
            ))}
            {!data.activity.length && <p className="text-sm text-slate-400 py-8">Activity appears here when you create or update CRM records.</p>}
          </div>
        </section>
      </div>
    </div>
  );
}
