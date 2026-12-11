# LoadBeat — WhatsApp lead discovery CRM

LoadBeat is the licensable source of the LeadPulse21 discovery engine: PlayBeat landing page plus the PIN-protected WhatsApp discovery pipeline and native CRM, focused on published WhatsApp contacts.

Live: https://nextradepro.top

[![CI](https://github.com/work367/sdcs/actions/workflows/ci.yml/badge.svg)](https://github.com/work367/sdcs/actions/workflows/ci.yml)

Enter the configured workspace PIN (six or seven digits), choose country, city and category, then start a public scan. Default discovery uses OpenStreetMap and public websites without connecting an account. Contacts include source evidence and CSV export. Imports support contact CSV, numeric chat-export senders and WhatsApp links. Numbers are deduplicated in international format. No sample contacts are presented as results.

The workspace also ships three integrated research tools behind the same PIN session: a **Weather** tool (region → country → current conditions via OpenWeatherMap, set `OPENWEATHER_API_KEY` to enable it), a **World country info** browser (search, region filter and A-Z sorting over the open mledoze/countries catalogue enriched with World Bank population figures) and a **Worldwide prospect generator** (OSM/Overpass lead generation with radius expansion, E.164 phone normalisation, email extraction, dedup and CSV export — a TypeScript port of the standalone prospect-generator tool).

Optional provider keys expand discovery; they are not required for the default method. See [source audit](docs/WHATSAPP-SOURCES.md) for actual capabilities and limitations. Published contact evidence does not establish current WhatsApp availability; optional verification is labelled separately.

## Quick start

Prerequisites: Node.js 22.13+ (uses the built-in `node:sqlite`), npm.

```bash
npm ci
cp .env.example .env        # set SESSION_SECRET and PIN_VERIFIER; see below
npm run dev                 # Vite dev server + API on http://localhost:3000
```

Generate the auth material (the plaintext PIN is never stored):

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"   # SESSION_SECRET
node -e "const c=require('crypto'),s=c.randomBytes(16).toString('hex');console.log(s+':'+c.pbkdf2Sync('YOUR_PIN',s,100000,32,'sha256').toString('hex'))"   # PIN_VERIFIER (salt:hex)
```

Or run the whole stack in Docker: `docker compose up --build` (persistent CRM data in the `crm-data` volume, configuration via `.env`).

## Scripts

| Script                                       | What it does                                                                     |
| -------------------------------------------- | -------------------------------------------------------------------------------- |
| `npm run dev`                                | Node server with Vite middleware on `:3000` (`PORT`/`LOG_LEVEL` honoured)        |
| `npm run build`                              | Vite client build + esbuild Node bundle into `dist/`                             |
| `npm start`                                  | Serve the production bundle (`NODE_ENV=production`, serves `dist/`)              |
| `npm test`                                   | All offline test suites (27 spec files, no external services)                    |
| `npm run test:coverage`                      | c8 coverage run with enforced thresholds (lines 87 / functions 85 / branches 80) |
| `npm run test:whatsapp` / `npm run test:crm` | Individual suites                                                                |
| `npm run check`                              | Full local gate: format, typecheck, lint, coverage-enforced tests                |
| `npm run lint`                               | ESLint (flat config, zero-error, zero-warning gate)                              |
| `npm run typecheck`                          | `tsc --noEmit`                                                                   |
| `npm run format` / `format:check`            | Prettier (printWidth 220)                                                        |
| `npm run build:cloudflare`                   | Client build + Cloudflare worker bundle into `edge/`                             |

Every push runs the full gate in CI (Node 22 and 24): prettier check,
typecheck, ESLint, offline tests, the coverage gate, both bundles, a Docker
image build and `npm audit --audit-level=high`. CodeQL and gitleaks scan every
push and weekly; Dependabot opens grouped weekly updates.

## Architecture

Two deployable targets share one worker-style request handler:

```
server.ts ──┐                    ┌─ Cloudflare Workers (wrangler.jsonc, D1 CRM_DB, KV SALES_STORE)
api/index.ts ─┼─ nodeApi adapter ─┤
            │  (Express→fetch)   └─ Node/Vercel runtime (.data/crm.sqlite)
            └─► server/appHandler.ts  — routing, PIN gate, rate limits, origin checks
                 ├─ server/pinEntry.ts     — /api/auth/* + /api/health
                 ├─ server/pinGate.ts      — PBKDF2 PIN verify, HMAC sessions (shared Node/Worker)
                 ├─ server/crm/*           — native CRM (D1/SQLite) with migrations
                 ├─ server/engine/*        — WhatsApp campaign, contact extraction, dedup, scoring
                 ├─ server/sources/*       — provider adapters (OSM, OpenCorporates, Wassenger, ...)
                 ├─ server/compliance.ts   — source catalogue contract
                 └─ server/sales/*         — read-only buyer research worker
```

The client is a React 19 + Tailwind 4 SPA: `src/App.tsx` gates `WhatsAppWorkspace` behind the PIN and `PlayBeatLandingPage`; workspace tabs live in `src/components/workspace/`, CRM views in `src/crm/`. `src/types.ts` holds shared domain types. Discovery contact persistence uses IndexedDB on the device (`src/storage/contacts.ts`).

See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) for the request lifecycle, security model and data flow.

## Operations

Local authentication needs `PIN_VERIFIER` and `SESSION_SECRET` in the environment. PIN_VERIFIER is `salt:hex`, where hex is PBKDF2-SHA256(PIN, UTF-8 salt, 100000 iterations, 32 bytes). Keep credentials in environment variables. Missing configuration fails closed.

Every variable the app reads is documented in [.env.example](.env.example) — required auth material (`SESSION_SECRET`, `PIN_VERIFIER`), `PORT`, `NODE_ENV`, `LOG_LEVEL`, `DISABLE_HMR`, the optional `ERROR_WEBHOOK_URL` error-tracker sink, and the five optional provider keys (BRAVE_SEARCH_API_KEY, SERPER_API_KEY, GOOGLE_PLACES_API_KEY, OPENCORPORATES_API_KEY, WASSENGER_API_KEY). Structured logs are JSON via pino; tune with `LOG_LEVEL`.

## HTTP API and observability

Routes, status codes, the PIN-session contract and the Prometheus metrics
endpoint (`GET /api/metrics`, session-gated) are documented in
[docs/API.md](docs/API.md). The request lifecycle and security model are in
[docs/ARCHITECTURE.md](docs/ARCHITECTURE.md). Unhandled errors are logged as
structured JSON and optionally forwarded to `ERROR_WEBHOOK_URL`.

## Security

See [SECURITY.md](SECURITY.md) for the reporting policy and the full security
model (PIN auth with PBKDF2 + timing-safe compare, HMAC sessions, rate limits,
CSP/hardening headers, SSRF guard, typed input validation). CI enforces
`npm audit --audit-level=high`, CodeQL and gitleaks on every push.

The Cloudflare module is generated at `edge/worker.mjs`. Worker deployment must preserve `PIN_VERIFIER` and `SESSION_SECRET` secret bindings and define LOGIN_LIMIT (10/min) and SCAN_LIMIT (120/min) rate limit bindings. Existing production secrets remain unchanged. The route is `nextradepro.top/*` on `pulse-whatsapp-finder`. API routes require the PIN session; static landing assets are public.

## Buyer research worker

`server/sales/worker.ts` runs read-only prospect research daily, rotating Dubai, London and Singapore. It writes reports to the shared SALES_STORE KV namespace. The protected application's **Sell this tool** tab can run research for a selected city and display introduction drafts. Fit scores are heuristics and do not demonstrate buying interest. No outreach is sent. Worker name: `leadpulse-buyer-research`; schedule: 09:00 UTC daily.

The project brief is served as a genuine PDF attachment at `/downloads/LeadPulse21_Project_Core.pdf`. Its content excludes provider identities, credentials and contact records.

Production limitation: shared listing services may reject or time out on requests. **Scan websites directly** works independently: supply public website addresses and inspect explicit WhatsApp evidence. Listing outages are reported as service failures. Buyer research retains labelled curated starter prospects when listing discovery fails. No global reliability or active-account guarantee is claimed.

Campaign targets: **minimum 1,000; maximum 10,000; default 1,000**. Searches work through bounded batches with deduplication; actual results may remain below the requested minimum goal. Keep the tab open while a campaign runs. Contacts use IndexedDB and a paginated table. Marketing agency searches can use the no-key Pick an Agency adapter from the public-apis catalog (CC BY 4.0 attribution retained). The **Load live sample** button on the contacts tab imports the latest server-extracted validation sample.

## Tools and integrations

Three tool tabs live in the workspace navigation (`src/components/workspace/`):

| Tab             | Panel                | Server routes                      | Data source                                                                                         |
| --------------- | -------------------- | ---------------------------------- | --------------------------------------------------------------------------------------------------- |
| Weather         | `WeatherPanel.tsx`   | `GET /api/tools/weather?lat=&lon=` | OpenWeatherMap current conditions (`OPENWEATHER_API_KEY`)                                           |
| Country info    | `CountriesPanel.tsx` | `GET /api/tools/countries?region=` | mledoze/countries dataset (jsDelivr) + World Bank population + flagcdn.com (15-minute server cache) |
| Worldwide leads | `ProspectsPanel.tsx` | `POST /api/prospects/generate`     | OpenStreetMap via Overpass + Nominatim geocoding                                                    |

The prospect generator is a faithful TypeScript port of the standalone prospect-generator tool (prospect.py): expanding search radius, OSM category keywords, "businesses without a website" filter, phone normalisation to E.164 (libphonenumber-js), email extraction and phone-based deduplication. Results export as CSV. Data comes from the community Overpass mirrors (kumi.systems, private.coffee, osm.jp, overpass-api.de with automatic failover). Several mirrors rate-limit or block shared cloud-provider egress IPs; when every mirror refuses, the tool reports the per-mirror reason in its generation log and serves no fabricated records. The Node/Docker target and self-hosted Overpass instances work without such limits.

## Native CRM workspace

Open **CRM workspace** to create and manage contacts, deal pipelines, tasks and notes. Data is saved to the shared CRM database and protected by the existing PIN. Move an individual discovered contact with **Add to CRM**, or use **Import leads** for device contacts, the saved live sample or CSV. Deal stages, task completion, note edits, CSV export and activity tracking operate on persisted records.

See [native CRM documentation](docs/NATIVE-CRM.md) for operations, API, migrations, storage and access details. Local development requires Node.js 22.13+ and stores CRM data in `.data/crm.sqlite`; production binds D1 as `CRM_DB`.

## Legacy code

The legacy broad lead-generation API, its dashboard-era views and the archived `apps/` prototypes were removed from the tree (recoverable from git history). The legacy comparison API `/api/v1/crm-comparison/` remains a read-only reference endpoint.

Catalogued sources without a live integration (for example BizBranches, Talabat or Zillow) are served by `server/sources/templateAdapter.ts`. They never generate or return records, report `NOT_CONFIGURED` and cannot be enabled until a real adapter replaces them.

## Contributing

Development conventions, commit style and the verification checklist live in [CONTRIBUTING.md](CONTRIBUTING.md). CI enforces typecheck, lint, offline tests, builds and dependency audit on every change; run `npm test && npm run lint && npm run typecheck` locally before pushing.

## License

Released under the [MIT License](LICENSE).
