# Changelog

All notable changes to this project are documented in this file. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project adheres to [Semantic Versioning](https://semver.org/).

## [2.0.0] — 2026-12-12

### Changed

- The product is now exactly **lead generation → WhatsApp messaging**: one PIN-gated workspace with two tabs. All other surfaces were removed — the PlayBeat landing/marketing page, CRM (`src/crm/`, `server/crm/`, migrations), WhatsApp discovery sources/imports/verification, buyer research worker, the Weather tool tab and the World country info tool tab, the Cloudflare Workers target (`edge/`, `wrangler*.jsonc`, `build:cloudflare`) and the source-package download.
- **WhatsApp messaging is real**: new `POST /api/whatsapp/send` proxies messages through the official Meta WhatsApp Cloud API with the system-user token kept server-side (`META_ACCESS_TOKEN`), `GET /api/whatsapp/config` reports readiness booleans without exposing the token, and the WhatsApp tab composes messages (`{{name}}`/`{{category}}` placeholders), sends per lead or in sequential batches with stop support, and keeps per-lead pending/sent/failed status including Meta's exact rejection errors (for example the 131047 re-engagement requirement outside the 24-hour window).
- **Lead generation gains the hand-off**: the prospects table gained an "Upload to WhatsApp" action that moves every lead with a valid E.164 number into the WhatsApp tab, deduplicated by phone.
- Leads persist device-locally in IndexedDB; the server holds no lead store.

### Fixed

- Worldwide lead generation mirror failover: global mirrors lead the chain, the regional overpass.osm.ch extract answers only as a last resort, and the fast global mirrors get one bounded retry pass inside the serverless time budget (overpass-api.de bans shared cloud IPs; kumi/private.coffee 200-error pages during planet updates are retried).

### Removed

- Routes `/api/crm/*`, `/api/v1/crm-comparison/*`, `/api/whatsapp/discover|enrich|scan-site|sources|wassenger|account-contacts|diagnostics|sample-results`, `/api/sales/*` and `/api/tools/weather|countries`; modules `server/{crm,sales,engine,sources}/`, `server/{compliance,publicWebFetch,cloudflare}.ts` and `server/tools/{weather,countries}.ts`; the Docker CRM volume.

## [1.3.1] — 2026-12-12

### Added

- Three integrated research tools behind the existing PIN session, exposed as workspace tabs and server routes:
  - **Weather** (`WeatherPanel.tsx`, `GET /api/tools/weather?lat=&lon=`): region → country → current conditions via a server-side OpenWeatherMap proxy; the API key stays server-side (`OPENWEATHER_API_KEY`), with a 10-minute per-coordinate cache.
  - **World country info** (`CountriesPanel.tsx`, `GET /api/tools/countries?region=`): search, region filter and A-Z sorting over the restcountries.com v3.1 catalogue with country detail cards (capital, population, area, languages, currencies, timezones, ISO codes, map link); 15-minute server cache.
  - **Worldwide prospect generator** (`ProspectsPanel.tsx`, `POST /api/prospects/generate`): TypeScript port of the standalone prospect-generator tool — Nominatim geocoding, Overpass queries with expanding radius, "businesses without a website" filter, OSM category keywords, E.164 phone normalisation via libphonenumber-js, email extraction, phone-based deduplication, generation log and CSV export. Bounded to 500 leads and a 45-second wall-clock budget for serverless runtimes.
- New server modules `server/tools/` (countries, weather, prospectGenerator) with a fully offline test suite (`tests/tools.test.ts`).
- `CRM_DATA_DIR` override and a read-only-filesystem fallback for the Node CRM database (Vercel functions write to the temp directory), so authentication and tools stay functional even when the CRM store cannot open.

### Changed

- The workspace PIN now accepts six or seven digits; verifiers are generated the same way (`PIN_VERIFIER` = `salt:hex`, PBKDF2-SHA256). Existing six-digit verifiers keep working unchanged.
- `vercel.json` now pins the Vite build (`buildCommand`/`outputDirectory`) and the Node function settings (`maxDuration: 60`, migration files included), making headless Vercel deployments reproducible.

## [1.2.1] — 2026-12-11

### Fixed

- `npm run build:cloudflare` deleted the Node server bundle: the chained `vite build` empties `dist/` (default `emptyOutDir`), so running the Cloudflare build after `npm run build` silently removed `dist/server.cjs` and `npm start` broke with `MODULE_NOT_FOUND`. The Cloudflare build now re-emits the server bundle last, leaving `dist/` complete for both deploy targets. CI ran both steps and still passed, which masked the defect.

### Changed

- Repository layout finalized: the application was promoted from the `loadbeat-main/` subdirectory to the repository root, so manifests, lockfile, CI workflows and docs are discoverable by standard tooling at the top level.
- Removed the duplicated `cusedi-main/` snapshot (a stale partial copy of the same project, 144 tracked files) that inflated the source size and confuses miners and buyers.
- Repository metadata corrected: `package.json` repository URL, CI badge, and the security-advisory link now point at the master repository `work367/sdcs`.
- Documentation completeness: README gained a `License` section, `package.json` gained descriptive keywords, and `SECURITY.md` supported-versions now references the tagged release line (`1.2.x`) instead of stating that no versioned releases exist.
- Secret-scan workflow hardened: gitleaks v8.24.3 is now invoked directly over the full history (`--log-opts --all`), with the ruleset auto-detected from the repository root (`.gitleaks.toml`, kept in sync with `.github/gitleaks.toml`). This replaces the wrapper action, which accepts no workflow inputs (`config-path` is silently ignored) and derived per-push commit ranges that break on the root commit; the ruleset was also corrected to the valid gitleaks v8 `[allowlist]` schema — the previous `[[allowlist.regexes]]` array-of-tables form made gitleaks refuse to load the config.

## [1.2.0] — 2026-12-11

### Added

- `strict` TypeScript across server, client and tests (plus `noUnusedLocals`, `noImplicitReturns`, `noFallthroughCasesInSwitch`); `@types/react` and `@types/react-dom`, previously missing, so the React client is genuinely type-checked.
- `GET /api/ready` readiness probe, `X-Request-Id` correlation on every response (also attached to error reports), `server/config.ts` for deployment identity (`PUBLIC_SITE_URL`).
- `server/sources/templateAdapter.ts`: one inert placeholder for catalogued sources with no live integration.
- Repository governance: `CODEOWNERS`, PR and issue templates, `CODE_OF_CONDUCT.md`, `.nvmrc`, `.editorconfig`, husky + lint-staged pre-commit, Docker Dependabot ecosystem, tag-driven release workflow (SBOM, provenance, GHCR image), `npm run check`.
- 6 new test files/suites; server coverage 76.6% → 89.7% lines. Gate raised to lines 87 / functions 85 / branches 80.

### Changed

- `GET /api/whatsapp/diagnostics` (outbound probe of third-party servers) is now opt-in via `ENABLE_DIAGNOSTICS=true`.
- User-Agent for upstream map services is built from the app version and `PUBLIC_SITE_URL` instead of hard-coded strings.
- Documentation corrected: coverage thresholds, suite counts, stale `apps/` references.

### Removed

- Nine legacy adapter modules (≈900 lines) that generated synthetic businesses, phone numbers and listing URLs. They were already disabled at runtime; deleting them removes the risk of fabricated leads being re-enabled.
- The retired `leadpulse21-crm-fixed.tar.gz` source archive from `public/downloads/` and its special-case route.

### Security

- `npm audit` clean (0 vulnerabilities): `minimatch` and `glob` pinned to patched releases through `overrides`.

## [1.1.0] — 2026-12-11

### Changed

- Repository restructured: project files promoted from the `crmv0.1-main/` subdirectory to the repository root so manifests, CI and docs are discoverable by standard tooling; rebranded as **loadbeat**.
- Server hardening ported in: Express app factory (`server/app.ts`) with CSP/hardening headers, JSON 404/500 handlers and graceful shutdown; typed request validation (`server/validate.ts`) on every POST route; structured error hook (`server/errors.ts`) with optional `ERROR_WEBHOOK_URL`; session-gated Prometheus `/api/metrics`.
- CI extended: prettier check, c8 coverage gate with artifact, Docker image build, dependency audit; added CodeQL and gitleaks secret-scanning workflows.
- Test suite grown from 15 to 21 offline spec files (real-HTTP integration, provider adapters, error hook, validation); react-hooks lint warnings eliminated (zero-warning gate).
- Docs: full README, `docs/API.md`, updated ARCHITECTURE/CONTRIBUTING/SECURITY, complete `.env.example`.

## [1.0.0] — 2026-12-11

First versioned release. The repository's earlier development was consolidated into a single initial commit when it was migrated between remotes; from this point forward every change lands as a reviewed, conventionally-committed increment gated by CI, and is recorded here.

### Added

- Observability without dependencies: `server/metrics.ts` records request counters and durations per coarse route bucket, rate-limit rejections and unhandled failures; `GET /api/metrics` serves Prometheus text plus a JSON inspection variant, and `GET /api/health` reports `version`, `uptimeSeconds` and `timestamp`.
- Error tracking: the shared handler tracks every unhandled failure (`app_errors_total` plus a bounded recent-error ring buffer) and still answers controlled JSON.
- `server/version.ts` as the single source of the deployed version, with a test enforcing sync with `package.json`.
- Test suites for the Wassenger adapter (9 cases) and the web-search providers (9 cases), keeping the whole suite fully offline.
- MIT license, security policy, this changelog, and coverage-gated CI reporting.

### Changed

- README rewritten around the single product identity (Leadpulse21 — WhatsApp Edition); CI badge now points at this repository.
- `wrangler.jsonc` is account-portable: no personal Cloudflare account, KV namespace or D1 database ids are committed; wrangler resolves the account from `CLOUDFLARE_ACCOUNT_ID` and placeholders are documented inline.

### Removed

- Transfer artifacts accidentally committed with the initial import (a git bundle, two zip archives, three numbered patches, a notes file and a source tarball), and the auth-gated route that served the tarball.
- `wrangler.buyer.jsonc`, which referenced a generated worker bundle that was never part of the tree.
- The archived `apps/` reference projects (`whatsapp-focus` prototype, Django `crm-comparison` with its own Python toolchain and lockfiles) — 62 files of foreign stack that no CI job ever built; all recoverable from git history.

### Fixed

- Download-route coverage retargeted after the tarball removal (binary attachments still stream with an attachment disposition; unknown download paths answer 404).
