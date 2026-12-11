import { useCallback, useEffect, useMemo, useState } from 'react';
import { LayoutDashboard, Users, Kanban, CheckSquare, History, Plus, Upload, RefreshCw, X } from 'lucide-react';
import { crmClient, buttonClass, primaryClass } from './client';
import type { CRMContact, Deal, Task, Pipeline, Dashboard } from './client';
import { Modal, ContactForm, DealForm, TaskForm, PipelineForm } from './Forms';
import { Overview } from './views/Overview';
import { ContactsView } from './views/ContactsView';
import { PipelineView } from './views/PipelineView';
import { TasksView } from './views/TasksView';
import { ActivityView } from './views/ActivityView';
import { RecordPanel } from './RecordPanel';
import { ImportContacts } from './ImportContacts';
type View = 'overview' | 'contacts' | 'pipeline' | 'tasks' | 'activity';
type Dialog = { type: 'contact'; record?: Partial<CRMContact> } | { type: 'deal'; record?: Partial<Deal> } | { type: 'task'; record?: Partial<Task> } | { type: 'pipeline'; record?: Pipeline } | { type: 'import' };
type Detail = { kind: 'contact' | 'deal'; id: string } | null;
function route() {
  const parts = location.hash.split('/').slice(1);
  if ((parts[0] === 'contact' || parts[0] === 'deal') && parts[1]) return { view: (parts[0] === 'contact' ? 'contacts' : 'pipeline') as View, detail: { kind: parts[0], id: parts[1] } as Detail };
  return { view: (['contacts', 'pipeline', 'tasks', 'activity'].includes(parts[0]) ? parts[0] : 'overview') as View, detail: null };
}
export function CRMWorkspace({ onLock, discoveredContacts }: { onLock: () => void; discoveredContacts: any[] }) {
  const client = useMemo(() => crmClient(onLock), [onLock]);
  const initial = route();
  const [view, setView] = useState<View>(initial.view),
    [detail, setDetail] = useState<Detail>(initial.detail),
    [dialog, setDialog] = useState<Dialog | null>(null),
    [revision, setRevision] = useState(0),
    [dashboard, setDashboard] = useState<Dashboard | null>(null),
    [pipelines, setPipelines] = useState<Pipeline[]>([]),
    [currencies, setCurrencies] = useState<string[]>(['USD']),
    [pipelineFocus, setPipelineFocus] = useState(''),
    [notice, setNotice] = useState<{ text: string; error?: boolean } | null>(null),
    [refreshing, setRefreshing] = useState(true);
  const closeDialog = useCallback(() => {
      setDialog(null);
      setRevision((n) => n + 1);
    }, []),
    fail = useCallback((text: string) => setNotice({ text, error: true }), []),
    changed = useCallback((text: string) => {
      setNotice({ text });
      setRevision((n) => n + 1);
    }, []);
  useEffect(() => {
    const changed = () => {
      const next = route();
      setView(next.view);
      setDetail(next.detail);
    };
    window.addEventListener('hashchange', changed);
    return () => window.removeEventListener('hashchange', changed);
  }, []);
  useEffect(() => {
    const controller = new AbortController();
    Promise.all([client<Dashboard>('dashboard', { signal: controller.signal }), client<{ items: Pipeline[]; currencies: string[] }>('pipelines', { signal: controller.signal })])
      .then(([dashboard, pipelines]) => {
        setDashboard(dashboard);
        setPipelines(pipelines.items);
        setCurrencies(pipelines.currencies);
      })
      .catch((e) => {
        if (e.name !== 'AbortError') fail(e.message);
      })
      .finally(() => {
        if (!controller.signal.aborted) setRefreshing(false);
      });
    return () => controller.abort();
  }, [client, revision, fail]);
  const go = (view: View) => {
    window.history.replaceState(null, '', '#crm/' + view);
    setView(view);
    setDetail(null);
  };
  const open = (kind: 'contact' | 'deal', id: string) => {
    window.history.replaceState(null, '', '#crm/' + kind + '/' + id);
    setDetail({ kind, id });
    setView(kind === 'contact' ? 'contacts' : 'pipeline');
  };
  const edit = (kind: 'contact' | 'deal', record: any) => setDialog(kind === 'contact' ? { type: 'contact', record } : { type: 'deal', record });
  const saved = (kind: Dialog['type'], record: any) => {
    closeDialog();
    changed(kind.charAt(0).toUpperCase() + kind.slice(1) + ' saved.');
    if (kind === 'contact') open('contact', record.id);
    if (kind === 'deal') open('deal', record.id);
    if (kind === 'task') go('tasks');
    if (kind === 'pipeline') {
      setPipelineFocus(record.id);
      go('pipeline');
    }
  };
  const tabs: [View, string, typeof Users][] = [
    ['overview', 'Overview', LayoutDashboard],
    ['contacts', 'Contacts', Users],
    ['pipeline', 'Deal pipelines', Kanban],
    ['tasks', 'Tasks', CheckSquare],
    ['activity', 'Activity', History],
  ];
  return (
    <section className="space-y-5">
      <div className="rounded-2xl bg-slate-950 text-white p-6 sm:p-8">
        <div className="flex flex-wrap justify-between gap-5">
          <div>
            <p className="text-cyan-400 text-[10px] uppercase tracking-[.25em] font-bold">LeadPulse21 CRM</p>
            <h2 className="font-extrabold text-2xl sm:text-3xl tracking-tight mt-3">Turn contacts into relationships.</h2>
            <p className="text-xs sm:text-sm text-slate-400 leading-6 mt-3 max-w-2xl">
              Manage contacts, deals, follow-ups and notes in one shared workspace. Records are saved in your CRM database and available after signing in on another device.
            </p>
          </div>
          <div className="flex flex-wrap gap-2 self-start">
            <button className={buttonClass + ' !bg-slate-900 !border-slate-700 !text-slate-300'} disabled={refreshing} onClick={() => setRevision((n) => n + 1)} aria-label="Refresh CRM">
              <RefreshCw size={14} className={refreshing ? 'animate-spin' : ''} />
            </button>
            <button className={buttonClass + ' !bg-slate-900 !border-slate-700 !text-slate-300'} onClick={() => setDialog({ type: 'import' })}>
              <Upload size={14} />
              Import leads
            </button>
            <button className={primaryClass} onClick={() => setDialog({ type: 'contact' })}>
              <Plus size={14} />
              New contact
            </button>
          </div>
        </div>
        <div className="flex gap-2 overflow-auto mt-7 -mb-1">
          {tabs.map(([id, label, Icon]) => (
            <button
              key={id}
              onClick={() => go(id)}
              className={'flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-bold whitespace-nowrap ' + (view === id ? 'bg-cyan-500 text-slate-950' : 'text-slate-400 hover:bg-slate-900')}
            >
              <Icon size={14} />
              {label}
            </button>
          ))}
        </div>
      </div>
      {notice && (
        <div
          role={notice.error ? 'alert' : 'status'}
          className={'flex justify-between gap-4 rounded-xl border p-4 text-sm ' + (notice.error ? 'border-rose-200 bg-rose-50 text-rose-800' : 'border-cyan-200 bg-cyan-50 text-cyan-900')}
        >
          <span>{notice.text}</span>
          <button aria-label="Dismiss CRM notice" onClick={() => setNotice(null)}>
            <X size={16} />
          </button>
        </div>
      )}
      {detail ? (
        <RecordPanel
          client={client}
          kind={detail.kind}
          id={detail.id}
          revision={revision}
          pipelines={pipelines}
          onBack={() => go(detail.kind === 'contact' ? 'contacts' : 'pipeline')}
          onEdit={edit}
          onTask={(record) => setDialog({ type: 'task', record })}
          onDeal={(record) => setDialog({ type: 'deal', record })}
          onChanged={changed}
          onError={fail}
        />
      ) : view === 'overview' ? (
        <Overview data={dashboard} onNewContact={() => setDialog({ type: 'contact' })} onNewDeal={() => setDialog({ type: 'deal' })} onTasks={() => go('tasks')} />
      ) : view === 'contacts' ? (
        <ContactsView client={client} revision={revision} onOpen={(id) => open('contact', id)} onNew={() => setDialog({ type: 'contact' })} onImport={() => setDialog({ type: 'import' })} onError={fail} />
      ) : view === 'pipeline' ? (
        <div key={pipelineFocus}>
          <PipelineView
            client={client}
            revision={revision}
            pipelines={pipelineFocus ? [...pipelines].sort((a, b) => Number(b.id === pipelineFocus) - Number(a.id === pipelineFocus)) : pipelines}
            onOpen={(id) => open('deal', id)}
            onNew={(pipeline) => setDialog({ type: 'deal', record: { pipeline_id: pipeline.id, stage_id: pipeline.stages[0].id } })}
            onPipeline={(record) => setDialog({ type: 'pipeline', record })}
            onError={fail}
            onChanged={changed}
          />
        </div>
      ) : view === 'tasks' ? (
        <TasksView client={client} revision={revision} onNew={() => setDialog({ type: 'task' })} onEdit={(record) => setDialog({ type: 'task', record })} onChanged={changed} onError={fail} />
      ) : (
        <ActivityView client={client} revision={revision} />
      )}
      <footer className="text-[10px] text-slate-400 flex flex-wrap justify-between gap-3">
        <span>Shared PIN access · Owner labels organize records; individual user roles are not configured.</span>
        <span>CRM records are separate from your device’s WhatsApp discovery list.</span>
      </footer>
      {dialog && (
        <Modal
          title={
            dialog.type === 'import'
              ? 'Import contacts into CRM'
              : (dialog.type === 'contact' ? dialog.record?.id : dialog.type === 'deal' ? dialog.record?.id : dialog.type === 'task' ? dialog.record?.id : dialog.record?.id)
                ? 'Edit ' + dialog.type
                : 'New ' + dialog.type
          }
          onClose={closeDialog}
        >
          {dialog.type === 'contact' ? (
            <ContactForm client={client} initial={dialog.record} onSaved={(record) => saved('contact', record)} />
          ) : dialog.type === 'deal' ? (
            <DealForm client={client} initial={dialog.record} pipelines={pipelines} onSaved={(record) => saved('deal', record)} />
          ) : dialog.type === 'task' ? (
            <TaskForm client={client} initial={dialog.record} onSaved={(record) => saved('task', record)} />
          ) : dialog.type === 'pipeline' ? (
            <PipelineForm client={client} initial={dialog.record} currencies={currencies} onSaved={(record) => saved('pipeline', record)} />
          ) : (
            <ImportContacts
              client={client}
              discovered={discoveredContacts}
              onSaved={(message) => {
                closeDialog();
                changed(message);
                go('contacts');
              }}
            />
          )}
        </Modal>
      )}
    </section>
  );
}
