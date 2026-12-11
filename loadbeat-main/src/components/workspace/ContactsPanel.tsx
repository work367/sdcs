import { MessageCircle, Trash2 } from 'lucide-react';
import { field, secondary, type Contact } from './styles';

type Props = {
  contacts: Contact[];
  query: string;
  setQuery: (value: string) => void;
  kind: string;
  setKind: (value: string) => void;
  evidence: string;
  setEvidence: (value: string) => void;
  visible: Contact[];
  pageRows: Contact[];
  page: number;
  pageCount: number;
  setPage: (next: number) => void;
  hasWassengerKey: boolean;
  verifyBusy: boolean;
  verify: (contact: Contact) => void;
  saveToCRM: (contact: Contact) => void;
  crmSaving: string;
  deleteContact: (number: string) => void;
  clearContacts: () => void;
  loadSample: () => void;
};

const FILTER_RESET: [string, [string, string][]][] = [
  [
    'kind',
    [
      ['all', 'All labels'],
      ['business', 'Business'],
      ['personal', 'Personal'],
      ['unspecified', 'Unspecified'],
    ],
  ],
  [
    'evidence',
    [
      ['all', 'All evidence'],
      ['public', 'Public WhatsApp'],
      ['imported', 'Imported'],
      ['verified', 'API verified'],
    ],
  ],
];

export function ContactsPanel(props: Props) {
  const { contacts, visible, pageRows, page, pageCount } = props;
  // Page reset on filter changes is owned by the parent shell.

  return (
    <section className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
      <div className="p-4 flex flex-wrap gap-3">
        <input aria-label="Search contacts" placeholder="Search number, name or source" className={field + ' flex-1 min-w-[200px]'} value={props.query} onChange={(e) => props.setQuery(e.target.value)} />
        {FILTER_RESET.map(([name, options]) => (
          <select
            key={name}
            aria-label={name === 'kind' ? 'Contact kind' : 'Evidence filter'}
            className={field + ' !w-auto'}
            value={(props as any)[name]}
            onChange={(e) => ((props as any)['set' + name[0].toUpperCase() + name.slice(1)] as (v: string) => void)(e.target.value)}
          >
            {options.map(([value, label]) => (
              <option value={value} key={value}>
                {label}
              </option>
            ))}
          </select>
        ))}
        <button
          className={secondary}
          disabled={!contacts.length}
          onClick={() => {
            if (confirm('Clear all WhatsApp contacts saved on this device?')) props.clearContacts();
          }}
        >
          <Trash2 size={14} />
          Clear
        </button>
        <button className={secondary} onClick={props.loadSample}>
          Load live sample
        </button>
      </div>
      <div className="overflow-auto">
        <table className="w-full text-left text-xs">
          <thead className="bg-slate-50 text-[10px] uppercase text-slate-500">
            <tr>
              {['WhatsApp number', 'Name & location', 'Evidence', 'Source', 'Actions'].map((t) => (
                <th className="px-5 py-3 whitespace-nowrap" key={t}>
                  {t}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {pageRows.map((c) => (
              <tr key={c.number} className="border-t border-slate-100">
                <td className="px-5 py-4 font-mono font-semibold whitespace-nowrap">
                  <a className="text-cyan-700" href={'https://wa.me/' + c.number.slice(1)} target="_blank" rel="noreferrer">
                    {c.number} ↗
                  </a>
                  <span className="block text-[10px] text-slate-400 font-sans mt-1">{c.kind}</span>
                </td>
                <td className="px-5 py-4">
                  <strong className="font-semibold">{c.name}</strong>
                  <span className="block text-[10px] text-slate-400 mt-1">{[c.city, c.country].filter(Boolean).join(', ')}</span>
                </td>
                <td className="px-5 py-4">
                  <span className={'text-[10px] rounded-md px-2 py-1 ' + (c.verification?.exists ? 'bg-emerald-50 text-emerald-700' : 'bg-cyan-50 text-cyan-700')}>
                    {c.verification?.exists === true ? 'Wassenger verified' : c.verification?.exists === false ? 'Not on WhatsApp' : c.status === 'PUBLIC_WHATSAPP' ? 'Public evidence' : 'User import'}
                  </span>
                  <details className="mt-2 text-[10px] text-slate-400">
                    <summary>Evidence details</summary>
                    {c.evidence.map((e, i) => (
                      <p className="mt-1 max-w-xs" key={i}>
                        {e}
                      </p>
                    ))}
                    {c.verification && <p>Checked: {new Date(c.verification.checkedAt).toLocaleString()}</p>}
                  </details>
                </td>
                <td className="px-5 py-4">
                  <span className="text-[10px] text-slate-500">{c.sourceNames.join(' + ')}</span>
                  {c.sources.map((s, i) => (
                    <div key={i}>
                      {/^https?:\/\//.test(s) ? (
                        <a className="text-[10px] text-cyan-700 break-all" href={s} target="_blank" rel="noreferrer">
                          {new URL(s).hostname} ↗
                        </a>
                      ) : (
                        <span className="text-[10px] text-slate-400">{s}</span>
                      )}
                    </div>
                  ))}
                </td>
                <td className="px-5 py-4">
                  <button disabled={!props.hasWassengerKey || props.verifyBusy} onClick={() => props.verify(c)} className={secondary + ' !px-2 !py-1.5'} title="Uses your Wassenger validation quota">
                    Verify
                  </button>
                  <button disabled={props.crmSaving === c.number} className={secondary + ' !px-2 !py-1.5 ml-2'} onClick={() => props.saveToCRM(c)}>
                    {props.crmSaving === c.number ? 'Saving…' : 'Add to CRM'}
                  </button>
                  <button aria-label={'Remove ' + c.number} className="ml-3 text-slate-400" onClick={() => props.deleteContact(c.number)}>
                    ×
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {!visible.length && (
          <div className="p-16 text-center">
            <MessageCircle className="mx-auto text-cyan-300 mb-4" size={35} />
            <h3 className="font-bold">No WhatsApp contacts yet</h3>
            <p className="text-xs text-slate-400 mt-2">Run a campaign, connect Wassenger, or import a contact export.</p>
          </div>
        )}
      </div>
      <div className="px-5 py-3 text-[10px] text-slate-400 border-t border-slate-100">
        <button className="mr-3 disabled:opacity-30" disabled={page === 0} onClick={() => props.setPage(page - 1)}>
          ← Previous
        </button>
        Page {page + 1}/{pageCount}
        <button className="ml-3 mr-5 disabled:opacity-30" disabled={page + 1 >= pageCount} onClick={() => props.setPage(page + 1)}>
          Next →
        </button>
        {visible.length} of {contacts.length} unique numbers · Saved on this device · API keys are not saved
      </div>
    </section>
  );
}
