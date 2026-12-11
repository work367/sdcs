import { localCRMDatabase } from './crm/localDatabase.js';
import { readFileSync, readdirSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import type { Request, Response } from 'express';
import { randomBytes } from 'node:crypto';
import pino from 'pino';
import { createApp } from './appHandler.js';
import { reportError } from './errors.js';
const worker = createApp();
const logger = pino({ level: process.env.LOG_LEVEL || 'info', redact: { paths: ['req.headers.cookie', 'req.headers.authorization'], censor: '[REDACTED]' } });
// Production must supply the same hashed verifier/session secret as the Worker.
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
// The CRM database lives in .data/ when the filesystem is writable (local dev,
// Docker); serverless runtimes such as Vercel functions run on a read-only
// package filesystem, so there the CRM uses an ephemeral in-memory database
// (per instance) and auth plus every other tool stay fully functional.
// CRM_DATA_DIR forces a location on any runtime.
function resolveDatabaseFile(): string {
  if (process.env.CRM_DATA_DIR) return path.resolve(process.env.CRM_DATA_DIR, 'crm.sqlite');
  if (process.env.VERCEL === '1') return ':memory:';
  try {
    mkdirSync('.data', { recursive: true });
    return path.resolve('.data', 'crm.sqlite');
  } catch {
    return path.resolve(tmpdir(), 'crm.sqlite');
  }
}
let localDatabase: ReturnType<typeof localCRMDatabase> | undefined;
try {
  const databaseFile = resolveDatabaseFile();
  localDatabase = localCRMDatabase(
    databaseFile,
    readdirSync('migrations')
      .filter((name) => name.endsWith('.sql'))
      .sort()
      .map((name) => ({ name, sql: readFileSync(path.resolve('migrations', name), 'utf8') }))
  );
  if (databaseFile !== ':memory:') logger.info({ databaseFile }, 'CRM database ready.');
} catch (error) {
  logger.error({ err: error }, 'CRM database unavailable; CRM routes will report errors but auth and tools stay functional.');
}
const env = {
  ...(localDatabase ? { CRM_DB: localDatabase.database } : {}),
  ...process.env,
  SESSION_SECRET: process.env.SESSION_SECRET || randomBytes(32).toString('hex'),
  LOGIN_LIMIT: limiter(10),
  SCAN_LIMIT: limiter(120),
};
export async function nodeApi(req: Request, res: Response) {
  try {
    const protocol = req.protocol;
    const origin = protocol + '://' + req.get('host');
    const headers = new Headers();
    for (const [key, value] of Object.entries(req.headers)) if (value) headers.set(key, Array.isArray(value) ? value.join(',') : value);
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
