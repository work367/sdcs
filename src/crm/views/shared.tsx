import React from 'react';
import { Inbox } from 'lucide-react';
import { buttonClass } from '../client';
export const box = 'bg-white border border-slate-200 rounded-2xl';

export function Empty({ title, description, action }: { title: string; description: string; action?: React.ReactNode }) {
  return (
    <div className="text-center p-10 sm:p-14">
      <Inbox size={30} className="mx-auto text-cyan-300 mb-4" />
      <h3 className="font-bold text-base">{title}</h3>
      <p className="text-xs text-slate-400 mt-2 leading-6 max-w-md mx-auto">{description}</p>
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

export function Pager({ page, total, limit, onPage }: { page: number; total: number; limit: number; onPage: (n: number) => void }) {
  return (
    <div className="flex justify-between items-center gap-3 p-4 border-t border-slate-100 text-[10px] text-slate-400">
      <span>
        {total} records · Page {page}/{Math.max(1, Math.ceil(total / limit))}
      </span>
      <div className="flex gap-2">
        <button disabled={page === 1} className={buttonClass + ' !py-1.5'} onClick={() => onPage(page - 1)}>
          Previous
        </button>
        <button disabled={page * limit >= total} className={buttonClass + ' !py-1.5'} onClick={() => onPage(page + 1)}>
          Next
        </button>
      </div>
    </div>
  );
}
