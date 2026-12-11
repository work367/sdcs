// In-process metrics registry rendered as Prometheus text at /api/metrics.
// Counters are per-process; on multi-instance deployments scrape each replica
// or ship the registry to your TSDB of choice. resetMetrics exists for tests.

interface CounterDef {
  help: string;
  values: Map<string, number>;
}

const counters = new Map<string, CounterDef>();
const startedAt = Date.now();

function def(name: string, help: string): CounterDef {
  let entry = counters.get(name);
  if (!entry) {
    entry = { help, values: new Map() };
    counters.set(name, entry);
  }
  return entry;
}

function labelOf(labels: Record<string, string>): string {
  const keys = Object.keys(labels).sort();
  if (!keys.length) return '';
  return '{' + keys.map((k) => `${k}="${String(labels[k]).replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\n/g, '\\n')}"`).join(',') + '}';
}

export function inc(name: string, help: string, labels: Record<string, string> = {}, amount = 1): void {
  const entry = def(name, help);
  const key = labelOf(labels);
  entry.values.set(key, (entry.values.get(key) || 0) + amount);
}

export function recordRequest(path: string, status: number, durationMs: number): void {
  // Bound the label space: collapse unknown API paths to their route template.
  const route = path.replace(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi, ':uuid').replace(/\d+/g, ':n');
  inc('leadpulse_http_requests_total', 'HTTP requests handled by the API handler.', { route, status: String(status) });
  inc('leadpulse_http_request_duration_ms_sum', 'Total API handler time in milliseconds.', { route }, durationMs);
}

export function recordRateLimit(scope: string): void {
  inc('leadpulse_rate_limited_total', 'Requests rejected by a rate limiter.', { scope });
}

export function recordError(kind: string): void {
  inc('leadpulse_errors_total', 'Unhandled errors reported by the error hook.', { kind });
}

export function renderMetrics(): string {
  const lines: string[] = [];
  lines.push('# HELP leadpulse_up 1 when the API process is up.');
  lines.push('# TYPE leadpulse_up gauge');
  lines.push('leadpulse_up 1');
  lines.push('# HELP leadpulse_uptime_seconds Seconds since this process started.');
  lines.push('# TYPE leadpulse_uptime_seconds gauge');
  lines.push(`leadpulse_uptime_seconds ${Math.round((Date.now() - startedAt) / 1000)}`);
  for (const [name, entry] of [...counters.entries()].sort(([a], [b]) => a.localeCompare(b))) {
    lines.push(`# HELP ${name} ${entry.help}`);
    lines.push(`# TYPE ${name} counter`);
    for (const [labels, value] of [...entry.values.entries()].sort(([a], [b]) => a.localeCompare(b))) {
      lines.push(`${name}${labels} ${value}`);
    }
  }
  return lines.join('\n') + '\n';
}

export function resetMetrics(): void {
  counters.clear();
}
