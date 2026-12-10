
export interface ManagedTab {
  id: number;
  title: string;
  url: string;
  favIconUrl?: string;
  active: boolean;
  pinned: boolean;
  audible: boolean;
  discarded: boolean;
  lastAccessed: number;
}

export interface DiscardResult {
  success: boolean;
  message: string;
}

// Fetch all browser tabs and normalize their properties.
export async function getAllTabs(): Promise<ManagedTab[]> {
  const tabs = await chrome.tabs.query({});

  return tabs
    .filter((tab) => tab.id !== undefined)
    .map((tab) => ({
      id: tab.id!,
      title: tab.title || 'Untitled Tab',
      url: tab.url || '',
      favIconUrl: tab.favIconUrl,
      active: tab.active,
      pinned: tab.pinned,
      audible: tab.audible ?? false,
      discarded: tab.discarded ?? false,
      lastAccessed: tab.lastAccessed ?? 0,
    }));
}

// Determine whether a tab is safe to consider for optimization.
export function isTabEligible(tab: ManagedTab): boolean {
  const now = Date.now();

  return (
    !tab.active &&
    !tab.pinned &&
    !tab.audible &&
    !tab.discarded &&
    tab.lastAccessed > 0 &&
    tab.lastAccessed <= now
  );
}

// Discard a tab safely using the Chrome Tabs API.
export async function discardTab(
  tabId: number
): Promise<DiscardResult> {
  try {
    const tab = await chrome.tabs.get(tabId);

    if (tab.active) {
      return {
        success: false,
        message: 'Cannot discard the active tab.',
      };
    }

    if (tab.pinned) {
      return {
        success: false,
        message: 'Cannot discard a pinned tab.',
      };
    }

    if (tab.audible) {
      return {
        success: false,
        message: 'Cannot discard a tab playing audio.',
      };
    }

    if (tab.discarded) {
      return {
        success: false,
        message: 'This tab is already discarded.',
      };
    }

    const result = await chrome.tabs.discard(tabId);

    if (!result) {
      return {
        success: false,
        message: 'Chrome could not discard this tab.',
      };
    }

    return {
      success: true,
      message: 'Tab discarded successfully.',
    };
  } catch (error) {
    return {
      success: false,
      message:
        error instanceof Error
          ? error.message
          : 'An unexpected error occurred.',
    };
  }
}

