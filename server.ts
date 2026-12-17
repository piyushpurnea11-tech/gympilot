import express from 'express';
import path from 'node:path';
import { eq } from 'drizzle-orm';
import { db } from './src/db/index.ts';
import { memberPhotos } from './src/db/schema.ts';
import { requireAuth, type AuthRequest } from './src/middleware/auth.ts';
import { requireParamInt } from './src/server/helpers.ts';
import { authRouter } from './src/server/routes/authRoutes.ts';
import { agencyRouter } from './src/server/routes/agencyRoutes.ts';
import { gymRouter } from './src/server/routes/gymRoutes.ts';
import { publicRouter } from './src/server/routes/publicRoutes.ts';

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);

  // Allow large payloads for captured/uploaded member photos (up to 8MB)
  app.use(express.json({ limit: '8mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok' });
  });

  app.use('/api/auth', authRouter);
  app.use('/api/agency', agencyRouter);
  app.use('/api/gym', gymRouter);
  app.use('/api/public', publicRouter);

  // Protected tenant-scoped member & fitness photo endpoint (never exposed publicly)
  app.get('/api/photos/:id', requireAuth, async (req: AuthRequest, res) => {
    try {
      const photoId = requireParamInt(req.params['id']);
      if (!photoId) {
        res.status(400).json({ error: 'Invalid photo ID' });
        return;
      }

      const [photo] = await db
        .select()
        .from(memberPhotos)
        .where(eq(memberPhotos.id, photoId))
        .limit(1);

      if (!photo) {
        res.status(404).json({ error: 'Photo not found' });
        return;
      }

      const caller = req.authUser!;
      if (caller.role !== 'SUPER_ADMIN' && caller.gymId !== photo.gymId) {
        res.status(403).json({ error: 'Forbidden: Cross-gym photo access denied' });
        return;
      }

      const buffer = Buffer.from(photo.dataBase64, 'base64');
      res.setHeader('Content-Type', photo.mimeType || 'image/jpeg');
      res.setHeader('Cache-Control', 'private, no-store');
      res.send(buffer);
    } catch (err) {
      console.error('Photo retrieval error:', err);
      res.status(500).json({ error: 'Unable to serve photo' });
    }
  });

  app.all('/api/*', (_req, res) => {
    res.status(404).json({ error: 'API endpoint not found' });
  });

  const isProd = process.env['NODE_ENV'] === 'production';
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  const port = Number(process.env['PORT'] || 3000);
  app.listen(port, '0.0.0.0', () => {
    console.log(`PR CREATIONS Gym Platform running on http://0.0.0.0:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
