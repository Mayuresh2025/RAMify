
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
}

export function evaluateOptimizationDecision(
  input: OptimizationDecisionInput
): OptimizationDecision {
  const {
    settings,
    memoryPercentage,
    now,
    eligibleCandidateCount,
  } = input;

  // Never optimize in manual mode.
  if (settings.optimizationMode !== 'automatic') {
    return {
      shouldOptimize: false,
      reason: 'manual-mode',
    };
  }

  // Reject invalid memory readings and timestamps.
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

  // Stop if the configured memory target has already been reached.
  if (memoryPercentage <= settings.memoryTarget) {
    return {
      shouldOptimize: false,
      reason: 'memory-target-reached',
    };
  }

  // Enforce the cooldown period.
  const lastOptimizationAt =
    settings.lastOptimizationAt ?? 0;

  const cooldownMs =
    settings.cooldownMinutes * 60 * 1000;

  if (
    now - lastOptimizationAt >= 0 &&
    now - lastOptimizationAt < cooldownMs
  ) {
    return {
      shouldOptimize: false,
      reason: 'cooldown-active',
    };
  }

  // Only optimize when memory reaches the configured trigger.
  if (memoryPercentage < settings.memoryTrigger) {
    return {
      shouldOptimize: false,
      reason: 'memory-below-trigger',
    };
  }

  // Do nothing if there are no safe candidates.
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

