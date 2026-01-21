/**
 * Scheduler logic for calculating push times based on work schedule
 */

import { getConfig } from './db.js';
import type { WorkConfig, Break } from './types.js';

/**
 * Get work schedule configuration from database
 */
export function getWorkConfig(): WorkConfig {
  const workDaysStr = getConfig('work_days') || '[1,2,3,4,5]';
  const breaksStr = getConfig('breaks') || '[]';

  return {
    work_start: getConfig('work_start') || '09:00',
    work_end: getConfig('work_end') || '18:00',
    work_days: JSON.parse(workDaysStr) as number[],
    breaks: JSON.parse(breaksStr) as Break[],
  };
}

/**
 * Parse time string (HH:MM) to minutes since midnight
 */
export function parseTimeToMinutes(time: string): number {
  const [hours, minutes] = time.split(':').map(Number);
  return (hours ?? 0) * 60 + (minutes ?? 0);
}

/**
 * Convert minutes since midnight to time string (HH:MM)
 */
export function minutesToTimeString(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return `${h.toString().padStart(2, '0')}:${m.toString().padStart(2, '0')}`;
}

/**
 * Check if a given time (minutes since midnight) falls within a break
 */
function isInBreak(minutes: number, breaks: Break[]): Break | null {
  for (const brk of breaks) {
    const start = parseTimeToMinutes(brk.start);
    const end = parseTimeToMinutes(brk.end);
    if (minutes >= start && minutes < end) {
      return brk;
    }
  }
  return null;
}

/**
 * Check if the given date is a work day
 */
export function isWorkDay(date: Date, config: WorkConfig): boolean {
  return config.work_days.includes(date.getDay());
}

/**
 * Check if the given date/time is during work hours
 */
export function isWorkTime(date: Date, config: WorkConfig): boolean {
  if (!isWorkDay(date, config)) {
    return false;
  }

  const minutes = date.getHours() * 60 + date.getMinutes();
  const startMinutes = parseTimeToMinutes(config.work_start);
  const endMinutes = parseTimeToMinutes(config.work_end);

  if (minutes < startMinutes || minutes >= endMinutes) {
    return false;
  }

  if (isInBreak(minutes, config.breaks)) {
    return false;
  }

  return true;
}

/**
 * Get the next work time start from a given date
 * If already in work time, returns the same date
 */
function getNextWorkTimeStart(date: Date, config: WorkConfig): Date {
  const result = new Date(date);

  // If we're already in work time, return as-is
  if (isWorkTime(result, config)) {
    return result;
  }

  const minutes = result.getHours() * 60 + result.getMinutes();
  const startMinutes = parseTimeToMinutes(config.work_start);
  const endMinutes = parseTimeToMinutes(config.work_end);

  // If before work hours on a work day, jump to start
  if (isWorkDay(result, config) && minutes < startMinutes) {
    result.setHours(Math.floor(startMinutes / 60), startMinutes % 60, 0, 0);
    return result;
  }

  // If in a break during work hours, jump to end of break
  if (isWorkDay(result, config) && minutes >= startMinutes && minutes < endMinutes) {
    const brk = isInBreak(minutes, config.breaks);
    if (brk) {
      const breakEnd = parseTimeToMinutes(brk.end);
      result.setHours(Math.floor(breakEnd / 60), breakEnd % 60, 0, 0);
      return result;
    }
  }

  // Otherwise, find next work day and set to work start
  do {
    result.setDate(result.getDate() + 1);
  } while (!isWorkDay(result, config));

  result.setHours(Math.floor(startMinutes / 60), startMinutes % 60, 0, 0);
  return result;
}

/**
 * Add work minutes to a date, accounting for breaks and non-work times
 */
function addWorkMinutes(start: Date, minutes: number, config: WorkConfig): Date {
  let result = new Date(start);
  let remainingMinutes = minutes;

  // Make sure we start at a valid work time
  result = getNextWorkTimeStart(result, config);

  while (remainingMinutes > 0) {
    const currentMinutes = result.getHours() * 60 + result.getMinutes();
    const endMinutes = parseTimeToMinutes(config.work_end);

    // Check if we're in a break
    const brk = isInBreak(currentMinutes, config.breaks);
    if (brk) {
      // Jump to end of break
      const breakEnd = parseTimeToMinutes(brk.end);
      result.setHours(Math.floor(breakEnd / 60), breakEnd % 60, 0, 0);
      continue;
    }

    // Find next break or end of work day
    let nextBoundary = endMinutes;
    for (const b of config.breaks) {
      const breakStart = parseTimeToMinutes(b.start);
      if (breakStart > currentMinutes && breakStart < nextBoundary) {
        nextBoundary = breakStart;
      }
    }

    // How many minutes until next boundary?
    const minutesTillBoundary = nextBoundary - currentMinutes;

    if (remainingMinutes <= minutesTillBoundary) {
      // We can complete within this work segment
      result = new Date(result.getTime() + remainingMinutes * 60 * 1000);
      remainingMinutes = 0;
    } else {
      // Move to boundary and continue
      remainingMinutes -= minutesTillBoundary;
      result.setHours(Math.floor(nextBoundary / 60), nextBoundary % 60, 0, 0);

      // If we hit end of work day, move to next work day
      if (nextBoundary === endMinutes) {
        result = getNextWorkTimeStart(result, config);
      }
    }
  }

  return result;
}

/**
 * Calculate the next push time for a commit
 *
 * @param start - Start time (defaults to now)
 * @param durationMinutes - Duration of the commit in minutes
 * @param config - Work schedule configuration
 * @returns The calculated push time
 */
export function calculateNextPushTime(
  start: Date = new Date(),
  durationMinutes: number,
  config?: WorkConfig
): Date {
  const cfg = config || getWorkConfig();

  // Start from the next valid work time
  const workStart = getNextWorkTimeStart(start, cfg);

  // Add the duration
  return addWorkMinutes(workStart, durationMinutes, cfg);
}

/**
 * Calculate scheduled times for a sequence of commits
 * Adds random offset (±2 minutes) to make times look more natural
 *
 * @param startTime - When to start scheduling from
 * @param durations - Array of durations in minutes
 * @param config - Work schedule configuration
 * @returns Array of scheduled times
 */
export function scheduleCommits(
  startTime: Date,
  durations: number[],
  config?: WorkConfig
): Date[] {
  const cfg = config || getWorkConfig();
  const times: Date[] = [];

  let currentTime = startTime;

  for (const duration of durations) {
    const pushTime = calculateNextPushTime(currentTime, duration, cfg);

    // Add random offset (±2 minutes) for natural-looking times
    const randomOffset = Math.floor(Math.random() * 5) - 2; // -2 to +2 minutes
    const randomSeconds = Math.floor(Math.random() * 60); // 0-59 seconds
    const adjustedTime = new Date(pushTime.getTime() + randomOffset * 60000 + randomSeconds * 1000);

    times.push(adjustedTime);
    currentTime = pushTime; // Use unadjusted time for next calculation to maintain proper spacing
  }

  return times;
}

/**
 * Get work minutes remaining in the current day
 */
export function getWorkMinutesRemaining(date: Date, config?: WorkConfig): number {
  const cfg = config || getWorkConfig();

  if (!isWorkDay(date, cfg)) {
    return 0;
  }

  const currentMinutes = date.getHours() * 60 + date.getMinutes();
  const endMinutes = parseTimeToMinutes(cfg.work_end);

  if (currentMinutes >= endMinutes) {
    return 0;
  }

  let remaining = endMinutes - currentMinutes;

  // Subtract breaks that are still coming
  for (const brk of cfg.breaks) {
    const breakStart = parseTimeToMinutes(brk.start);
    const breakEnd = parseTimeToMinutes(brk.end);

    if (breakEnd > currentMinutes && breakStart < endMinutes) {
      const effectiveStart = Math.max(breakStart, currentMinutes);
      const effectiveEnd = Math.min(breakEnd, endMinutes);
      remaining -= (effectiveEnd - effectiveStart);
    }
  }

  return Math.max(0, remaining);
}
