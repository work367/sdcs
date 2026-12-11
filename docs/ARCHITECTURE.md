# Architecture

## Request lifecycle

Both deployable targets funnel requests through one worker-style handler:

1. **Entry points** — `server.ts` (Node dev/prod, thin entry with graceful shutdown) and `api/index.ts` (Vercel) bind an Express app. The Express app is built by `createExpressApp()` in `server/app.ts` (security headers, body limits, pino HTTP logging, JSON 404/500 handlers); `server/nodeApi.ts` adapts Express requests into WHATWG `Request` objects.
2. **appHandler** (`server/appHandler.ts`) routes in strict order:
   - `/api/auth/*`, `/api/health` and `/api/ready` → `pinEntry.ts` (public); `/api/metrics` → Prometheus text, session-gated.
   - every other `/api/*` → `validSession` check → 401 when locked.
   - cross-origin `POST` → 403; wrong content type → 415; `SCAN_LIMIT` rate limit → 429; bounded JSON body parse (64 KB) → 400.
   - `POST /api/prospects/generate` → `server/tools/prospectGenerator.ts` (Nominatim + Overpass with mirror failover).
   - `GET /api/whatsapp/config` → readiness booleans from `server/tools/whatsappSender.ts`.
   - `POST /api/whatsapp/send` → Meta WhatsApp Cloud API with the environment token; Meta errors mapped to `502` with their codes, configuration gaps to `503`.
   - then 404.
3. **Non-API paths** serve hashed assets with `Cache-Control`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer`, `X-Frame-Options: DENY`.

## Security model

- **PIN auth** (`server/pinGate.ts`): six- or seven-digit PIN verified against `PIN_VERIFIER` (`salt:hex`, PBKDF2-SHA256, 100k iterations, 32 bytes) with `timingSafeEqual`; sessions are HMAC-SHA256 signed tokens in `Secure; HttpOnly; SameSite=Strict` cookies, expiring after 8 hours. Failing config fails closed (503), never opens.
- **Rate limits**: login 10/min, generation/send 120/min — in-memory sliding windows on Node (`nodeApi.ts`).
- **Credentials**: `META_ACCESS_TOKEN` lives only in the server environment. The browser receives configuration booleans (`GET /api/whatsapp/config`), never the token. The WhatsApp phone number ID may be supplied per device from the WhatsApp tab and is stored in `localStorage` only.
- **Input validation**: every API body is size-bounded and passes the typed validators in `server/validate.ts` (`asObject`, `str`, …); send requests additionally enforce E.164 recipients, 4,096-character text and numeric phone number ids before any network call.

## Data flow

The server is stateless. Lead generation proxies OpenStreetMap (Nominatim geocoding, Overpass queries over expanding radii with four mirror failovers), normalises phones to E.164 via libphonenumber-js, extracts emails and deduplicates by phone. The client persists leads in IndexedDB (`src/storage/contacts.ts`); the WhatsApp tab renders that list, sends through the server proxy and records per-lead outcomes (pending/sent/failed + Meta error text + timestamp) back to the same store. Export is CSV with formula-injection-safe cells.

## Testing strategy

Ten offline suites in `tests/` cover the prospect generator (request validation, keyword mapping, Overpass query construction, lead parsing/dedup, generation with stubbed mirrors, honest failure reporting), the WhatsApp sender (payload, environment gates, Meta error mapping, version pinning), PIN/session primitives, worker gating (locked APIs, origins, methods, rate limits, headers), the real-HTTP Express layer (health, security headers, full PIN unlock flow, metrics gating), validation utilities, metrics, error reporting, configuration and version sync. Network is always mocked (`globalThis.fetch` stubs), so `npm test` never calls external services and CI needs no secrets. `npm run test:coverage` enforces c8 thresholds (lines 87 / functions 85 / branches 80) over `server/`.

## Logging, metrics and error tracking

Entrypoints log structured JSON via pino (`LOG_LEVEL`), redacting cookies, authorization headers, PINs and tokens. `GET /api/metrics` (session-gated) renders the in-process registry (`server/metrics.ts`) as Prometheus text: request counters and durations by route/status, rate-limit and auth counters, error counters, uptime. Unhandled failures go through `reportError` (`server/errors.ts`): structured log plus an optional fire-and-forget POST to `ERROR_WEBHOOK_URL` for external trackers.
