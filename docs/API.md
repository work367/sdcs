# HTTP API

All API routes live under `/api`. Except the auth and health routes, every call
requires a PIN session cookie (`pulse_session`, `Secure; HttpOnly;
SameSite=Strict`, 8 h expiry) — otherwise the API answers `401
{"error":"Workspace is locked. Enter your PIN."}`.

Cross-origin `POST` requests are rejected with `403`, non-JSON posts with
`415`, rate-limited calls with `429` + `Retry-After`, and malformed or
oversized bodies (> 64 KB) with `400`. Error bodies never contain stack
traces.

## Public

| Method | Path                | Description                                                                                                                                               |
| ------ | ------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| GET    | `/api/ready`        | Readiness: `200 { ready: true }` once `SESSION_SECRET` and `PIN_VERIFIER` are configured, otherwise `503` with per-check detail                           |
| GET    | `/api/health`       | Liveness: `{ status, service, uptimeSeconds, node, timestamp }`                                                                                           |
| GET    | `/api/auth/session` | `{ unlocked: boolean }` for the current cookie                                                                                                            |
| POST   | `/api/auth/unlock`  | Body `{ "pin": "123456" }`; 10/min per IP. `200` sets the session cookie, `401` wrong PIN, `429` limited, `503` when auth is not configured (fail closed) |
| POST   | `/api/auth/lock`    | Clears the session cookie                                                                                                                                 |

## Workspace (session required)

| Method                     | Path                             | Description                                                                                                                                                                                                                     |
| -------------------------- | -------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| GET                        | `/api/metrics`                   | Prometheus text: request counters/durations, rate-limit and error counters, uptime                                                                                                                                              |
| GET                        | `/api/whatsapp/sources`          | Source catalogue with live status (`ACTIVE` / `NOT_CONFIGURED`)                                                                                                                                                                 |
| GET                        | `/api/whatsapp/diagnostics`      | Overpass endpoint reachability probe; returns 404 unless `ENABLE_DIAGNOSTICS=true`                                                                                                                                              |
| GET                        | `/api/whatsapp/sample-results`   | Latest stored validation sample (KV-backed)                                                                                                                                                                                     |
| GET                        | `/api/sales/prospects`           | Latest buyer-research report (KV-backed)                                                                                                                                                                                        |
| POST                       | `/api/whatsapp/discover`         | Body `{ filters, keys?, selected?, batchIndex? }`; 120/min. Returns candidates, contacts, logs; `503 DISCOVERY_UNAVAILABLE` when every source fails                                                                             |
| POST                       | `/api/whatsapp/scan-site`        | Body `{ url }` — scans one public website for WhatsApp evidence (SSRF-guarded)                                                                                                                                                  |
| POST                       | `/api/whatsapp/enrich`           | Body `{ candidate, sampleRunId? }` — enriches one candidate from its website                                                                                                                                                    |
| POST                       | `/api/whatsapp/wassenger`        | Body `{ action: devices                                                                                                                                                                                                         | contacts                                           | groups | participants | verify, token?, ... }` |
| POST                       | `/api/whatsapp/account-contacts` | Body `{ provider: wasender                                                                                                                                                                                                      | green, token, ... }` — authorized account contacts |
| POST                       | `/api/sales/run`                 | Body `{ city?, country? }` — runs buyer research for one city                                                                                                                                                                   |
| GET                        | `/api/tools/countries`           | `?region=` (optional: africa, americas, antarctic, asia, europe, oceania) — country catalogue, 15-minute server cache                                                                                                           |
| GET                        | `/api/tools/weather`             | `?lat=&lon=` — OpenWeatherMap current conditions in metric units; requires `OPENWEATHER_API_KEY`                                                                                                                                |
| POST                       | `/api/prospects/generate`        | Body `{ place, countryCode, sample?, startRadiusKm?, maxRadiusKm?, categories?, includeWithWebsite?, allowNoPhone?, allowNoName?, allowNoAddress?, requireEmail? }` — OSM/Overpass lead generation (max 500 leads, 45 s budget) |
| `/api/crm/*`               | native CRM                       | See [NATIVE-CRM.md](NATIVE-CRM.md)                                                                                                                                                                                              |
| `/api/v1/crm-comparison/*` | read-only                        | Legacy CRM comparison reference                                                                                                                                                                                                 |

## Metrics

`GET /api/metrics` (session required) renders the in-process registry in
Prometheus text format: `leadpulse_up`, `leadpulse_uptime_seconds`,
`leadpulse_http_requests_total{route,status}`,
`leadpulse_http_request_duration_ms_sum{route}`,
`leadpulse_rate_limited_total{scope}`, `leadpulse_errors_total{kind}`,
`leadpulse_auth_attempts_total{result}`. Route labels collapse UUIDs and
numbers so the label space stays bounded.

## Error reporting

Unhandled server errors are logged as structured JSON (pino on Node) and, when
`ERROR_WEBHOOK_URL` is set, POSTed there as JSON (fire-and-forget, 3 s
timeout) for Sentry/Datadog-style ingestion.

## Request correlation

Every response carries an `X-Request-Id` header. A caller-supplied `X-Request-Id` (max 64 characters, `[A-Za-z0-9_.-]` only) is echoed; otherwise a UUID is generated. The same id is attached to error reports for tracing.
