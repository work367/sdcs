import express, { type Express, type NextFunction, type Request, type Response } from 'express';
import path from 'node:path';
import pino, { type Logger } from 'pino';
import pinoHttp from 'pino-http';

export type AppMode = 'development' | 'production' | 'test';

export interface AppOptions {
  mode?: AppMode;
  logger?: Logger;
  /** Directory served as static assets in production mode. Defaults to ./dist. */
  staticDir?: string;
}

export interface BuiltApp {
  app: Express;
  logger: Logger;
  startedAt: number;
}

export function createLogger(level = process.env.LOG_LEVEL || 'info'): Logger {
  return pino({
    level,
    redact: { paths: ['req.headers.cookie', 'req.headers.authorization', '*.pin', '*.token'], censor: '[REDACTED]' },
  });
}

// Baseline hardening headers for every response. The SPA needs inline styles
// (Tailwind) and self-hosted scripts only; WebSocket connections are limited to
// the Vite dev server.
export function securityHeaders(mode: AppMode) {
  const dev = mode !== 'production';
  const csp = [
    "default-src 'self'",
    "script-src 'self'" + (dev ? " 'unsafe-inline'" : ''),
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: https:",
    "font-src 'self' data:",
    `connect-src 'self'${dev ? ' ws: http: https:' : ' https:'}`,
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ].join('; ');
  return (req: Request, res: Response, next: NextFunction) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    res.setHeader('Content-Security-Policy', csp);
    if (mode === 'production') res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
    next();
  };
}

export async function createExpressApp(options: AppOptions = {}): Promise<BuiltApp> {
  const mode: AppMode = options.mode ?? (process.env.NODE_ENV === 'production' ? 'production' : 'development');
  const logger = options.logger ?? createLogger();
  const startedAt = Date.now();
  const app = express();
  app.disable('x-powered-by');

  app.use(securityHeaders(mode));
  app.use(express.json({ limit: '10mb' }));
  app.use(express.urlencoded({ extended: true, limit: '10mb' }));
  app.use(pinoHttp({ logger, autoLogging: { ignore: (req) => req.url === '/api/health' } }));

  // Health check answers before the API adapter so it reports on this process.
  app.get('/api/health', (_req, res) => {
    res.json({
      status: 'ok',
      service: 'LeadPulse21 Lead Generation & WhatsApp Messaging',
      uptimeSeconds: Math.round((Date.now() - startedAt) / 1000),
      node: process.version,
      timestamp: new Date().toISOString(),
    });
  });

  // API routes. Imported lazily so importing this module has no filesystem or
  // environment side effects (tests build the app with their own env first).
  const { nodeApi } = await import('./nodeApi.js');
  app.use('/api', nodeApi);

  // Vite middleware for dev / static for prod. The dev toolchain is imported
  // lazily so a production install (npm ci --omit=dev) never needs vite.
  if (mode === 'test') {
    // No client serving in tests.
  } else if (mode === 'production') {
    const distPath = options.staticDir ?? path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.use((req, res) => {
    res.status(404).json({ error: 'Not found.' });
  });

  // Express error middleware: JSON 500s, structured log, never a stack trace.
  app.use((err: unknown, req: Request, res: Response, _next: NextFunction) => {
    const status = typeof (err as any)?.status === 'number' && (err as any).status >= 400 && (err as any).status < 600 ? (err as any).status : 500;
    logger.error({ err, method: req.method, path: req.originalUrl }, 'Request failed');
    if (res.headersSent) return;
    res.status(status).json({ error: status === 400 ? (err as Error).message : 'Unable to process the request.' });
  });

  return { app, logger, startedAt };
}
