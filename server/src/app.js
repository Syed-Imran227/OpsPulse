import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import morgan from 'morgan';
import { getDbStatus } from './config/db.js';
import { env } from './config/env.js';
import { errorMiddleware } from './middleware/errorMiddleware.js';
import { notFoundMiddleware } from './middleware/notFoundMiddleware.js';
import analyticsRoutes from './routes/analyticsRoutes.js';
import authRoutes from './routes/authRoutes.js';
import incidentRoutes from './routes/incidentRoutes.js';
import runbookRoutes from './routes/runbookRoutes.js';

/**
 * Construct and configure the Express application instance.
 */
export function createApp() {
  const app = express();

  app.use(helmet());
  app.use(
    cors({
      origin:
        env.clientUrl === '*'
          ? true
          : [env.clientUrl, 'http://127.0.0.1:5173', 'http://localhost:5173'],
      credentials: true,
    }),
  );

  if (env.nodeEnv !== 'test') {
    app.use(morgan('dev'));
  }

  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (_req, res) => {
    const db = getDbStatus();
    const ok = db === 'connected';
    res.status(200).json({
      ok,
      status: ok ? 'healthy' : 'degraded',
      db,
    });
  });

  app.use('/api/auth', authRoutes);
  app.use('/api/incidents', incidentRoutes);
  app.use('/api/runbooks', runbookRoutes);
  app.use('/api/analytics', analyticsRoutes);

  app.use(notFoundMiddleware);
  app.use(errorMiddleware);

  return app;
}
