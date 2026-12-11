import express, { Request, Response } from 'express';
import { nodeApi } from '../server/nodeApi.js';

const app = express();
const startedAt = Date.now();
// Vercel terminates TLS at the edge proxy; without this the reconstructed
// origin is http:// and every cross-origin-checked POST fails with 403.
app.set('trust proxy', 1);

app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// Health check answers before the API adapter so it reports on this instance.
app.get('/api/health', (_req: Request, res: Response) => {
  res.json({
    status: 'ok',
    service: 'LeadPulse21 Lead Generation & WhatsApp Messaging',
    uptimeSeconds: Math.round((Date.now() - startedAt) / 1000),
    node: process.version,
    timestamp: new Date().toISOString(),
  });
});

app.use('/api', nodeApi);

app.get('/api', (_req: Request, res: Response) => {
  res.json({
    name: 'LeadPulse21 API',
    status: 'online',
    routes: ['/api/auth/unlock', '/api/health', '/api/prospects/generate', '/api/whatsapp/config', '/api/whatsapp/send'],
  });
});

export default app;
