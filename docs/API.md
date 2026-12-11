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

| Method | Path                      | Description                                                                                                                                                                                                                                                                                                              |
| ------ | ------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| GET    | `/api/metrics`            | Prometheus text: request counters/durations, rate-limit and error counters, uptime                                                                                                                                                                                                                                       |
| POST   | `/api/prospects/generate` | Body `{ place, countryCode, sample?, startRadiusKm?, maxRadiusKm?, categories?, includeWithWebsite?, allowNoPhone?, allowNoName?, allowNoAddress?, requireEmail? }` → `{ leads: [{ name, category, address, phone, email, sourceUrl, websiteMissing }], stats, logs }`. 120/min per IP                                   |
| GET    | `/api/whatsapp/config`    | `{ token: boolean, phoneNumberId: boolean, graphApiVersion: string }` — readiness booleans only; the access token never leaves the server                                                                                                                                                                                |
| POST   | `/api/whatsapp/send`      | Body `{ to: "+15551234567", text: "…", phoneNumberId? }` → `200 { ok, to, messageId }`. `400` invalid E.164/text/phone id, `503` `WHATSAPP_NOT_CONFIGURED` when `META_ACCESS_TOKEN` or a phone number id is missing, `502` with `{ error, details, metaStatus, metaCode }` when Meta rejects the message. 120/min per IP |

## Status codes

- `401` — no or expired session; the client shows the PIN gate.
- `403` — cross-origin POST or bad origin.
- `415` — non-JSON body.
- `429` — rate limited (`Retry-After` header).
- `503` — fail-closed configuration (auth material or WhatsApp sender missing).
- `502` — the upstream Meta Graph API answered with an error; body carries Meta's own message and code.

Observability: `GET /api/metrics` (session-gated) renders Prometheus text from `server/metrics.ts`; every response carries an `X-Request-Id`.
