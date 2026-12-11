
import {
  describe,
  it,
  expect,
  vi,
  beforeEach,
  afterEach,
} from 'vitest';

let alarmListener:
  | ((alarm: { name: string }) => void)
  | undefined;

const mockStorage: Record<string, unknown> = {};

const mockTabs = [
  {
    id: 1,
    title: 'Active Tab',
    url: 'https://example.com',
    active: true,
    pinned: false,
    audible: false,
    discarded: false,
    lastAccessed: 0,
  },
  {
    id: 2,
    title: 'Inactive Tab One',
    url: 'https://example.org',
    active: false,
    pinned: false,
    audible: false,
    discarded: false,
    lastAccessed: 0,
  },
  {
    id: 3,
    title: 'Inactive Tab Two',
    url: 'https://example.net',
    active: false,
    pinned: false,
    audible: false,
    discarded: false,
    lastAccessed: 0,
  },
];

const mockDiscard = vi.fn();
const mockMemoryGetInfo = vi.fn();

function setupChromeMocks() {
  vi.stubGlobal(
    'defineBackground',
    (callback: () => void) => {
      callback();
      return callback;
    }
  );

  vi.stubGlobal('browser', {
    runtime: {
      id: 'ramify-test-extension',
    },
  });

  vi.stubGlobal('chrome', {
    storage: {
      local: {
        get: vi.fn(async (keys: string | string[]) => {
          const requestedKeys = Array.isArray(keys)
            ? keys
            : [keys];

          const result: Record<string, unknown> = {};

          for (const key of requestedKeys) {
            if (key in mockStorage) {
              result[key] = mockStorage[key];
            }
          }

          return result;
        }),

        set: vi.fn(async (values: Record<string, unknown>) => {
          Object.assign(mockStorage, values);
        }),
      },
    },

    tabs: {
      query: vi.fn(async () => mockTabs),

      get: vi.fn(async (tabId: number) => {
        const tab = mockTabs.find((item) => item.id === tabId);

        if (!tab) {
          throw new Error('Tab not found');
        }

        return tab;
      }),

      discard: mockDiscard,
    },

    system: {
      memory: {
        getInfo: mockMemoryGetInfo,
      },
    },

    alarms: {
      create: vi.fn(),

      onAlarm: {
        addListener: vi.fn(
          (listener: (alarm: { name: string }) => void) => {
            alarmListener = listener;
          }
        ),
      },
    },

    runtime: {
      onInstalled: {
        addListener: vi.fn(),
      },

      onStartup: {
        addListener: vi.fn(),
      },
    },
  });
}

async function flushAsyncWork() {
  for (let index = 0; index < 20; index++) {
    await Promise.resolve();
  }
}

async function triggerOptimization() {
  if (!alarmListener) {
    throw new Error('Alarm listener was not registered');
  }

  alarmListener({ name: 'ramify-memory-check' });

  await vi.waitFor(() => {
    expect(chrome.storage.local.get).toHaveBeenCalled();
  });

  await flushAsyncWork();
}

describe('RAMify Background Service Worker', () => {
  beforeEach(async () => {
    vi.resetModules();
    vi.clearAllMocks();

    alarmListener = undefined;

    for (const key of Object.keys(mockStorage)) {
      delete mockStorage[key];
    }

    mockStorage.optimizationMode = 'manual';
    mockStorage.memoryTrigger = 85;
    mockStorage.memoryTarget = 70;
    mockStorage.minimumInactivity = 30;
    mockStorage.cooldownMinutes = 5;
    mockStorage.maxTabsPerCycle = 1;

    mockTabs[0]!.lastAccessed = Date.now();

    mockTabs[1]!.lastAccessed =
      Date.now() - 120 * 60 * 1000;

    mockTabs[2]!.lastAccessed =
      Date.now() - 90 * 60 * 1000;

    for (const tab of mockTabs) {
      tab.discarded = false;
    }

    mockDiscard.mockImplementation(async (tabId: number) => {
      const tab = mockTabs.find((item) => item.id === tabId);

      if (tab) {
        tab.discarded = true;
        return tab;
      }

      return undefined;
    });

    mockMemoryGetInfo.mockResolvedValue({
      capacity: 8 * 1024 ** 3,
      availableCapacity: 0.5 * 1024 ** 3,
    });

    setupChromeMocks();

    await import('../entrypoints/background');
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('registers the memory monitoring alarm', () => {
    expect(chrome.alarms.create).toHaveBeenCalledWith(
      'ramify-memory-check',
      { periodInMinutes: 1 }
    );
  });

  it('does not discard tabs in manual mode', async () => {
    await triggerOptimization();

    expect(mockDiscard).not.toHaveBeenCalled();
  });

  it('does not discard when memory is below the trigger', async () => {
    mockStorage.optimizationMode = 'automatic';

    mockMemoryGetInfo.mockResolvedValue({
      capacity: 8 * 1024 ** 3,
      availableCapacity: 4 * 1024 ** 3,
    });

    await triggerOptimization();

    expect(mockDiscard).not.toHaveBeenCalled();
  });

  it('does not discard when cooldown is active', async () => {
    mockStorage.optimizationMode = 'automatic';
    mockStorage.lastOptimizationAt = Date.now();

    await triggerOptimization();

    expect(mockDiscard).not.toHaveBeenCalled();
  });

  it('protects the active tab', async () => {
    mockStorage.optimizationMode = 'automatic';

    await triggerOptimization();

    expect(mockDiscard).not.toHaveBeenCalledWith(1);
  });

  it('discards an eligible inactive tab', async () => {
    mockStorage.optimizationMode = 'automatic';

    await triggerOptimization();

    await vi.waitFor(() => {
      expect(mockDiscard).toHaveBeenCalledWith(2);
    });
  });

  it('respects the maximum tabs per cycle', async () => {
    mockStorage.optimizationMode = 'automatic';
    mockStorage.maxTabsPerCycle = 1;

    await triggerOptimization();

    await vi.waitFor(() => {
      expect(mockDiscard).toHaveBeenCalledTimes(1);
    });
  });

  it('discards two eligible tabs in one cycle despite the cooldown', async () => {
    mockStorage.optimizationMode = 'automatic';
    mockStorage.maxTabsPerCycle = 2;

    await triggerOptimization();

    await vi.waitFor(() => {
      expect(mockDiscard).toHaveBeenCalledTimes(2);
    });

    expect(mockDiscard).toHaveBeenNthCalledWith(1, 2);
    expect(mockDiscard).toHaveBeenNthCalledWith(2, 3);

    expect(mockTabs[0]!.discarded).toBe(false);
    expect(mockTabs[1]!.discarded).toBe(true);
    expect(mockTabs[2]!.discarded).toBe(true);
  });
});
