/**
 * Duration estimation based on diff size
 */

import { getConfig } from './db.js';
import type { EstimatorConfig } from './types.js';

/**
 * Get estimator configuration from database
 */
export function getEstimatorConfig(): EstimatorConfig {
  return {
    base_minutes: parseInt(getConfig('base_minutes') || '15', 10),
    minutes_per_10_lines: parseInt(getConfig('minutes_per_10_lines') || '1', 10),
    max_minutes: parseInt(getConfig('max_minutes') || '240', 10),
    random_offset_minutes: parseInt(getConfig('random_offset_minutes') || '3', 10),
  };
}

/**
 * Estimate duration in minutes based on lines changed
 *
 * Formula:
 * duration = max(base, min(base + (lines / 10) * per_10_lines, max)) ± random_offset
 *
 * @param linesChanged - Total lines changed (insertions + deletions)
 * @param config - Estimator configuration (uses defaults if not provided)
 * @returns Estimated duration in minutes
 */
export function estimateDuration(
  linesChanged: number,
  config?: EstimatorConfig
): number {
  const cfg = config || getEstimatorConfig();

  // Calculate base duration from lines
  const lineMinutes = Math.floor(linesChanged / 10) * cfg.minutes_per_10_lines;
  let duration = cfg.base_minutes + lineMinutes;

  // Apply max cap
  duration = Math.min(duration, cfg.max_minutes);

  // Ensure at least base duration
  duration = Math.max(duration, cfg.base_minutes);

  // Apply random offset for natural-looking times
  const offset = Math.floor(Math.random() * (cfg.random_offset_minutes * 2 + 1)) - cfg.random_offset_minutes;
  duration = Math.max(1, duration + offset);

  return duration;
}

/**
 * Estimate duration without random offset (for testing/preview)
 */
export function estimateDurationExact(
  linesChanged: number,
  config?: EstimatorConfig
): number {
  const cfg = config || getEstimatorConfig();

  const lineMinutes = Math.floor(linesChanged / 10) * cfg.minutes_per_10_lines;
  let duration = cfg.base_minutes + lineMinutes;

  duration = Math.min(duration, cfg.max_minutes);
  duration = Math.max(duration, cfg.base_minutes);

  return duration;
}
