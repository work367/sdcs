import { useEffect, useState } from 'react';
import { GripVertical, Pencil, Plus, Trash2 } from 'lucide-react';
import type { Client, Deal, List, Pipeline } from '../client';
import { inputClass, buttonClass, moneyLabel, prettyDate, primaryClass } from '../client';
import { box, Empty, Pager } from './shared';

export function PipelineView({
  client,
  pipelines,
  revision,
  onOpen,
  onNew,
  onPipeline,
  onError,
  onChanged,
}: {
  client: Client;
  pipelines: Pipeline[];
  revision: number;
  onOpen: (id: string) => void;
  onNew: (pipeline: Pipeline) => void;
  onPipeline: (pipeline?: Pipeline) => void;
  onError: (s: string) => void;
  onChanged: (s: string) => void;
}) {
  const [pipelineId, setPipelineId] = useState(''),
    [page, setPage] = useState(1),
    [data, setData] = useState<List<Deal>>({ items: [], total: 0, page: 1, limit: 100 }),
    [loading, setLoading] = useState(true),
    [saving, setSaving] = useState(false),
    [error, setError] = useState('');
  const pipeline = pipelines.find((p) => p.id === pipelineId) || pipelines[0];
  useEffect(() => {
    if (!pipeline) return;
    const controller = new AbortController();
    client<List<Deal>>('deals?' + new URLSearchParams({ pipeline_id: pipeline.id, page: String(page), limit: '100' }), { signal: controller.signal })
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
  }, [client, pipeline, revision, page]);
  const move = async (deal: Deal, stageId: string) => {
    if (saving || deal.stage_id === stageId) return;
    setSaving(true);
    try {
      await client('deals/' + deal.id, { method: 'PATCH', body: { version: deal.version, stage_id: stageId } });
      onChanged('Deal stage updated.');
    } catch (e: any) {
      onError(e.message);
    } finally {
      setSaving(false);
    }
  };
  if (!pipeline)
    return (
      <div className={box}>
        <Empty
          title="No pipeline available"
          description="Create a pipeline to start tracking deals."
          action={
            <button className={primaryClass} onClick={() => onPipeline()}>
              Create pipeline
            </button>
          }
        />
      </div>
    );
  return (
    <section className="space-y-4">
      <div className={box + ' p-5 flex flex-wrap items-center gap-3'}>
        <label className="text-xs font-semibold">
          Pipeline
          <select
            className={inputClass + ' !mt-1'}
            value={pipeline.id}
            onChange={(e) => {
              setPipelineId(e.target.value);
              setPage(1);
            }}
          >
            {pipelines.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} · {p.currency}
              </option>
            ))}
          </select>
        </label>
        <div className="flex flex-wrap gap-2 ml-auto">
          <button className={buttonClass} onClick={() => onPipeline()}>
            New pipeline
          </button>
          <button className={buttonClass} onClick={() => onPipeline(pipeline)}>
            <Pencil size={14} />
            Edit pipeline
          </button>
          <button
            className={buttonClass}
            disabled={pipelines.length < 2 || saving}
            aria-label="Delete empty pipeline"
            onClick={async () => {
              if (!confirm('Delete this empty pipeline? Pipelines containing deals cannot be removed.')) return;
              try {
                await client('pipelines/' + pipeline.id, { method: 'DELETE', body: {} });
                setPipelineId('');
                setPage(1);
                onChanged('Pipeline deleted.');
              } catch (e: any) {
                onError(e.message);
              }
            }}
          >
            <Trash2 size={14} />
          </button>
          <button className={primaryClass} onClick={() => onNew(pipeline)}>
            <Plus size={14} />
            New deal
          </button>
        </div>
      </div>
      <p className="text-[10px] text-slate-400">
        Drag a deal to another stage or use its stage selector. {data.total} deals · {pipeline.currency} · Stage totals below refer to the displayed page.
      </p>
      {error && (
        <p role="alert" className="text-sm text-rose-700">
          {error}
        </p>
      )}
      {loading ? (
        <p role="status" className="text-center p-10 text-sm text-slate-400">
          Loading pipeline…
        </p>
      ) : (
        <div className="flex gap-3 overflow-x-auto pb-3" aria-label="Deal pipeline board">
          {pipeline.stages.map((stage) => {
            const cards = data.items.filter((d) => d.stage_id === stage.id);
            return (
              <section
                key={stage.id}
                className="min-w-[245px] flex-1 bg-slate-100 rounded-2xl border border-slate-200 p-3"
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  const deal = data.items.find((d) => d.id === e.dataTransfer.getData('text/plain'));
                  if (deal) void move(deal, stage.id);
                }}
              >
                <div className="flex justify-between gap-3 p-2">
                  <h3 className="font-bold text-xs flex gap-2 items-center">
                    <span className={'rounded-full w-2 h-2 mt-1 ' + (stage.status === 'won' ? 'bg-emerald-500' : stage.status === 'lost' ? 'bg-rose-400' : 'bg-cyan-500')} />
                    {stage.name}
                  </h3>
                  <span className="text-[10px] text-slate-400">{cards.length}</span>
                </div>
                <p className="px-2 text-[10px] text-slate-400 mb-4">
                  {moneyLabel(
                    cards.reduce((sum, d) => sum + d.value_minor, 0),
                    pipeline.currency
                  )}{' '}
                  · {stage.probability}% probability
                </p>
                <div className="space-y-3 min-h-[200px]">
                  {cards.map((deal) => (
                    <article draggable={!saving} onDragStart={(e) => e.dataTransfer.setData('text/plain', deal.id)} key={deal.id} className="rounded-xl bg-white shadow-sm border border-slate-200 p-4">
                      <div className="flex items-start justify-between gap-2">
                        <button className="font-bold text-xs text-left leading-5 hover:text-cyan-700" onClick={() => onOpen(deal.id)}>
                          {deal.title}
                        </button>
                        <GripVertical size={14} className="shrink-0 text-slate-300" />
                      </div>
                      <p className="text-[10px] text-slate-400 mt-2">{deal.contact_name || 'No contact linked'}</p>
                      <strong className="text-sm block mt-4">{moneyLabel(deal.value_minor, pipeline.currency)}</strong>
                      <p className="text-[10px] text-slate-400 mt-2">{prettyDate(deal.expected_close)}</p>
                      <select aria-label={'Stage for ' + deal.title} disabled={saving} className={inputClass + ' !text-[10px] !px-2 !py-2 !mt-4'} value={deal.stage_id} onChange={(e) => move(deal, e.target.value)}>
                        {pipeline.stages.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.name}
                          </option>
                        ))}
                      </select>
                    </article>
                  ))}
                  {!cards.length && <p className="text-center text-[10px] text-slate-400 py-8">Drop a deal here</p>}
                </div>
              </section>
            );
          })}
        </div>
      )}
      <div className={box}>
        <Pager page={page} total={data.total} limit={data.limit} onPage={setPage} />
      </div>
    </section>
  );
}
