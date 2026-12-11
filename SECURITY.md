# Security Policy

## Reporting a vulnerability

Please report suspected vulnerabilities privately by opening a GitHub **Security
Advisory** on this repository (Security tab → "Report a vulnerability") or by
emailing the maintainer. Do **not** open a public issue for security reports.
You can expect an acknowledgement within 72 hours and a status update within
7 days. We will credit reporters in the advisory unless you prefer otherwise.

## Scope

In scope: the Node/Express server (`server.ts`, `server/`, `api/index.ts`), the
React SPA (`src/`), CI workflows, and the Docker deployment. Out of scope:
third-party services the app calls (OpenStreetMap/Nominatim, Overpass, the Meta
Graph API).

## Supported versions

Security fixes are applied to the current tagged release line (`2.0.x`)
and to the latest commit on `main`. Always run the newest tagged release
or current `main`.

## Security model summary

- **Authentication** — six- or seven-digit workspace PIN verified against `PIN_VERIFIER`
  (`salt:hex`, PBKDF2-SHA256, 100k iterations) with a constant-time comparison
  (`timingSafeEqual`). The plaintext PIN is never stored. Sessions are
  HMAC-SHA256 signed tokens in `Secure; HttpOnly; SameSite=Strict` cookies with
  an 8-hour expiry. Missing configuration fails closed (HTTP 503).
- **Rate limiting** — login attempts 10/min and generation/send calls 120/min
  (in-memory windows on Node). Rejections return 429 with `Retry-After`.
- **Transport & headers** — every response carries `X-Content-Type-Options`,
  `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer`, a strict
  `Content-Security-Policy`, `Permissions-Policy`, and HSTS in production.
  Cross-origin `POST`s are rejected (403); non-JSON API posts get 415.
- **Input handling** — all API bodies are size-bounded (64 KB) and validated by
  typed validators (`server/validate.ts`) before reaching business logic.
- **Secrets** — no secrets are committed; `.env*` is git-ignored except
  `.env.example`. The Meta system-user token (`META_ACCESS_TOKEN`) lives only in
  the server environment and is never sent to the browser. CI runs `npm audit`
  (high+), CodeQL and a secret scanner on every push. If you believe a secret
  leaked, rotate it immediately — treat any credential shared in chat or issues
  as compromised.
- **Data** — the server is stateless; generated leads and their send statuses
  persist client-side in IndexedDB only.

## Automated checks

| Check                                | Where                               |
| ------------------------------------ | ----------------------------------- |
| `npm audit --audit-level=high`       | `.github/workflows/ci.yml`          |
| CodeQL (JavaScript/TypeScript)       | `.github/workflows/codeql.yml`      |
| Secret scanning (gitleaks)           | `.github/workflows/secret-scan.yml` |
| Dependabot weekly dependency updates | `.github/dependabot.yml`            |
