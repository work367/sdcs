# Security Policy

## Reporting a vulnerability

Please report suspected vulnerabilities privately by opening a GitHub **Security
Advisory** on this repository (Security tab → "Report a vulnerability") or by
emailing the maintainer. Do **not** open a public issue for security reports.
You can expect an acknowledgement within 72 hours and a status update within
7 days. We will credit reporters in the advisory unless you prefer otherwise.

## Scope

In scope: the Node/Express server (`server.ts`, `server/`), the Cloudflare
worker entry (`api/index.ts`, `edge/`, `server/cloudflare.ts`), the React SPA
(`src/`), CI workflows, and the Docker deployment. Out of scope: third-party
services the app calls (OpenStreetMap, Wassenger and the other providers).

## Supported versions

Security fixes are applied to the current tagged release line (`1.2.x`)
and to the latest commit on `main`. Always run the newest tagged release
or current `main`.

## Security model summary

- **Authentication** — six-digit workspace PIN verified against `PIN_VERIFIER`
  (`salt:hex`, PBKDF2-SHA256, 100k iterations) with a constant-time comparison
  (`timingSafeEqual`). The plaintext PIN is never stored. Sessions are
  HMAC-SHA256 signed tokens in `Secure; HttpOnly; SameSite=Strict` cookies with
  an 8-hour expiry. Missing configuration fails closed (HTTP 503).
- **Rate limiting** — login attempts 10/min and scans 120/min (Cloudflare
  rate-limit bindings in production, in-memory windows on Node). Rejections
  return 429 with `Retry-After`.
- **Transport & headers** — every response carries `X-Content-Type-Options`,
  `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer`, a strict
  `Content-Security-Policy`, `Permissions-Policy`, and HSTS in production.
  Cross-origin `POST`s are rejected (403); non-JSON API posts get 415.
- **Input handling** — all API bodies are size-bounded (64 KB) and validated by
  typed validators (`server/validate.ts`) before reaching business logic.
- **SSRF guard** — website scans resolve DNS over HTTPS and refuse
  private/loopback/link-local targets, odd ports and credential-bearing URLs;
  redirects are followed manually with hard caps (see
  `server/publicWebFetch.ts`).
- **Secrets** — no secrets are committed; `.env*` is git-ignored except
  `.env.example`. CI runs `npm audit` (high+), CodeQL and a secret scanner on
  every push. If you believe a secret leaked, rotate it immediately — treat any
  credential shared in chat or issues as compromised.
- **Data** — the CRM stores only business contact data you import; the SQLite
  database lives in `.data/` (git-ignored, Docker volume). Discovery results
  are persisted client-side in IndexedDB.

## Automated checks

| Check                                | Where                               |
| ------------------------------------ | ----------------------------------- |
| `npm audit --audit-level=high`       | `.github/workflows/ci.yml`          |
| CodeQL (JavaScript/TypeScript)       | `.github/workflows/codeql.yml`      |
| Secret scanning (gitleaks)           | `.github/workflows/secret-scan.yml` |
| Dependabot weekly dependency updates | `.github/dependabot.yml`            |
