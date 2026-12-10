
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';

import { scoreTabs } from '../services/tabScoring';
import type { ManagedTab } from '../services/tabs.service';

const NOW = new Date('2026-12-10T12:00:00Z').getTime();

function createTab(
  overrides: Partial<ManagedTab> = {}
): ManagedTab {
  return {
    id: 1,
    title: 'Test Tab',
    url: 'https://example.com',
    active: false,
    pinned: false,
    audible: false,
    discarded: false,
    lastAccessed: NOW - 30 * 60 * 1000,
    ...overrides,
  };
}

describe('Tab Scoring Service', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(NOW);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('assigns a score of 25 to a tab inactive for 30 minutes', () => {
    const result = scoreTabs([createTab()]);

    expect(result[0]?.score).toBe(25);
    expect(result[0]?.recommendation).toBe('keep');
  });

  it('recommends a tab inactive for 60 minutes', () => {
    const tab = createTab({
      lastAccessed: NOW - 60 * 60 * 1000,
    });

    const result = scoreTabs([tab]);

    expect(result[0]?.score).toBe(50);
    expect(result[0]?.recommendation).toBe(
      'consider-discarding'
    );
  });

  it('caps the inactivity score at 100', () => {
    const tab = createTab({
      lastAccessed: NOW - 180 * 60 * 1000,
    });

    const result = scoreTabs([tab]);

    expect(result[0]?.score).toBe(100);
    expect(result[0]?.recommendation).toBe(
      'consider-discarding'
    );
  });

  it('protects the active tab', () => {
    const result = scoreTabs([
      createTab({ active: true }),
    ]);

    expect(result[0]?.score).toBe(0);
    expect(result[0]?.recommendation).toBe('keep');
  });

  it('protects pinned tabs', () => {
    const result = scoreTabs([
      createTab({ pinned: true }),
    ]);

    expect(result[0]?.score).toBe(0);
    expect(result[0]?.recommendation).toBe('keep');
  });

  it('protects tabs playing audio', () => {
    const result = scoreTabs([
      createTab({ audible: true }),
    ]);

    expect(result[0]?.score).toBe(0);
    expect(result[0]?.recommendation).toBe('keep');
  });

  it('protects already discarded tabs', () => {
    const result = scoreTabs([
      createTab({ discarded: true }),
    ]);

    expect(result[0]?.score).toBe(0);
    expect(result[0]?.recommendation).toBe('keep');
  });

  it('handles an unknown last-accessed timestamp', () => {
    const result = scoreTabs([
      createTab({ lastAccessed: 0 }),
    ]);

    expect(result[0]?.inactivityMinutes).toBe(0);
    expect(result[0]?.score).toBe(0);
    expect(result[0]?.recommendation).toBe('keep');
  });

  it('returns an empty array for empty input', () => {
    expect(scoreTabs([])).toEqual([]);
  });
});
