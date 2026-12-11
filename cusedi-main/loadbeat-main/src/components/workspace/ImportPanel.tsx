import { useState } from 'react';
import { ArrowRight, Upload } from 'lucide-react';
import { importWhatsApp } from '../../../server/engine/whatsappImport';
import { field, primary, secondary, type Contact } from './styles';

type Props = {
  add: (incoming: Contact[]) => { duplicates: number };
  setStatus: (message: string) => void;
  country: string;
  setCountry: (value: string) => void;
  onImported: () => void;
};

/** Imports device CSVs, chat exports and pasted WhatsApp links entirely client-side. */
export function ImportPanel(props: Props) {
  const [importText, setImportText] = useState('');
  const [importFormat, setImportFormat] = useState('csv');
  const [importName, setImportName] = useState('User import');
  const [importKind, setImportKind] = useState<'business' | 'personal' | 'unspecified'>('unspecified');

  return (
    <section className="bg-white rounded-2xl border border-slate-200 p-6 max-w-4xl">
      <h2 className="font-bold mb-2">Import existing WhatsApp data</h2>
      <p className="text-xs text-slate-500 leading-6 mb-5">
        Read your own contacts CSV, copied WhatsApp text, or Android/iOS chat exports. Numeric senders are extracted; names and hidden WhatsApp IDs are never turned into guessed numbers.
      </p>
      <div className="grid sm:grid-cols-3 gap-4 mb-4">
        <label className="text-xs font-semibold">
          Format
          <select className={field + ' mt-2'} value={importFormat} onChange={(e) => setImportFormat(e.target.value)}>
            <option value="csv">Contacts CSV / group CSV</option>
            <option value="chat">WhatsApp chat export (.txt)</option>
            <option value="text">Text / HTML with WhatsApp links</option>
          </select>
        </label>
        <label className="text-xs font-semibold">
          Country for local numbers
          <input className={field + ' mt-2'} value={props.country} placeholder="Optional for +numbers" onChange={(e) => props.setCountry(e.target.value)} />
        </label>
        <label className="text-xs font-semibold">
          Contact label
          <select className={field + ' mt-2'} value={importKind} onChange={(e) => setImportKind(e.target.value as any)}>
            <option value="unspecified">Unspecified</option>
            <option value="business">Business</option>
            <option value="personal">Personal</option>
          </select>
        </label>
      </div>
      <textarea
        aria-label="Import data"
        className={field + ' min-h-52 font-mono text-xs'}
        value={importText}
        onChange={(e) => setImportText(e.target.value)}
        placeholder={importFormat === 'csv' ? 'num,name\n+12025550108,Example Contact' : importFormat === 'chat' ? '[21/10/2026, 10:30:00] +1 202 555 0108: Hello' : 'WhatsApp: +1 202 555 0108'}
      />
      <div className="flex flex-wrap gap-3 mt-4">
        <label className={secondary + ' cursor-pointer'}>
          <Upload size={14} />
          Load file
          <input
            type="file"
            className="hidden"
            accept=".csv,.txt,.html,.htm,.md"
            onChange={async (e) => {
              const file = e.target.files?.[0];
              if (!file) return;
              if (file.size > 5000000) {
                props.setStatus('Choose a file smaller than 5 MB.');
                return;
              }
              setImportText(await file.text());
              setImportName(file.name);
            }}
          />
        </label>
        <button
          className={primary}
          disabled={!importText.trim()}
          onClick={() => {
            try {
              const result = importWhatsApp(importText, { country: props.country, source: importName, kind: importKind, format: importFormat });
              const merged = props.add(result);
              props.setStatus(`${result.length - merged.duplicates} new WhatsApp contacts imported; ${merged.duplicates} duplicates merged.`);
              props.onImported();
            } catch (e: any) {
              props.setStatus(e.message);
            }
          }}
        >
          Extract & import <ArrowRight size={14} />
        </button>
      </div>
      <p className="mt-4 text-[10px] text-slate-400">Imports are processed on this device. Supports the num/name CSV layout used by the group-export projects you shared.</p>
    </section>
  );
}
