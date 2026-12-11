import pino from 'pino';
import type { Request, Response } from 'express';
import { createApp } from './appHandler.js';
import { reportError } from './errors.js';

const worker = createApp();
const logger = pino({ level: process.env.LOG_LEVEL || 'info', redact: { paths: ['req.headers.cookie', 'req.headers.authorization'], censor: '[REDACTED]' } });

const windows = new Map<string, { count: number; until: number }>();
function limiter(max: number) {
  return {
    async limit({ key }: { key: string }) {
      const id = max + ':' + key;
      const now = Date.now();
      let entry = windows.get(id);
      if (!entry || entry.until < now) {
        entry = { count: 0, until: now + 60000 };
        windows.set(id, entry);
      }
      return { success: ++entry.count <= max };
    },
  };
}

// The Node/Vercel runtime holds no database: every route is either stateless
// (PIN auth, prospect generation, WhatsApp Cloud API send) or device-local
// (the browser persists generated leads in IndexedDB).
const env = {
  ...process.env,
  SESSION_SECRET: process.env.SESSION_SECRET || randomHex(),
  LOGIN_LIMIT: limiter(10),
  SCAN_LIMIT: limiter(120),
};

function randomHex(): string {
  return crypto.randomUUID().replace(/-/g, '') + crypto.randomUUID().replace(/-/g, '');
}

export async function nodeApi(req: Request, res: Response) {
  try {
    const origin = req.protocol + '://' + req.get('host');
    const headers = new Headers();
    for (const [key, value] of Object.entries(req.headers)) if (value) headers.set(key, Array.isArray(value) ? value.join(',') : String(value));
    headers.set('cf-connecting-ip', req.ip || 'local');
    const request = new globalThis.Request(new URL(req.originalUrl, origin), { method: req.method, headers, ...(!['GET', 'HEAD'].includes(req.method) ? { body: JSON.stringify(req.body) } : {}) });
    const response = await worker.fetch(request, env, {});
    res.status(response.status);
    response.headers.forEach((value, key) => res.setHeader(key, value));
    res.send(Buffer.from(await response.arrayBuffer()));
  } catch (error) {
    logger.error({ err: error, method: req.method, path: req.originalUrl }, 'Worker request failed');
    reportError(error, { method: req.method, path: req.originalUrl, runtime: 'node' }, process.env, (fields, msg) => logger.error(fields, msg));
    res.status(500).json({ error: 'Unable to process request.' });
  }
}
