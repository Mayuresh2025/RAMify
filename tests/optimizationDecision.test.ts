
import { describe, it, expect } from 'vitest';

import {
  evaluateOptimizationDecision,
} from '../services/optimizationDecision.service';

import {
  DEFAULT_OPTIMIZATION_SETTINGS,
  type OptimizationSettings,
} from '../services/optimizationSettings.service';

const NOW = 1_796_900_000_000;

function createSettings(
  overrides: Partial<OptimizationSettings> = {}
): OptimizationSettings {
  return {
    ...DEFAULT_OPTIMIZATION_SETTINGS,
    optimizationMode: 'automatic',
    ...overrides,
  };
}

function evaluate(
  overrides: {
    settings?: Partial<OptimizationSettings>;
    memoryPercentage?: number;
    now?: number;
    eligibleCandidateCount?: number;
    skipCooldown?: boolean;
  } = {}
) {
  return evaluateOptimizationDecision({
    settings: createSettings(overrides.settings),
    memoryPercentage: overrides.memoryPercentage ?? 90,
    now: overrides.now ?? NOW,
    eligibleCandidateCount:
      overrides.eligibleCandidateCount ?? 2,
    skipCooldown: overrides.skipCooldown,
  });
}

describe('Optimization Decision Service', () => {
  it('blocks optimization in manual mode', () => {
    const result = evaluate({
      settings: { optimizationMode: 'manual' },
    });

    expect(result.shouldOptimize).toBe(false);
    expect(result.reason).toBe('manual-mode');
  });

  it('rejects invalid memory readings', () => {
    const result = evaluate({
      memoryPercentage: 150,
    });

    expect(result.shouldOptimize).toBe(false);
    expect(result.reason).toBe('invalid-memory-data');
  });

  it('rejects negative memory readings', () => {
    const result = evaluate({
      memoryPercentage: -10,
    });

    expect(result.reason).toBe('invalid-memory-data');
  });

  it('blocks optimization when cooldown is active', () => {
    const result = evaluate({
      settings: {
        lastOptimizationAt: NOW - 2 * 60 * 1000,
        cooldownMinutes: 5,
      },
    });

    expect(result.shouldOptimize).toBe(false);
    expect(result.reason).toBe('cooldown-active');
  });

  it('allows subsequent tabs within the same cycle to bypass cooldown', () => {
    const result = evaluate({
      settings: {
        lastOptimizationAt: NOW - 1 * 60 * 1000,
        cooldownMinutes: 5,
      },
      skipCooldown: true,
    });

    expect(result.shouldOptimize).toBe(true);
    expect(result.reason).toBe('optimization-approved');
  });

  it('still blocks optimization when memory target is reached even when cooldown is skipped', () => {
    const result = evaluate({
      memoryPercentage: 70,
      settings: {
        memoryTrigger: 85,
        memoryTarget: 70,
        lastOptimizationAt: NOW,
      },
      skipCooldown: true,
    });

    expect(result.shouldOptimize).toBe(false);
    expect(result.reason).toBe('memory-target-reached');
  });

  it('does not optimize below the memory trigger', () => {
    const result = evaluate({
      memoryPercentage: 80,
      settings: {
        memoryTrigger: 85,
        memoryTarget: 70,
      },
    });

    expect(result.shouldOptimize).toBe(false);
    expect(result.reason).toBe('memory-below-trigger');
  });

  it('blocks optimization when no eligible tabs exist', () => {
    const result = evaluate({
      memoryPercentage: 90,
      eligibleCandidateCount: 0,
    });

    expect(result.shouldOptimize).toBe(false);
    expect(result.reason).toBe('no-eligible-tabs');
  });

  it('approves optimization when all safety conditions pass', () => {
    const result = evaluate({
      memoryPercentage: 90,
      eligibleCandidateCount: 2,
    });

    expect(result.shouldOptimize).toBe(true);
    expect(result.reason).toBe('optimization-approved');
  });

  it('rejects an invalid candidate count', () => {
    const result = evaluate({
      eligibleCandidateCount: -1,
    });

    expect(result.shouldOptimize).toBe(false);
    expect(result.reason).toBe('invalid-memory-data');
  });

  it('rejects a non-integer candidate count', () => {
    const result = evaluate({
      eligibleCandidateCount: 1.5,
    });

    expect(result.reason).toBe('invalid-memory-data');
  });
});
