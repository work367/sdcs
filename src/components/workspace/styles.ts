export const field = 'w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-800 outline-none focus:border-cyan-500 focus:ring-2 focus:ring-cyan-100';
export const button = 'inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-xs font-bold transition disabled:opacity-40 disabled:cursor-not-allowed';
export const primary = button + ' bg-cyan-500 text-slate-950 hover:bg-cyan-400';
export const secondary = button + ' border border-slate-200 bg-white text-slate-600 hover:bg-slate-50';

/** A lead stored on this device and queued for WhatsApp messaging. */
export type WhatsAppLead = {
  number: string; // E.164, the IndexedDB key
  name: string;
  category: string;
  address: string;
  email: string;
  sourceUrl: string;
  addedAt: string;
  sendStatus: 'pending' | 'sent' | 'failed';
  sendError?: string;
  sentAt?: string;
};

export type Log = { level: string; message: string };
