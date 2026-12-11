
import type { OptimizationSettings } from './optimizationSettings.service';

export type OptimizationDecisionReason =
  | 'manual-mode'
  | 'invalid-memory-data'
  | 'cooldown-active'
  | 'memory-target-reached'
  | 'memory-below-trigger'
  | 'no-eligible-tabs'
  | 'optimization-approved';

export interface OptimizationDecision {
  shouldOptimize: boolean;
  reason: OptimizationDecisionReason;
}

interface OptimizationDecisionInput {
  settings: OptimizationSettings;
  memoryPercentage: number;
  now: number;
  eligibleCandidateCount: number;
  skipCooldown?: boolean;
}

export function evaluateOptimizationDecision(
  input: OptimizationDecisionInput
): OptimizationDecision {
  const {
    settings,
    memoryPercentage,
    now,
    eligibleCandidateCount,
    skipCooldown = false,
  } = input;

  if (settings.optimizationMode !== 'automatic') {
    return {
      shouldOptimize: false,
      reason: 'manual-mode',
    };
  }

  if (
    !Number.isFinite(memoryPercentage) ||
    memoryPercentage < 0 ||
    memoryPercentage > 100 ||
    !Number.isFinite(now) ||
    !Number.isInteger(eligibleCandidateCount) ||
    eligibleCandidateCount < 0
  ) {
    return {
      shouldOptimize: false,
      reason: 'invalid-memory-data',
    };
  }

  if (memoryPercentage <= settings.memoryTarget) {
    return {
      shouldOptimize: false,
      reason: 'memory-target-reached',
    };
  }

  // Cooldown is checked once per optimization cycle.
  // Subsequent tabs in the same cycle can bypass it.
  if (!skipCooldown) {
    const lastOptimizationAt = settings.lastOptimizationAt ?? 0;
    const cooldownMs = settings.cooldownMinutes * 60 * 1000;

    if (
      now - lastOptimizationAt >= 0 &&
      now - lastOptimizationAt < cooldownMs
    ) {
      return {
        shouldOptimize: false,
        reason: 'cooldown-active',
      };
    }
  }

  if (memoryPercentage < settings.memoryTrigger) {
    return {
      shouldOptimize: false,
      reason: 'memory-below-trigger',
    };
  }

  if (eligibleCandidateCount === 0) {
    return {
      shouldOptimize: false,
      reason: 'no-eligible-tabs',
    };
  }

  return {
    shouldOptimize: true,
    reason: 'optimization-approved',
  };
}

