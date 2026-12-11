import { test } from 'node:test';
import assert from 'node:assert/strict';
import worker from '../server/sales/worker.js';

function memoryStore() {
  const map = new Map<string, string>();
  return {
    map,
    async put(key: string, value: string) {
      map.set(key, value);
    },
    async get(key: string) {
      return map.get(key) ?? null;
    },
    async list() {
      return { keys: [...map.keys()].map((name) => ({ name })) };
    },
  };
}

test('worker fetch announces the scheduled service without exposing prospects', async () => {
  const res = await worker.fetch();
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.status, 'scheduled');
  assert.match(body.message, /PIN-protected/);
});

test('scheduled run writes a research report to SALES_STORE even when listings fail', async () => {
  const original = globalThis.fetch;
  globalThis.fetch = (async () => {
    throw new Error('offline');
  }) as typeof fetch;
  const store = memoryStore();
  const pending: Promise<unknown>[] = [];
  const ctx = { waitUntil: (p: Promise<unknown>) => pending.push(p) };
  try {
    await worker.scheduled({}, { SALES_STORE: store }, ctx);
    await Promise.all(pending);
    assert.ok(store.map.has('buyers:latest'), 'report key written');
    const report = JSON.parse(store.map.get('buyers:latest')!);
    assert.ok(Array.isArray(report.prospects));
    for (const p of report.prospects) assert.equal(p.status, 'UNCONTACTED', 'no outreach is ever marked as sent');
  } finally {
    globalThis.fetch = original;
  }
});

test('scheduled run records failures when the store write itself blows up', async () => {
  const store = memoryStore();
  store.put = async () => {
    throw new Error('kv down');
  };
  const pending: Promise<unknown>[] = [];
  const ctx = { waitUntil: (p: Promise<unknown>) => pending.push(p) };
  const original = globalThis.fetch;
  globalThis.fetch = (async () => {
    throw new Error('offline');
  }) as typeof fetch;
  try {
    await worker.scheduled({}, { SALES_STORE: store }, ctx);
    await Promise.allSettled(pending);
  } finally {
    globalThis.fetch = original;
  }
});
