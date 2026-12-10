
import type { ManagedTab } from './tabs.service';
import { isTabEligible } from './tabs.service';

/**
 * Selects tabs that are suitable for automatic optimization.
 *
 * Rules:
 * 1. Never select active, pinned, audible or discarded tabs.
 * 2. Reject tabs with invalid or future access timestamps.
 * 3. Require the configured minimum inactivity period.
 * 4. Prioritize the least recently accessed tabs.
 * 5. Respect the maximum number of tabs per optimization cycle.
 */
export function selectOptimizationCandidates(
  tabs: ManagedTab[],
  minimumInactivityMinutes: number,
  maxTabsPerCycle: number = 1,
  now: number = Date.now()
): ManagedTab[] {
  // Validate configuration.
  if (
    !Number.isFinite(minimumInactivityMinutes) ||
    minimumInactivityMinutes < 0 ||
    !Number.isInteger(maxTabsPerCycle) ||
    maxTabsPerCycle < 1 ||
    !Number.isFinite(now)
  ) {
    return [];
  }

  const minimumInactivityMs =
    minimumInactivityMinutes * 60 * 1000;

  const eligibleTabs = tabs.filter((tab) => {
    if (!isTabEligible(tab)) {
      return false;
    }

    const inactivityMs = now - tab.lastAccessed;

    return inactivityMs >= minimumInactivityMs;
  });

  // Oldest last-accessed timestamp comes first.
  eligibleTabs.sort(
    (a, b) => a.lastAccessed - b.lastAccessed
  );

  return eligibleTabs.slice(0, maxTabsPerCycle);
}
