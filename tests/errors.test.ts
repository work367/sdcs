import { test } from 'node:test';
import assert from 'node:assert/strict';
import { reportError } from '../server/errors.js';
import { renderMetrics, resetMetrics } from '../server/metrics.js';

function stubFetch(impl: (url: any, init?: any) => Promise<Response>) {
  const original = globalThis.fetch;
  const calls: { url: string; init?: any }[] = [];
  globalThis.fetch = (async (url: any, init?: any) => {
    calls.push({ url: String(url), init });
    return impl(url, init);
  }) as typeof fetch;
  return { calls, restore: () => (globalThis.fetch = original) };
}

test('reportError logs structured fields and records a metric', () => {
  resetMetrics();
  const logged: any[] = [];
  reportError(new TypeError('boom'), { path: '/api/x' }, {}, (fields, msg) => logged.push({ fields, msg }));
  assert.equal(logged.length, 1);
  assert.equal(logged[0].fields.err, 'boom');
  assert.equal(logged[0].fields.kind, 'TypeError');
  assert.equal(logged[0].fields.path, '/api/x');
  assert.match(renderMetrics(), /leadpulse_errors_total\{kind="TypeError"\} 1/);
});

test('reportError forwards to ERROR_WEBHOOK_URL when configured', async () => {
  const stub = stubFetch(async () => new Response('ok', { status: 200 }));
  try {
    reportError(new Error('webhook me'), { path: '/api/y' }, { ERROR_WEBHOOK_URL: 'https://tracker.example.com/intake' });
    await new Promise((r) => setTimeout(r, 50));
    assert.equal(stub.calls.length, 1);
    assert.equal(stub.calls[0].url, 'https://tracker.example.com/intake');
    const body = JSON.parse(stub.calls[0].init.body);
    assert.equal(body.message, 'webhook me');
    assert.equal(body.context.path, '/api/y');
  } finally {
    stub.restore();
  }
});

test('reportError never throws when the webhook fails', async () => {
  const stub = stubFetch(async () => {
    throw new Error('network down');
  });
  try {
    reportError('plain string error', {}, { ERROR_WEBHOOK_URL: 'https://tracker.example.com/x' }, () => {});
    reportError(new Error('x'), {}, { ERROR_WEBHOOK_URL: 'not a url' }, () => {});
    await new Promise((r) => setTimeout(r, 50));
  } finally {
    stub.restore();
  }
});
