import { describe, it, expect } from 'vitest';

import { isTabEligible } from '../services/tabs.service';
import type { ManagedTab } from '../services/tabs.service';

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
    lastAccessed: Date.now() - 60 * 60 * 1000,
    ...overrides,
  };
}

describe('Tab Eligibility Service', () => {
  it('allows an inactive, unpinned tab', () => {
    expect(isTabEligible(createTab())).toBe(true);
  });

  it('rejects the active tab', () => {
    expect(
      isTabEligible(createTab({ active: true }))
    ).toBe(false);
  });

  it('rejects pinned tabs', () => {
    expect(
      isTabEligible(createTab({ pinned: true }))
    ).toBe(false);
  });

  it('rejects tabs playing audio', () => {
    expect(
      isTabEligible(createTab({ audible: true }))
    ).toBe(false);
  });

  it('rejects already discarded tabs', () => {
    expect(
      isTabEligible(createTab({ discarded: true }))
    ).toBe(false);
  });

  it('rejects tabs with an unknown last-accessed timestamp', () => {
    expect(
      isTabEligible(createTab({ lastAccessed: 0 }))
    ).toBe(false);
  });

  it('rejects tabs that were accessed in the future', () => {
    expect(
      isTabEligible(createTab({
        lastAccessed: Date.now() + 60_000,
      }))
    ).toBe(false);
  });
});