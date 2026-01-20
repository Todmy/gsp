/**
 * Config routes - Work schedule configuration
 */

import { Router, Request, Response } from 'express';
import { setConfig, getAllConfig } from '../../core/db.js';
import type { WorkConfig, EstimatorConfig, Break } from '../../core/types.js';

const router = Router();

/**
 * GET /api/config - Get all configuration
 */
router.get('/', (_req: Request, res: Response) => {
  const allConfig = getAllConfig();
  const configMap: Record<string, string> = {};

  for (const row of allConfig) {
    configMap[row.key] = row.value;
  }

  // Parse into structured format
  const config = {
    work_start: configMap['work_start'] || '09:00',
    work_end: configMap['work_end'] || '18:00',
    work_days: JSON.parse(configMap['work_days'] || '[1,2,3,4,5]') as number[],
    breaks: JSON.parse(configMap['breaks'] || '[]') as Break[],
    base_minutes: parseInt(configMap['base_minutes'] || '15', 10),
    minutes_per_10_lines: parseInt(configMap['minutes_per_10_lines'] || '1', 10),
    max_minutes: parseInt(configMap['max_minutes'] || '240', 10),
    random_offset_minutes: parseInt(configMap['random_offset_minutes'] || '3', 10),
  };

  res.json(config);
});

/**
 * PATCH /api/config - Update configuration
 */
router.patch('/', (req: Request, res: Response) => {
  const updates: Partial<WorkConfig & EstimatorConfig> = req.body;

  // Validate and update work schedule
  if (updates.work_start !== undefined) {
    if (!/^\d{2}:\d{2}$/.test(updates.work_start)) {
      res.status(400).json({ error: 'work_start must be in HH:MM format' });
      return;
    }
    setConfig('work_start', updates.work_start);
  }

  if (updates.work_end !== undefined) {
    if (!/^\d{2}:\d{2}$/.test(updates.work_end)) {
      res.status(400).json({ error: 'work_end must be in HH:MM format' });
      return;
    }
    setConfig('work_end', updates.work_end);
  }

  if (updates.work_days !== undefined) {
    if (!Array.isArray(updates.work_days) || !updates.work_days.every((d) => typeof d === 'number' && d >= 0 && d <= 6)) {
      res.status(400).json({ error: 'work_days must be array of numbers 0-6' });
      return;
    }
    setConfig('work_days', JSON.stringify(updates.work_days));
  }

  if (updates.breaks !== undefined) {
    if (!Array.isArray(updates.breaks)) {
      res.status(400).json({ error: 'breaks must be an array' });
      return;
    }
    for (const brk of updates.breaks) {
      if (!brk.name || !brk.start || !brk.end) {
        res.status(400).json({ error: 'Each break must have name, start, and end' });
        return;
      }
      if (!/^\d{2}:\d{2}$/.test(brk.start) || !/^\d{2}:\d{2}$/.test(brk.end)) {
        res.status(400).json({ error: 'Break start and end must be in HH:MM format' });
        return;
      }
    }
    setConfig('breaks', JSON.stringify(updates.breaks));
  }

  // Validate and update estimator config
  if (updates.base_minutes !== undefined) {
    if (typeof updates.base_minutes !== 'number' || updates.base_minutes < 1) {
      res.status(400).json({ error: 'base_minutes must be a positive number' });
      return;
    }
    setConfig('base_minutes', String(updates.base_minutes));
  }

  if (updates.minutes_per_10_lines !== undefined) {
    if (typeof updates.minutes_per_10_lines !== 'number' || updates.minutes_per_10_lines < 0) {
      res.status(400).json({ error: 'minutes_per_10_lines must be a non-negative number' });
      return;
    }
    setConfig('minutes_per_10_lines', String(updates.minutes_per_10_lines));
  }

  if (updates.max_minutes !== undefined) {
    if (typeof updates.max_minutes !== 'number' || updates.max_minutes < 1) {
      res.status(400).json({ error: 'max_minutes must be a positive number' });
      return;
    }
    setConfig('max_minutes', String(updates.max_minutes));
  }

  if (updates.random_offset_minutes !== undefined) {
    if (typeof updates.random_offset_minutes !== 'number' || updates.random_offset_minutes < 0) {
      res.status(400).json({ error: 'random_offset_minutes must be a non-negative number' });
      return;
    }
    setConfig('random_offset_minutes', String(updates.random_offset_minutes));
  }

  // Return updated config
  const allConfig = getAllConfig();
  const configMap: Record<string, string> = {};

  for (const row of allConfig) {
    configMap[row.key] = row.value;
  }

  const config = {
    work_start: configMap['work_start'] || '09:00',
    work_end: configMap['work_end'] || '18:00',
    work_days: JSON.parse(configMap['work_days'] || '[1,2,3,4,5]') as number[],
    breaks: JSON.parse(configMap['breaks'] || '[]') as Break[],
    base_minutes: parseInt(configMap['base_minutes'] || '15', 10),
    minutes_per_10_lines: parseInt(configMap['minutes_per_10_lines'] || '1', 10),
    max_minutes: parseInt(configMap['max_minutes'] || '240', 10),
    random_offset_minutes: parseInt(configMap['random_offset_minutes'] || '3', 10),
  };

  res.json(config);
});

export default router;
