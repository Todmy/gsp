/**
 * Tests for duration estimator
 */

import { describe, it, expect } from 'vitest';
import { estimateDurationExact } from './estimator';
import type { EstimatorConfig } from './types';

const defaultConfig: EstimatorConfig = {
  base_minutes: 15,
  minutes_per_10_lines: 1,
  max_minutes: 240,
  random_offset_minutes: 3,
};

describe('estimator', () => {
  describe('estimateDurationExact', () => {
    it('returns base duration for 0 lines', () => {
      const result = estimateDurationExact(0, defaultConfig);
      expect(result).toBe(15);
    });

    it('adds time for lines changed', () => {
      // 100 lines = 10 * 1 minute = 10 extra minutes
      const result = estimateDurationExact(100, defaultConfig);
      expect(result).toBe(25); // 15 base + 10
    });

    it('caps at max duration', () => {
      // 3000 lines would be 300 minutes, but max is 240
      const result = estimateDurationExact(3000, defaultConfig);
      expect(result).toBe(240);
    });

    it('respects custom config', () => {
      const customConfig: EstimatorConfig = {
        base_minutes: 5,
        minutes_per_10_lines: 2,
        max_minutes: 60,
        random_offset_minutes: 0,
      };
      // 50 lines = 5 * 2 = 10 extra
      const result = estimateDurationExact(50, customConfig);
      expect(result).toBe(15); // 5 base + 10
    });

    it('handles partial line counts', () => {
      // 15 lines = floor(15/10) * 1 = 1 extra
      const result = estimateDurationExact(15, defaultConfig);
      expect(result).toBe(16); // 15 base + 1
    });
  });
});
