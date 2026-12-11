
import { getAllTabs } from '../services/tabs.service';
import { selectOptimizationCandidates } from '../services/optimization.service';

import {
  normalizeOptimizationSettings,
  type OptimizationSettings,
} from '../services/optimizationSettings.service';

import {
  evaluateOptimizationDecision,
} from '../services/optimizationDecision.service';

const OPTIMIZATION_ALARM = 'ramify-memory-check';

let optimizationRunning = false;

interface OptimizationLogEntry {
  timestamp: number;
  memoryBefore: number;
}

function sanitizeOptimizationLog(
  entry: unknown
): OptimizationLogEntry | null {
  if (typeof entry !== 'object' || entry === null) {
    return null;
  }

  const record = entry as Record<string, unknown>;

  if (
    typeof record.timestamp !== 'number' ||
    !Number.isFinite(record.timestamp) ||
    record.timestamp < 0 ||
    typeof record.memoryBefore !== 'number' ||
    !Number.isFinite(record.memoryBefore) ||
    record.memoryBefore < 0 ||
    record.memoryBefore > 100
  ) {
    return null;
  }

  return {
    timestamp: record.timestamp,
    memoryBefore: record.memoryBefore,
  };
}

async function getSettings(): Promise<OptimizationSettings> {
  const stored = await chrome.storage.local.get([
    'optimizationMode',
    'memoryTrigger',
    'memoryTarget',
    'minimumInactivity',
    'cooldownMinutes',
    'maxTabsPerCycle',
    'lastOptimizationAt',
  ]);

  return normalizeOptimizationSettings(
    stored as Record<string, unknown>
  );
}

function startMemoryMonitoring() {
  chrome.alarms.create(OPTIMIZATION_ALARM, {
    periodInMinutes: 1,
  });

  console.log('RAMify: Memory monitoring scheduled.');
}

async function getMemoryPercentage(): Promise<number> {
  const memory = await chrome.system.memory.getInfo();

  if (memory.capacity <= 0) {
    throw new Error('Unable to determine total system memory.');
  }

  return (
    ((memory.capacity - memory.availableCapacity) /
      memory.capacity) * 100
  );
}

async function runAutomaticOptimization() {
  if (optimizationRunning) return;

  optimizationRunning = true;

  try {
    let discardedCount = 0;

    while (true) {
      const settings = await getSettings();

      // Never optimize in Manual mode.
      if (settings.optimizationMode !== 'automatic') {
        console.log('RAMify: Manual mode enabled. Skipping optimization.');
        break;
      }

      // Get current system memory.
      const memoryPercentage = await getMemoryPercentage();

      console.log(
        `RAMify: RAM utilization ${memoryPercentage.toFixed(1)}%`
      );

      // Retrieve and select eligible tabs.
      const tabs = await getAllTabs();

      const candidates = selectOptimizationCandidates(
        tabs,
        settings.minimumInactivity,
        settings.maxTabsPerCycle - discardedCount,
        Date.now()
      );

      // Check cooldown before starting the cycle.
      // After one successful discard, cooldown is not reapplied
      // to other tabs in this same cycle.
      const decision = evaluateOptimizationDecision({
        settings,
        memoryPercentage,
        now: Date.now(),
        eligibleCandidateCount: candidates.length,
        skipCooldown: discardedCount > 0,
      });

      if (!decision.shouldOptimize) {
        console.log(
          `RAMify: Optimization skipped. Reason: ${decision.reason}`
        );
        break;
      }

      const selectedTab = candidates[0];

      if (!selectedTab) {
        break;
      }

      try {
        // Re-check settings immediately before discarding.
        const currentSettings = await getSettings();

        if (currentSettings.optimizationMode !== 'automatic') {
          console.log('RAMify: Automatic mode disabled.');
          break;
        }

        // Re-fetch the tab to avoid relying on stale tab information.
        const currentTab = await chrome.tabs.get(selectedTab.id);

        const currentTime = Date.now();

        if (
          currentTab.active ||
          currentTab.pinned ||
          currentTab.audible ||
          currentTab.discarded ||
          !currentTab.lastAccessed ||
          currentTab.lastAccessed > currentTime ||
          currentTime - currentTab.lastAccessed <
            currentSettings.minimumInactivity * 60 * 1000
        ) {
          console.log(
            'RAMify: Selected tab is no longer eligible.'
          );
          break;
        }

        // Check memory again immediately before the action.
        const latestMemoryPercentage =
          await getMemoryPercentage();

        const latestTabs = await getAllTabs();

        const latestCandidates = selectOptimizationCandidates(
          latestTabs,
          currentSettings.minimumInactivity,
          currentSettings.maxTabsPerCycle - discardedCount,
          Date.now()
        );

        const latestDecision = evaluateOptimizationDecision({
          settings: currentSettings,
          memoryPercentage: latestMemoryPercentage,
          now: Date.now(),
          eligibleCandidateCount: latestCandidates.length,
          skipCooldown: discardedCount > 0,
        });

        if (!latestDecision.shouldOptimize) {
          console.log(
            `RAMify: Final safety check blocked optimization. Reason: ${latestDecision.reason}`
          );
          break;
        }

        // Confirm the originally selected tab is still eligible.
        const stillEligible = latestCandidates.some(
          (tab) => tab.id === selectedTab.id
        );

        if (!stillEligible) {
          console.log(
            'RAMify: Selected tab is no longer an optimization candidate.'
          );
          break;
        }

        const result = await chrome.tabs.discard(selectedTab.id);

        if (!result) {
          console.log('RAMify: Chrome declined to discard tab.');
          break;
        }

        const timestamp = Date.now();

        // Store only non-identifying optimization information.
        const logEntry: OptimizationLogEntry = {
          timestamp,
          memoryBefore: Number(
            latestMemoryPercentage.toFixed(1)
          ),
        };

        const previousLogs =
          await chrome.storage.local.get('optimizationHistory');

        const existingHistory = Array.isArray(
          previousLogs.optimizationHistory
        )
          ? previousLogs.optimizationHistory
          : [];

        // Remove tab IDs and titles from older stored records.
        const sanitizedHistory = existingHistory
          .map(sanitizeOptimizationLog)
          .filter(
            (entry): entry is OptimizationLogEntry => entry !== null
          );

        sanitizedHistory.unshift(logEntry);

        await chrome.storage.local.set({
          lastOptimizationAt: timestamp,
          optimizationHistory: sanitizedHistory.slice(0, 50),
          lastOptimization: logEntry,
        });

        discardedCount++;

        console.log('RAMify: Tab discarded successfully.');

        // Stop after reaching the configured cycle limit.
        if (discardedCount >= currentSettings.maxTabsPerCycle) {
          break;
        }
      } catch (error) {
        console.error('RAMify: Tab discard failed.', error);
        break;
      }
    }

    if (discardedCount > 0) {
      console.log(
        `RAMify: Optimization cycle completed. ${discardedCount} tab(s) discarded.`
      );
    }
  } catch (error) {
    console.error('RAMify optimization error:', error);
  } finally {
    optimizationRunning = false;
  }
}

export default defineBackground(() => {
  console.log('RAMify background service started!', {
    id: browser.runtime.id,
  });

  chrome.runtime.onInstalled.addListener(() => {
    startMemoryMonitoring();
  });

  chrome.runtime.onStartup.addListener(() => {
    startMemoryMonitoring();
  });

  startMemoryMonitoring();

  chrome.alarms.onAlarm.addListener((alarm) => {
    if (alarm.name === OPTIMIZATION_ALARM) {
      void runAutomaticOptimization();
    }
  });
});
