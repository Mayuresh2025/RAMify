
import {
  describe,
  it,
  expect,
  beforeEach,
  afterEach,
  vi,
} from 'vitest';

import {
  selectOptimizationCandidates,
} from '../services/optimization.service';

import type { ManagedTab } from '../services/tabs.service';

const NOW = new Date('2026-12-10T12:00:00Z').getTime();

function createTab(
  id: number,
  inactivityMinutes: number,
  overrides: Partial<ManagedTab> = {}
): ManagedTab {
  return {
    id,
    title: `Tab ${id}`,
    url: `https://example${id}.com`,
    active: false,
    pinned: false,
    audible: false,
    discarded: false,
    lastAccessed: NOW - inactivityMinutes * 60 * 1000,
    ...overrides,
  };
}

describe('Optimization Service', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(NOW);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('selects tabs that meet the inactivity threshold', () => {
    const tabs = [
      createTab(1, 60),
      createTab(2, 10),
      createTab(3, 45),
    ];

    const result = selectOptimizationCandidates(
      tabs,
      30,
      5,
      NOW
    );

    expect(result.map((tab) => tab.id)).toEqual([1, 3]);
  });

  it('prioritizes the least recently accessed tabs', () => {
    const tabs = [
      createTab(1, 40),
      createTab(2, 120),
      createTab(3, 80),
    ];

    const result = selectOptimizationCandidates(
      tabs,
      30,
      3,
      NOW
    );

    expect(result.map((tab) => tab.id)).toEqual([2, 3, 1]);
  });

  it('respects the maximum tabs per cycle', () => {
    const tabs = [
      createTab(1, 120),
      createTab(2, 90),
      createTab(3, 60),
    ];

    const result = selectOptimizationCandidates(
      tabs,
      30,
      2,
      NOW
    );

    expect(result).toHaveLength(2);
    expect(result.map((tab) => tab.id)).toEqual([1, 2]);
  });

  it('excludes active tabs', () => {
    const tabs = [
      createTab(1, 120, { active: true }),
    ];

    expect(
      selectOptimizationCandidates(tabs, 30, 5, NOW)
    ).toHaveLength(0);
  });

  it('excludes pinned tabs', () => {
    const tabs = [
      createTab(1, 120, { pinned: true }),
    ];

    expect(
      selectOptimizationCandidates(tabs, 30, 5, NOW)
    ).toHaveLength(0);
  });

  it('excludes tabs playing audio', () => {
    const tabs = [
      createTab(1, 120, { audible: true }),
    ];

    expect(
      selectOptimizationCandidates(tabs, 30, 5, NOW)
    ).toHaveLength(0);
  });

  it('excludes already discarded tabs', () => {
    const tabs = [
      createTab(1, 120, { discarded: true }),
    ];

    expect(
      selectOptimizationCandidates(tabs, 30, 5, NOW)
    ).toHaveLength(0);
  });

  it('excludes tabs with future timestamps', () => {
    const tabs = [
      createTab(1, 120, {
        lastAccessed: NOW + 60_000,
      }),
    ];

    expect(
      selectOptimizationCandidates(tabs, 30, 5, NOW)
    ).toHaveLength(0);
  });

  it('excludes tabs that have not reached the inactivity threshold', () => {
    const tabs = [
      createTab(1, 29),
    ];

    expect(
      selectOptimizationCandidates(tabs, 30, 5, NOW)
    ).toHaveLength(0);
  });

  it('returns an empty array when no candidates exist', () => {
    expect(
      selectOptimizationCandidates([], 30, 5, NOW)
    ).toEqual([]);
  });

  it('rejects invalid configuration values', () => {
    const tabs = [createTab(1, 120)];

    expect(
      selectOptimizationCandidates(tabs, -10, 5, NOW)
    ).toEqual([]);

    expect(
      selectOptimizationCandidates(tabs, 30, 0, NOW)
    ).toEqual([]);

    expect(
      selectOptimizationCandidates(tabs, 30, 1.5, NOW)
    ).toEqual([]);
  });
});
