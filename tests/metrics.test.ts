import { test } from 'node:test';
import assert from 'node:assert/strict';
import { inc, recordRequest, recordRateLimit, recordError, renderMetrics, resetMetrics } from '../server/metrics.js';

test('metrics registry renders Prometheus text with counters and uptime', () => {
  resetMetrics();
  inc('demo_total', 'Demo counter.', { route: '/a' }, 2);
  inc('demo_total', 'Demo counter.', { route: '/a' });
  recordRequest('/api/whatsapp/discover', 200, 12);
  recordRateLimit('scan');
  recordError('TypeError');
  const text = renderMetrics();
  assert.match(text, /# HELP leadpulse_up /);
  assert.match(text, /leadpulse_uptime_seconds \d+/);
  assert.match(text, /demo_total\{route="\/a"\} 3/);
  assert.match(text, /leadpulse_http_requests_total\{route="\/api\/whatsapp\/discover",status="200"\} 1/);
  assert.match(text, /leadpulse_rate_limited_total\{scope="scan"\} 1/);
  assert.match(text, /leadpulse_errors_total\{kind="TypeError"\} 1/);
  assert.ok(text.endsWith('\n'));
});

test('request metrics collapse ids so the label space stays bounded', () => {
  resetMetrics();
  recordRequest('/api/scan/123e4567-e89b-12d3-a456-426614174000', 200, 1);
  recordRequest('/api/scan/999', 404, 1);
  const text = renderMetrics();
  assert.match(text, /route="\/api\/scan\/:uuid"/);
  assert.match(text, /route="\/api\/scan\/:n"/);
  assert.doesNotMatch(text, /123e4567/);
});

test('label values are escaped for the exposition format', () => {
  resetMetrics();
  inc('esc_total', 'Escaping.', { note: 'a"b\\c\nd' });
  const text = renderMetrics();
  assert.match(text, /note="a\\"b\\\\c\\nd"/);
});
