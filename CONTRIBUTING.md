# Contributing to Leadpulse21

## Setup

```bash
npm ci
cp .env.example .env   # fill SESSION_SECRET and PIN_VERIFIER (recipes in README)
npm run dev
```

## Before you push

CI (`.github/workflows/ci.yml`) gates every push on Node 22 and 24. Run the same gate locally:

```bash
npm run check         # shortcut for format:check + typecheck + lint + test:coverage
npm run format:check  # prettier
npm run typecheck     # tsc --noEmit
npm run lint          # eslint, zero errors and zero warnings
npm test              # all suites, offline
npm run test:coverage # c8 gate: lines 87 / functions 85 / branches 80 on server code
npm run build         # vite + esbuild bundles
npm audit --audit-level=high
```

## Conventions

- **Commits**: Conventional Commits (`feat:`, `fix:`, `test:`, `refactor:`, `ci:`, `docs:`, `chore:`, `style:`), one focused concern per commit. Ship features together with the tests that prove them.
- **Formatting**: Prettier runs with `printWidth 220` (`npm run format`); ESLint must stay at zero errors and zero warnings, and `npm run format:check` gates CI.
- **Types**: shared client types live beside the components that use them (`src/components/workspace/styles.ts`); server modules stay loosely typed at provider boundaries but every request body passes the typed validators in `server/validate.ts`.
- **Secrets**: never commit keys or PINs — and never paste them into chat or issues; treat any shared credential as compromised and rotate it. Everything the app reads is documented in `.env.example`. CI runs gitleaks on every push.
- **Tests**: `tests/*.test.ts` run on `node:test` with the tsx loader and must stay offline — stub `globalThis.fetch` instead of calling real services. Prefer assertion-heavy behaviour tests over snapshot trivia. Keep coverage above the c8 thresholds enforced by `npm run test:coverage`.

## Project layout

See [ARCHITECTURE.md](ARCHITECTURE.md) for the request lifecycle, security model and data flow, and the README for the module map.
