
export type OptimizationMode = 'manual' | 'automatic';

export interface OptimizationSettings {
  optimizationMode: OptimizationMode;
  memoryTrigger: number;
  memoryTarget: number;
  minimumInactivity: number;
  cooldownMinutes: number;
  maxTabsPerCycle: number;
  lastOptimizationAt?: number;
}

export const DEFAULT_OPTIMIZATION_SETTINGS: OptimizationSettings = {
  optimizationMode: 'manual',
  memoryTrigger: 85,
  memoryTarget: 70,
  minimumInactivity: 30,
  cooldownMinutes: 5,
  maxTabsPerCycle: 1,
};

function isValidInteger(
  value: unknown,
  minimum: number,
  maximum: number
): value is number {
  return (
    typeof value === 'number' &&
    Number.isInteger(value) &&
    value >= minimum &&
    value <= maximum
  );
}

export function normalizeOptimizationSettings(
  stored: Record<string, unknown>
): OptimizationSettings {
  const defaults = DEFAULT_OPTIMIZATION_SETTINGS;

  const optimizationMode: OptimizationMode =
    stored.optimizationMode === 'automatic'
      ? 'automatic'
      : 'manual';

  const memoryTrigger = isValidInteger(
    stored.memoryTrigger,
    50,
    99
  )
    ? stored.memoryTrigger
    : defaults.memoryTrigger;

  let memoryTarget = isValidInteger(
    stored.memoryTarget,
    30,
    90
  )
    ? stored.memoryTarget
    : defaults.memoryTarget;

  // The target must always be lower than the trigger.
  if (memoryTarget >= memoryTrigger) {
    memoryTarget = Math.min(
      defaults.memoryTarget,
      memoryTrigger - 1
    );
  }

  const minimumInactivity = isValidInteger(
    stored.minimumInactivity,
    5,
    1440
  )
    ? stored.minimumInactivity
    : defaults.minimumInactivity;

  const cooldownMinutes = isValidInteger(
    stored.cooldownMinutes,
    1,
    60
  )
    ? stored.cooldownMinutes
    : defaults.cooldownMinutes;

  const maxTabsPerCycle = isValidInteger(
    stored.maxTabsPerCycle,
    1,
    3
  )
    ? stored.maxTabsPerCycle
    : defaults.maxTabsPerCycle;

  const lastOptimizationAt =
    typeof stored.lastOptimizationAt === 'number' &&
    Number.isFinite(stored.lastOptimizationAt) &&
    stored.lastOptimizationAt >= 0
      ? stored.lastOptimizationAt
      : undefined;

  return {
    optimizationMode,
    memoryTrigger,
    memoryTarget,
    minimumInactivity,
    cooldownMinutes,
    maxTabsPerCycle,
    lastOptimizationAt,
  };
}
