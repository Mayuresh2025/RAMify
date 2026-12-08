
const OPTIMIZATION_ALARM = 'ramify-memory-check';

const DEFAULT_SETTINGS = {
  optimizationMode: 'manual' as 'manual' | 'automatic',
  memoryTrigger: 85,
  memoryTarget: 70,
  minimumInactivity: 30,
  cooldownMinutes: 5,
  maxTabsPerCycle: 1,
};

interface OptimizationSettings {
  optimizationMode?: 'manual' | 'automatic';
  memoryTrigger?: number;
  memoryTarget?: number;
  minimumInactivity?: number;
  cooldownMinutes?: number;
  maxTabsPerCycle?: number;
  lastOptimizationAt?: number;
}

let optimizationRunning = false;

async function getSettings(): Promise<
  typeof DEFAULT_SETTINGS & OptimizationSettings
> {
  const stored = await chrome.storage.local.get([
    'optimizationMode',
    'memoryTrigger',
    'memoryTarget',
    'minimumInactivity',
    'cooldownMinutes',
    'maxTabsPerCycle',
    'lastOptimizationAt',
  ]);

  return {
    ...DEFAULT_SETTINGS,
    ...stored,
  };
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
    const settings = await getSettings();

    if (settings.optimizationMode !== 'automatic') {
      return;
    }

    const now = Date.now();

    const cooldown =
      settings.cooldownMinutes * 60 * 1000;

    const lastOptimizationAt =
      settings.lastOptimizationAt ?? 0;

    if (now - lastOptimizationAt < cooldown) {
      console.log('RAMify: Optimization cooldown active.');
      return;
    }

    let memoryPercentage = await getMemoryPercentage();

    console.log(
      `RAMify: RAM utilization ${memoryPercentage.toFixed(1)}%`
    );

    if (memoryPercentage < settings.memoryTrigger) {
      return;
    }

    let discardedCount = 0;

    while (discardedCount < settings.maxTabsPerCycle) {
      // Re-check mode before every discard.
      const currentSettings = await getSettings();

      if (currentSettings.optimizationMode !== 'automatic') {
        console.log('RAMify: Automatic mode disabled.');
        break;
      }

      memoryPercentage = await getMemoryPercentage();

      if (memoryPercentage <= settings.memoryTarget) {
        console.log('RAMify: Target memory utilization reached.');
        break;
      }

      const tabs = await chrome.tabs.query({});
      const currentTime = Date.now();

      const minimumInactivity =
        settings.minimumInactivity * 60 * 1000;

      const candidates = tabs.filter((tab) => {
        if (tab.id === undefined) return false;
        if (tab.active) return false;
        if (tab.pinned) return false;
        if (tab.audible) return false;
        if (tab.discarded) return false;

        const lastAccessed = tab.lastAccessed ?? 0;

        if (lastAccessed <= 0) return false;

        return (
          currentTime - lastAccessed >= minimumInactivity
        );
      });

      if (candidates.length === 0) {
        console.log('RAMify: No eligible tabs found.');
        break;
      }

      // Least recently accessed tab first.
      candidates.sort(
        (a, b) =>
          (a.lastAccessed ?? 0) -
          (b.lastAccessed ?? 0)
      );

      const selectedTab = candidates[0];

      if (!selectedTab || selectedTab.id === undefined) {
        break;
      }

      try {
        const result = await chrome.tabs.discard(
          selectedTab.id
        );

        if (!result) {
          console.log('RAMify: Chrome declined to discard tab.');
          break;
        }

        const timestamp = Date.now();

        const logEntry = {
          tabId: selectedTab.id,
          title: selectedTab.title || 'Untitled Tab',
          timestamp,
          memoryBefore: Number(memoryPercentage.toFixed(1)),
        };

        const previousLogs =
          await chrome.storage.local.get('optimizationHistory');

        const history = Array.isArray(
          previousLogs.optimizationHistory
        )
          ? previousLogs.optimizationHistory
          : [];

        history.unshift(logEntry);

        await chrome.storage.local.set({
          lastOptimizationAt: timestamp,
          optimizationHistory: history.slice(0, 50),
          lastOptimization: logEntry,
        });

        discardedCount++;

        console.log(
          `RAMify: Discarded "${logEntry.title}".`
        );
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
