/**
 * Express API server setup
 */

import express, { Express, Request, Response, NextFunction } from 'express';
import cors from 'cors';
import path from 'path';
import fs from 'fs';
import { initDb } from '../core/db.js';
import { GspError } from '../core/errors.js';
import stateRoutes from './routes/state.js';
import projectsRoutes from './routes/projects.js';
import featuresRoutes from './routes/features.js';
import commitsRoutes from './routes/commits.js';
import configRoutes from './routes/config.js';
import logsRoutes from './routes/logs.js';
import filesystemRoutes from './routes/filesystem.js';
import { startScheduler } from './routes/state.js';

/**
 * Find the web assets directory
 * Checks multiple locations for portability:
 * 1. dist/web (development/npm build)
 * 2. web (alongside binary)
 * 3. ../web (binary in bin folder)
 */
function findWebDir(): string | null {
  const candidates = [
    path.join(process.cwd(), 'dist', 'web'),
    path.join(process.cwd(), 'web'),
    path.join(path.dirname(process.argv[1] || ''), 'web'),
    path.join(path.dirname(process.argv[1] || ''), '..', 'web'),
  ];

  for (const dir of candidates) {
    if (fs.existsSync(path.join(dir, 'index.html'))) {
      return dir;
    }
  }
  return null;
}

export interface ServerOptions {
  port?: number;
  dbPath?: string;
}

/**
 * Create and configure Express app
 */
export function createApp(): Express {
  const app = express();

  // Middleware
  app.use(cors());
  app.use(express.json());

  // API routes
  app.use('/api/state', stateRoutes);
  app.use('/api/projects', projectsRoutes);
  app.use('/api/features', featuresRoutes);
  app.use('/api/commits', commitsRoutes);
  app.use('/api/config', configRoutes);
  app.use('/api/logs', logsRoutes);
  app.use('/api/filesystem', filesystemRoutes);

  // Health check
  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ status: 'ok', timestamp: new Date().toISOString() });
  });

  // Error handler
  app.use((err: Error, _req: Request, res: Response, _next: NextFunction) => {
    console.error('API Error:', err);

    if (err instanceof GspError) {
      res.status(400).json({
        error: err.message,
        type: err.name,
      });
      return;
    }

    res.status(500).json({
      error: 'Internal server error',
      details: process.env.NODE_ENV === 'development' ? err.message : undefined,
    });
  });

  // Serve static web UI (if available)
  const webDir = findWebDir();
  if (webDir) {
    app.use(express.static(webDir));
    // SPA fallback - serve index.html for non-API routes
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(webDir, 'index.html'));
    });
  } else {
    // 404 handler when no web UI is available
    app.use((_req: Request, res: Response) => {
      res.status(404).json({ error: 'Not found. Web UI not available - run from project directory or place web/ folder alongside binary.' });
    });
  }

  return app;
}

/**
 * Start the server
 */
export function startServer(options: ServerOptions = {}): void {
  const port = options.port || 3847;

  // Initialize database
  initDb(options.dbPath);

  // Create and start app
  const app = createApp();

  app.listen(port, () => {
    console.log(`GSP server running at http://localhost:${port}`);
    console.log(`API available at http://localhost:${port}/api`);

    // Start background scheduler (checks every 30 seconds)
    startScheduler(30000);
  });
}

export default createApp;
