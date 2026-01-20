/**
 * Logs routes - Operation history
 */

import { Router, Request, Response } from 'express';
import { getLogs, getLogsByCommit } from '../../core/db.js';

const router = Router();

/**
 * GET /api/logs - Get operation logs
 */
router.get('/', (req: Request, res: Response) => {
  const limit = parseInt((req.query.limit as string) || '100', 10);
  const commitId = req.query.commit_id ? parseInt(req.query.commit_id as string, 10) : undefined;

  const logs = commitId ? getLogsByCommit(commitId) : getLogs(limit);

  res.json(logs);
});

export default router;
