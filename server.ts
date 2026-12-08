import 'dotenv/config';
import express from 'express';
import path from 'node:path';
import fs from 'node:fs';
import { initDatabase } from './server/db.ts';
import { authRouter } from './server/routes/authRoutes.ts';
import { memberRouter } from './server/routes/memberRoutes.ts';
import { staffRouter } from './server/routes/staffRoutes.ts';
import { adminRouter } from './server/routes/adminRoutes.ts';

initDatabase();

const app = express();
app.set('trust proxy', 1);
app.use(express.json({ limit: '1mb' }));

// API routes
app.use('/api/auth', authRouter);
app.use('/api/member', memberRouter);
app.use('/api/staff', staffRouter);
app.use('/api/admin', adminRouter);

app.use('/api', (_req, res) => {
  res.status(404).json({ error: 'API endpoint not found' });
});

async function startServer() {
  const PORT = Number(process.env.PORT) || 3000;
  const isProd = process.env.NODE_ENV === 'production' && fs.existsSync(path.resolve(process.cwd(), 'dist'));

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`HIVE FITNESS server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();
