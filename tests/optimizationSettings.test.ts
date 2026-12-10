
import { describe, it, expect } from 'vitest';

import {
  normalizeOptimizationSettings,
  DEFAULT_OPTIMIZATION_SETTINGS,
} from '../services/optimizationSettings.service';

describe('Optimization Settings Service', () => {
  it('uses default settings when storage is empty', () => {
    const result = normalizeOptimizationSettings({});

    expect(result).toEqual({
      ...DEFAULT_OPTIMIZATION_SETTINGS,
      lastOptimizationAt: undefined,
    });
  });

  it('accepts valid automatic optimization settings', () => {
    const result = normalizeOptimizationSettings({
      optimizationMode: 'automatic',
      memoryTrigger: 90,
      memoryTarget: 65,
      minimumInactivity: 45,
      cooldownMinutes: 10,
      maxTabsPerCycle: 3,
    });

    expect(result.optimizationMode).toBe('automatic');
    expect(result.memoryTrigger).toBe(90);
    expect(result.memoryTarget).toBe(65);
    expect(result.minimumInactivity).toBe(45);
    expect(result.cooldownMinutes).toBe(10);
    expect(result.maxTabsPerCycle).toBe(3);
  });

  it('falls back to manual mode for an invalid mode', () => {
    const result = normalizeOptimizationSettings({
      optimizationMode: 'invalid',
    });

    expect(result.optimizationMode).toBe('manual');
  });

  it('replaces invalid memory trigger values', () => {
    const result = normalizeOptimizationSettings({
      memoryTrigger: 120,
    });

    expect(result.memoryTrigger).toBe(
      DEFAULT_OPTIMIZATION_SETTINGS.memoryTrigger
    );
  });

  it('replaces invalid memory target values', () => {
    const result = normalizeOptimizationSettings({
      memoryTarget: 10,
    });

    expect(result.memoryTarget).toBe(
      DEFAULT_OPTIMIZATION_SETTINGS.memoryTarget
    );
  });

  it('ensures memory target is lower than memory trigger', () => {
    const result = normalizeOptimizationSettings({
      memoryTrigger: 80,
      memoryTarget: 90,
    });

    expect(result.memoryTarget).toBeLessThan(
      result.memoryTrigger
    );
  });

  it('validates minimum inactivity', () => {
    const result = normalizeOptimizationSettings({
      minimumInactivity: -10,
    });

    expect(result.minimumInactivity).toBe(
      DEFAULT_OPTIMIZATION_SETTINGS.minimumInactivity
    );
  });

  it('validates cooldown duration', () => {
    const result = normalizeOptimizationSettings({
      cooldownMinutes: 0,
    });

    expect(result.cooldownMinutes).toBe(
      DEFAULT_OPTIMIZATION_SETTINGS.cooldownMinutes
    );
  });

  it('restricts maximum tabs per cycle to 1–3', () => {
    const result = normalizeOptimizationSettings({
      maxTabsPerCycle: 10,
    });

    expect(result.maxTabsPerCycle).toBe(
      DEFAULT_OPTIMIZATION_SETTINGS.maxTabsPerCycle
    );
  });

  it('rejects decimal values for integer settings', () => {
    const result = normalizeOptimizationSettings({
      memoryTrigger: 85.5,
      minimumInactivity: 30.5,
      cooldownMinutes: 5.5,
      maxTabsPerCycle: 1.5,
    });

    expect(result.memoryTrigger).toBe(85);
    expect(result.minimumInactivity).toBe(30);
    expect(result.cooldownMinutes).toBe(5);
    expect(result.maxTabsPerCycle).toBe(1);
  });

  it('preserves a valid optimization timestamp', () => {
    const timestamp = 1796900000000;

    const result = normalizeOptimizationSettings({
      lastOptimizationAt: timestamp,
    });

    expect(result.lastOptimizationAt).toBe(timestamp);
  });

  it('rejects invalid optimization timestamps', () => {
    const result = normalizeOptimizationSettings({
      lastOptimizationAt: -100,
    });

    expect(result.lastOptimizationAt).toBeUndefined();
  });
});
