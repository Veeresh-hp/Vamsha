import express from 'express';
import cors from 'cors';
import path from 'node:path';
import fs from 'node:fs';
import { getDb, getUploadDir } from './db/database.js';
import authRoutes from './routes/auth.js';
import familyRoutes from './routes/families.js';
import memberRoutes from './routes/members.js';
import relationshipRoutes from './routes/relationships.js';
import contentRoutes from './routes/content.js';

export function createApp(options: { serveStatic?: boolean } = {}) {
  const app = express();
  app.use(cors());
  app.use(express.json({ limit: '10mb' }));

  // Ensure DB-backed uploads are served reliably across Vercel serverless & local dev
  app.get('/uploads/:filename', async (req, res, next) => {
    try {
      const db = await getDb();
      const row = await db.get<{ mime_type: string; data_base64: string }>(
        'SELECT mime_type, data_base64 FROM uploaded_files WHERE filename = ?',
        String(req.params.filename)
      );
      if (row) {
        res.setHeader('Content-Type', row.mime_type);
        res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
        res.send(Buffer.from(row.data_base64, 'base64'));
        return;
      }
      next();
    } catch {
      next();
    }
  });

  if (process.env.VERCEL !== '1') {
    const uploadDir = getUploadDir();
    try {
      fs.mkdirSync(uploadDir, { recursive: true });
      app.use('/uploads', express.static(uploadDir));
    } catch {
      // Read-only filesystem fallback uses DB upload table
    }
  }

  app.get('/api/health', async (_req, res) => {
    try {
      const db = await getDb();
      res.json({
        status: 'ok',
        service: 'vamsha-api',
        database: db.isPostgres ? 'postgresql' : 'sqlite',
        timestamp: new Date().toISOString(),
      });
    } catch (err: any) {
      res.status(500).json({
        status: 'error',
        error: err.message || 'Database initialization failed',
      });
    }
  });

  app.use('/api/auth', authRoutes);
  app.use('/api/families', familyRoutes);
  app.use('/api/families', memberRoutes);
  app.use('/api/families', relationshipRoutes);
  app.use('/api/families', contentRoutes);
  app.use('/api', contentRoutes);

  const distDir = path.resolve(process.cwd(), 'dist');
  if (options.serveStatic !== false && fs.existsSync(distDir)) {
    app.use(express.static(distDir));
    app.get(/^(?!\/api|\/uploads).*/, (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.use((err: Error, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
    res.status(400).json({ error: err.message || 'Unexpected server error' });
  });

  return app;
}

if (process.env.VITEST !== 'true' && process.env.VAMSHA_EMBEDDED !== 'true' && process.env.VERCEL !== '1') {
  const port = Number(process.env.PORT || 4000);
  const app = createApp();
  app.listen(port, () => {
    console.log(`Vamsha API server running on http://localhost:${port}`);
  });
}
