/**
 * Tests for scheduler
 */

import { describe, it, expect } from 'vitest';
import {
  parseTimeToMinutes,
  minutesToTimeString,
  isWorkDay,
  isWorkTime,
  calculateNextPushTime,
} from './scheduler';
import type { WorkConfig } from './types';

const workConfig: WorkConfig = {
  work_start: '09:00',
  work_end: '18:00',
  work_days: [1, 2, 3, 4, 5], // Monday - Friday
  breaks: [{ name: 'Lunch', start: '12:00', end: '13:00' }],
};

describe('scheduler', () => {
  describe('parseTimeToMinutes', () => {
    it('parses midnight', () => {
      expect(parseTimeToMinutes('00:00')).toBe(0);
    });

    it('parses morning time', () => {
      expect(parseTimeToMinutes('09:30')).toBe(570); // 9*60 + 30
    });

    it('parses afternoon time', () => {
      expect(parseTimeToMinutes('14:45')).toBe(885); // 14*60 + 45
    });
  });

  describe('minutesToTimeString', () => {
    it('converts midnight', () => {
      expect(minutesToTimeString(0)).toBe('00:00');
    });

    it('converts morning time', () => {
      expect(minutesToTimeString(570)).toBe('09:30');
    });

    it('pads single digits', () => {
      expect(minutesToTimeString(65)).toBe('01:05');
    });
  });

  describe('isWorkDay', () => {
    it('returns true for Monday', () => {
      const monday = new Date('2026-01-19T10:00:00'); // Monday
      expect(isWorkDay(monday, workConfig)).toBe(true);
    });

    it('returns false for Saturday', () => {
      const saturday = new Date('2026-01-24T10:00:00'); // Saturday
      expect(isWorkDay(saturday, workConfig)).toBe(false);
    });

    it('returns false for Sunday', () => {
      const sunday = new Date('2026-01-25T10:00:00'); // Sunday
      expect(isWorkDay(sunday, workConfig)).toBe(false);
    });
  });

  describe('isWorkTime', () => {
    it('returns true during work hours', () => {
      const monday10am = new Date('2026-01-19T10:00:00'); // Monday 10 AM
      expect(isWorkTime(monday10am, workConfig)).toBe(true);
    });

    it('returns false before work hours', () => {
      const monday8am = new Date('2026-01-19T08:00:00'); // Monday 8 AM
      expect(isWorkTime(monday8am, workConfig)).toBe(false);
    });

    it('returns false after work hours', () => {
      const monday7pm = new Date('2026-01-19T19:00:00'); // Monday 7 PM
      expect(isWorkTime(monday7pm, workConfig)).toBe(false);
    });

    it('returns false during lunch break', () => {
      const monday12pm = new Date('2026-01-19T12:30:00'); // Monday 12:30 PM
      expect(isWorkTime(monday12pm, workConfig)).toBe(false);
    });

    it('returns false on weekend', () => {
      const saturday = new Date('2026-01-24T10:00:00'); // Saturday
      expect(isWorkTime(saturday, workConfig)).toBe(false);
    });
  });

  describe('calculateNextPushTime', () => {
    it('adds duration during work hours', () => {
      const start = new Date('2026-01-19T10:00:00'); // Monday 10 AM
      const result = calculateNextPushTime(start, 30, workConfig);

      expect(result.getHours()).toBe(10);
      expect(result.getMinutes()).toBe(30);
    });

    it('skips lunch break', () => {
      const start = new Date('2026-01-19T11:30:00'); // Monday 11:30 AM
      // 30 minutes would go to 12:00, but we need to skip lunch until 13:00
      // Then add remaining time from there
      const result = calculateNextPushTime(start, 60, workConfig);

      expect(result.getHours()).toBe(13);
      expect(result.getMinutes()).toBe(30);
    });

    it('moves to next day when work ends', () => {
      const start = new Date('2026-01-19T17:30:00'); // Monday 5:30 PM
      // Only 30 minutes left today, need 60 minutes total
      const result = calculateNextPushTime(start, 60, workConfig);

      expect(result.getDate()).toBe(20); // Tuesday
      expect(result.getHours()).toBe(9);
      expect(result.getMinutes()).toBe(30);
    });

    it('skips weekend', () => {
      const friday5pm = new Date('2026-01-23T17:00:00'); // Friday 5 PM
      // Only 1 hour left on Friday, need 2 hours
      // Should skip to Monday
      const result = calculateNextPushTime(friday5pm, 120, workConfig);

      expect(result.getDay()).toBe(1); // Monday
    });
  });
});
