import type { ManagedTab } from './tabs.service';

export interface ScoredTab extends ManagedTab {
  inactivityMinutes: number;
  score: number;
  recommendation: 'keep' | 'consider-discarding';
}

export function scoreTabs(tabs: ManagedTab[]): ScoredTab[] {
  const now = Date.now();

  return tabs.map((tab) => {
    const inactivityMinutes = tab.lastAccessed > 0
      ? Math.max(0, (now - tab.lastAccessed) / 60000)
      : 0;

    // Normalize inactivity to a score between 0 and 100.
    const inactivityScore = Math.min(
      (inactivityMinutes / 120) * 100,
      100
    );

    // Protected tabs should never be recommended for discarding.
    const protectedTab =
      tab.active || tab.pinned || tab.audible || tab.discarded;

    const score = protectedTab
      ? 0
      : Math.round(inactivityScore);

    return {
      ...tab,
      inactivityMinutes: Math.round(inactivityMinutes),
      score,
      recommendation:
        !protectedTab && score >= 50
          ? 'consider-discarding'
          : 'keep',
    };
  });
}