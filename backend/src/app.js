import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import { env } from './config/env.js';
import { prisma } from './config/prisma.js';
import routes from './routes/index.js';
import { errorHandler, notFound } from './middleware/error.js';

export function createApp() {
  const app = express();
  app.set('trust proxy', 1); // behind Render's proxy
  app.use(helmet());
  app.use(
    cors({
      origin(origin, cb) {
        // no Origin header = curl / server-to-server; otherwise it must be on the allow-list
        if (!origin || env.frontendUrls.includes(origin)) return cb(null, true);
        cb(new Error(`Origin ${origin} not allowed by CORS`));
      },
    })
  );
  app.use(express.json({ limit: '100kb' }));
  if (!env.isTest) app.use(morgan(env.isProd ? 'combined' : 'dev'));

  app.get('/health', async (_req, res) => {
    try {
      await prisma.$queryRaw`SELECT 1`;
      res.json({ status: 'ok', uptime: process.uptime() });
    } catch {
      res.status(503).json({ status: 'db_unavailable' });
    }
  });
  app.get('/', (_req, res) => res.json({ name: 'Delivery Management Console API', health: '/health' }));

  app.use('/api', routes);
  app.use(notFound);
  app.use(errorHandler);
  return app;
}
