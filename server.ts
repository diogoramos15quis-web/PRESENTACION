import express from 'express';
import type { Request, Response } from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { createServer as createViteServer } from 'vite';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const PUBLIC_SAVED_PATH = path.resolve(__dirname, 'public', 'saved-slides.json');
const DIST_DIR = path.resolve(__dirname, 'dist');
const DIST_SAVED_PATH = path.resolve(DIST_DIR, 'saved-slides.json');

async function startServer() {
  const app = express();

  app.use(express.json({ limit: '60mb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ ok: true });
  });

  app.get('/api/presentation', (_req: Request, res: Response) => {
    try {
      const target = fs.existsSync(PUBLIC_SAVED_PATH)
        ? PUBLIC_SAVED_PATH
        : fs.existsSync(DIST_SAVED_PATH)
          ? DIST_SAVED_PATH
          : null;
      if (!target) {
        res.status(404).json({ error: 'Not saved yet' });
        return;
      }
      const raw = fs.readFileSync(target, 'utf-8');
      res.type('application/json').send(raw);
    } catch {
      res.status(500).json({ error: 'Failed to read saved presentation' });
    }
  });

  app.post('/api/presentation', (req: Request, res: Response) => {
    try {
      const body = req.body as { updatedAt?: number; slides?: unknown[] };
      if (!body || !Array.isArray(body.slides) || body.slides.length === 0) {
        res.status(400).json({ error: 'Invalid slides payload' });
        return;
      }

      const payload = JSON.stringify({
        updatedAt: typeof body.updatedAt === 'number' ? body.updatedAt : Date.now(),
        slides: body.slides,
      });

      const publicDir = path.dirname(PUBLIC_SAVED_PATH);
      if (!fs.existsSync(publicDir)) {
        fs.mkdirSync(publicDir, { recursive: true });
      }
      fs.writeFileSync(PUBLIC_SAVED_PATH, payload, 'utf-8');

      if (fs.existsSync(DIST_DIR)) {
        fs.writeFileSync(DIST_SAVED_PATH, payload, 'utf-8');
      }

      res.json({ ok: true });
    } catch (err) {
      console.error('Error saving presentation:', err);
      res.status(500).json({ error: 'Failed to save presentation' });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(DIST_DIR));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(DIST_DIR, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();
