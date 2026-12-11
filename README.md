# LeadPulse21 — Lead generation → WhatsApp messaging

LeadPulse21 is a PIN-protected workspace with exactly two functions: **worldwide lead generation** (a TypeScript port of the standalone prospect-generator tool) and **WhatsApp messaging to exactly those leads** through the official Meta WhatsApp Cloud API. Nothing else ships in the product.

Live: https://nextradepro.top

[![CI](https://github.com/work367/sdcs/actions/workflows/ci.yml/badge.svg)](https://github.com/work367/sdcs/actions/workflows/ci.yml)

Enter the workspace PIN (six or seven digits), generate leads anywhere on earth — place + radius + category keywords — then upload them to the WhatsApp tab and send messages. Leads persist on the operator's device (IndexedDB), are deduplicated by E.164 phone number, and every send keeps a per-lead status with Meta's exact error when a message is rejected.

## Quick start

Prerequisites: Node.js 22.13+ (uses the built-in `node:sqlite` only for tests), npm.

```bash
npm ci
cp .env.example .env        # set SESSION_SECRET, PIN_VERIFIER and META_ACCESS_TOKEN; see below
npm run dev                 # Vite dev server + API on http://localhost:3000
```

Generate the auth material (the plaintext PIN is never stored):

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"   # SESSION_SECRET
node -e "const c=require('crypto'),s=c.randomBytes(16).toString('hex');console.log(s+':'+c.pbkdf2Sync('YOUR_PIN',s,100000,32,'sha256').toString('hex'))"   # PIN_VERIFIER (salt:hex)
```

Or run the whole stack in Docker: `docker compose up --build`.

## Scripts

| Script                            | What it does                                                                     |
| --------------------------------- | -------------------------------------------------------------------------------- |
| `npm run dev`                     | Node server with Vite middleware on `:3000` (`PORT`/`LOG_LEVEL` honoured)        |
| `npm run build`                   | Vite client build + esbuild Node bundle into `dist/`                             |
| `npm start`                       | Serve the production bundle (`NODE_ENV=production`, serves `dist/`)              |
| `npm test`                        | All offline test suites (10 spec files, no external services)                    |
| `npm run test:coverage`           | c8 coverage run with enforced thresholds (lines 87 / functions 85 / branches 80) |
| `npm run check`                   | Full local gate: format, typecheck, lint, coverage-enforced tests                |
| `npm run lint`                    | ESLint (flat config, zero-error, zero-warning gate)                              |
| `npm run typecheck`               | `tsc --noEmit`                                                                   |
| `npm run format` / `format:check` | Prettier (printWidth 220)                                                        |

Every push runs the full gate in CI (Node 22 and 24): prettier check, typecheck, ESLint, offline tests, the coverage gate, the Node bundle, a Docker image build and `npm audit --audit-level=high`. CodeQL and gitleaks scan every push and weekly.

## Architecture

One worker-style request handler serves both targets:

```
server.ts ─┬─ nodeApi adapter ─► server/appHandler.ts — routing, PIN gate, rate limits, origin checks
api/index.ts┘                      ├─ server/pinEntry.ts          — /api/auth/* + /api/health + /api/ready
                                   ├─ server/pinGate.ts           — PBKDF2 PIN verify, HMAC sessions (shared Node/Worker)
                                   ├─ server/tools/prospectGenerator.ts — Overpass/Nominatim lead generation
                                   ├─ server/tools/whatsappSender.ts    — Meta WhatsApp Cloud API client
                                   └─ server/metrics.ts / errors.ts / validate.ts / config.ts
```

The client is a React 19 + Tailwind 4 SPA: `src/App.tsx` shows the PIN gate, then `src/components/Workspace.tsx` with two tabs — `workspace/ProspectsPanel.tsx` (lead generation) and `workspace/WhatsAppPanel.tsx` (messaging). Leads live in the browser via `src/storage/contacts.ts` (IndexedDB); the server holds no lead store.

See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) for the request lifecycle and security model and [docs/API.md](docs/API.md) for the HTTP contract.

## Lead generation tab

`POST /api/prospects/generate` is a faithful TypeScript port of the standalone prospect-generator tool (prospect.py): Nominatim geocoding, Overpass queries over an expanding radius (start 1-50 km, max 5-150 km), OSM category keywords, a "businesses without a website" filter, E.164 phone normalisation via libphonenumber-js, email extraction and phone-based deduplication. Results appear as a table with CSV export and an **Upload to WhatsApp** action that moves every lead with a valid phone number into the WhatsApp tab (duplicates skipped). Data comes from the community Overpass mirrors (global mirrors first — kumi.systems, private.coffee, maps.mail.ru, osm.jp, overpass-api.de — plus the regional overpass.osm.ch extract, with automatic failover and one bounded retry pass inside the time budget); when every mirror refuses, the generation log reports the per-mirror reason and no records are fabricated. The tool is bounded to 500 leads and a 45-second wall-clock budget for serverless runtimes.

## WhatsApp tab

Messages are sent by the server route `POST /api/whatsapp/send` through the official **Meta WhatsApp Cloud API**, so `META_ACCESS_TOKEN` never reaches the browser. Configuration:

- `META_ACCESS_TOKEN` — Meta system-user token with `whatsapp_business_messaging` (deployment environment).
- `WHATSAPP_PHONE_NUMBER_ID` — the numeric ID of the sending WhatsApp Business phone number (deployment environment or per-device field in the tab; stored in the browser's localStorage only).
- `GET /api/whatsapp/config` reports which parts are configured as booleans — the token itself is never exposed.

Free-form text messages are delivered inside the 24-hour customer-service window; outside it Meta rejects the send and the exact error (for example the 131047 re-engagement requirement) is shown on the lead. Batch sending is sequential with a 1.2-second pause between messages and can be stopped after the current send. Every lead keeps a pending/sent/failed status with timestamp and error text; results export as CSV.

## Security

See [SECURITY.md](SECURITY.md) for the reporting policy and the full security model (PIN auth with PBKDF2 + timing-safe compare, HMAC sessions, rate limits, CSP/hardening headers, typed input validation, server-side credentials). CI enforces `npm audit --audit-level=high`, CodeQL and gitleaks on every push. Local authentication needs `PIN_VERIFIER` and `SESSION_SECRET`; missing configuration fails closed. Structured logs are JSON via pino (tune with `LOG_LEVEL`).

## Operations

Every variable the app reads is documented in [.env.example](.env.example): required auth material (`SESSION_SECRET`, `PIN_VERIFIER`), WhatsApp Cloud API settings (`META_ACCESS_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID`, optional `WHATSAPP_GRAPH_API_VERSION`), `PORT`, `NODE_ENV`, `LOG_LEVEL`, `PUBLIC_SITE_URL` and the optional `ERROR_WEBHOOK_URL` error-tracker sink.
