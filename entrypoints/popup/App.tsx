
import { useEffect, useState } from 'react';
import './App.css';

import {
  getAllTabs,
  isTabEligible,
  discardTab,
  type ManagedTab,
} from '../../services/tabs.service';

import {
  scoreTabs,
  type ScoredTab,
} from '../../services/tabScoring';

interface MemoryInfo {
  capacity: number;
  availableCapacity: number;
}

type OptimizationMode = 'manual' | 'automatic';

interface OptimizationConfig {
  memoryTrigger: number;
  memoryTarget: number;
  minimumInactivity: number;
  cooldownMinutes: number;
  maxTabsPerCycle: number;
}

const DEFAULT_CONFIG: OptimizationConfig = {
  memoryTrigger: 85,
  memoryTarget: 70,
  minimumInactivity: 30,
  cooldownMinutes: 5,
  maxTabsPerCycle: 1,
};

function formatGB(bytes: number): string {
  return (bytes / (1024 ** 3)).toFixed(2);
}

function getDomain(url: string): string {
  try {
    return new URL(url).hostname || 'Chrome internal page';
  } catch {
    return 'Restricted or unavailable URL';
  }
}

const settingInputStyle: React.CSSProperties = {
  width: '100%',
  boxSizing: 'border-box',
  marginTop: 8,
  padding: 11,
  border: '1px solid #253044',
  borderRadius: 8,
  background: '#0b1220',
  color: '#f1f5f9',
  fontSize: 13,
  outline: 'none',
};

const settingHelpStyle: React.CSSProperties = {
  fontSize: 10,
  color: '#8493a8',
  marginTop: 6,
  lineHeight: 1.5,
};

function App() {
  const [memory, setMemory] = useState<MemoryInfo | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [tabs, setTabs] = useState<ScoredTab[]>([]);
  const [tabsLoading, setTabsLoading] = useState(true);
  const [tabsError, setTabsError] = useState('');

  const [mode, setMode] = useState<OptimizationMode>('manual');
  const [actionMessage, setActionMessage] = useState('');
  const [discardingTabId, setDiscardingTabId] = useState<number | null>(null);

  const [config, setConfig] =
    useState<OptimizationConfig>(DEFAULT_CONFIG);

  const [settingsLoading, setSettingsLoading] = useState(true);
  const [settingsMessage, setSettingsMessage] = useState('');

  // Load saved optimization mode and settings.
  useEffect(() => {
    async function loadPreferences() {
      try {
        const result = await chrome.storage.local.get([
          'optimizationMode',
          'memoryTrigger',
          'memoryTarget',
          'minimumInactivity',
          'cooldownMinutes',
          'maxTabsPerCycle',
        ]);

        if (
          result.optimizationMode === 'manual' ||
          result.optimizationMode === 'automatic'
        ) {
          setMode(result.optimizationMode);
        }

        // Safely read values from Chrome Storage.
        const saved = result as unknown as Record<string, unknown>;

        function readNumber(
          key: keyof OptimizationConfig
        ): number {
          const value = saved[key];

          return typeof value === 'number' && Number.isFinite(value)
            ? value
            : DEFAULT_CONFIG[key];
        }

        setConfig({
          memoryTrigger: readNumber('memoryTrigger'),
          memoryTarget: readNumber('memoryTarget'),
          minimumInactivity: readNumber('minimumInactivity'),
          cooldownMinutes: readNumber('cooldownMinutes'),
          maxTabsPerCycle: readNumber('maxTabsPerCycle'),
        });
      } catch (err) {
        console.error('RAMify: Could not load preferences.', err);
        setSettingsMessage('Could not load saved settings.');
      } finally {
        setSettingsLoading(false);
      }
    }

    void loadPreferences();
  }, []);

  // Save optimization mode.
  async function changeMode(newMode: OptimizationMode) {
    try {
      await chrome.storage.local.set({
        optimizationMode: newMode,
      });

      setMode(newMode);
      setActionMessage('');
    } catch (err) {
      setActionMessage(
        err instanceof Error
          ? err.message
          : 'Could not update optimization mode.'
      );
    }
  }

  // Update one configuration field.
  function updateConfig(
    field: keyof OptimizationConfig,
    value: number
  ) {
    setConfig((previous) => ({
      ...previous,
      [field]: value,
    }));

    setSettingsMessage('');
  }

  // Validate and save optimization settings.
  async function saveSettings() {
    if (
      !Number.isFinite(config.memoryTrigger) ||
      config.memoryTrigger < 50 ||
      config.memoryTrigger > 99
    ) {
      setSettingsMessage('RAM trigger must be between 50% and 99%.');
      return;
    }

    if (
      !Number.isFinite(config.memoryTarget) ||
      config.memoryTarget < 30 ||
      config.memoryTarget > 90
    ) {
      setSettingsMessage('RAM target must be between 30% and 90%.');
      return;
    }

    if (config.memoryTarget >= config.memoryTrigger) {
      setSettingsMessage(
        'RAM target must be lower than the RAM trigger.'
      );
      return;
    }

    if (
      !Number.isInteger(config.minimumInactivity) ||
      config.minimumInactivity < 5 ||
      config.minimumInactivity > 1440
    ) {
      setSettingsMessage(
        'Minimum inactivity must be between 5 and 1440 minutes.'
      );
      return;
    }

    if (
      !Number.isInteger(config.cooldownMinutes) ||
      config.cooldownMinutes < 1 ||
      config.cooldownMinutes > 60
    ) {
      setSettingsMessage(
        'Cooldown must be between 1 and 60 minutes.'
      );
      return;
    }

    if (
      !Number.isInteger(config.maxTabsPerCycle) ||
      config.maxTabsPerCycle < 1 ||
      config.maxTabsPerCycle > 3
    ) {
      setSettingsMessage(
        'Maximum tabs per cycle must be between 1 and 3.'
      );
      return;
    }

    try {
      await chrome.storage.local.set({
        memoryTrigger: config.memoryTrigger,
        memoryTarget: config.memoryTarget,
        minimumInactivity: config.minimumInactivity,
        cooldownMinutes: config.cooldownMinutes,
        maxTabsPerCycle: config.maxTabsPerCycle,
      });

      setSettingsMessage('Settings saved successfully.');
    } catch (err) {
      setSettingsMessage(
        err instanceof Error
          ? err.message
          : 'Unable to save settings.'
      );
    }
  }

  // Reset settings to defaults.
  async function resetSettings() {
    try {
      await chrome.storage.local.set(DEFAULT_CONFIG);
      setConfig(DEFAULT_CONFIG);
      setSettingsMessage('Default settings restored.');
    } catch (err) {
      setSettingsMessage(
        err instanceof Error
          ? err.message
          : 'Unable to reset settings.'
      );
    }
  }

  // Fetch system memory.
  useEffect(() => {
    let mounted = true;

    async function fetchMemory() {
      try {
        const info = await chrome.system.memory.getInfo();

        if (mounted) {
          setMemory(info);
          setError('');
          setLoading(false);
        }
      } catch (err) {
        if (mounted) {
          setError(
            err instanceof Error
              ? err.message
              : 'Unable to retrieve system memory.'
          );
          setLoading(false);
        }
      }
    }

    void fetchMemory();

    const interval = setInterval(fetchMemory, 3000);

    return () => {
      mounted = false;
      clearInterval(interval);
    };
  }, []);

  // Fetch browser tabs.
  async function fetchTabs() {
    try {
      setTabsLoading(true);
      setTabsError('');

      const allTabs: ManagedTab[] = await getAllTabs();
      const scoredTabs = scoreTabs(allTabs);

      setTabs(scoredTabs);
    } catch (err) {
      setTabsError(
        err instanceof Error
          ? err.message
          : 'Unable to retrieve browser tabs.'
      );
    } finally {
      setTabsLoading(false);
    }
  }

  useEffect(() => {
    void fetchTabs();
  }, []);

  // Manually discard a tab.
  async function handleDiscard(tab: ScoredTab) {
    if (!isTabEligible(tab)) {
      setActionMessage(
        'This tab is protected or cannot be discarded.'
      );
      return;
    }

    const confirmed = window.confirm(
      `Are you sure you want to discard "${tab.title}"? Chrome can reload it when you open it again.`
    );

    if (!confirmed) return;

    try {
      setDiscardingTabId(tab.id);
      setActionMessage('');

      const result = await discardTab(tab.id);

      setActionMessage(result.message);

      if (result.success) {
        await fetchTabs();
      }
    } catch (err) {
      setActionMessage(
        err instanceof Error
          ? err.message
          : 'Unable to discard this tab.'
      );
    } finally {
      setDiscardingTabId(null);
    }
  }

  const total = memory?.capacity ?? 0;
  const available = memory?.availableCapacity ?? 0;
  const used = total - available;

  const percentage = total > 0
    ? (used / total) * 100
    : 0;

  const recommendedCount = tabs.filter(
    (tab) => tab.recommendation === 'consider-discarding'
  ).length;

  const eligibleCount = tabs.filter(isTabEligible).length;

  return (
    <main className="dashboard">

      <header className="header">
        <div className="brand">
          <div className="brand-icon">R</div>
          <div>
            <h1>RAMify</h1>
            <p>MEMORY INTELLIGENCE</p>
          </div>
        </div>

        <span className="live-status">
          <span className="status-dot" />
          LIVE
        </span>
      </header>

      <section className="welcome">
        <p className="eyebrow">SYSTEM OVERVIEW</p>
        <h2>Memory Monitor</h2>
        <p className="subtitle">
          Real-time physical memory statistics
        </p>
      </section>

      {loading ? (
        <div className="message">Reading system memory...</div>
      ) : error ? (
        <div className="message error">
          {error}
          <p>Check that the system.memory permission is enabled.</p>
        </div>
      ) : (
        <>
          <section className="memory-card">
            <div className="card-heading">
              <span>PHYSICAL RAM</span>
              <span className="live-label">● Monitoring</span>
            </div>

            <div className="memory-gauge">
              <div
                className="gauge"
                style={{
                  background: `conic-gradient(
                    #36d6bb ${percentage * 3.6}deg,
                    #253044 0deg
                  )`,
                }}
              >
                <div className="gauge-inner">
                  <strong>{percentage.toFixed(1)}%</strong>
                  <span>UTILIZED</span>
                </div>
              </div>
            </div>

            <div className="memory-summary">
              <div>
                <span className="metric-label">Used Memory</span>
                <strong>{formatGB(used)} GB</strong>
              </div>

              <div>
                <span className="metric-label">Total RAM</span>
                <strong>{formatGB(total)} GB</strong>
              </div>
            </div>
          </section>

          <section className="stats-grid">
            <div className="stat-card">
              <span className="metric-label">Available RAM</span>
              <strong>{formatGB(available)} GB</strong>
              <span className="stat-description">
                Currently available
              </span>
            </div>

            <div className="stat-card">
              <span className="metric-label">Used RAM</span>
              <strong>{formatGB(used)} GB</strong>
              <span className="stat-description">
                Currently utilized
              </span>
            </div>
          </section>

          <section className="health-card">
            <span className="health-indicator" />
            <div>
              <strong>
                {percentage >= 80
                  ? 'High memory utilization'
                  : percentage >= 60
                    ? 'Moderate memory utilization'
                    : 'Memory utilization is normal'}
              </strong>
              <p>Based on RAMify's initial thresholds</p>
            </div>
          </section>

          <footer className="footer">
            Refreshes automatically every 3 seconds
          </footer>
        </>
      )}

      {/* TAB MANAGER */}

      <section
        className="tab-manager"
        style={{
          marginTop: 28,
          paddingTop: 22,
          borderTop: '1px solid #253044',
        }}
      >
        <p className="eyebrow">BROWSER INTELLIGENCE</p>

        <h2 style={{ fontSize: 21, margin: '8px 0' }}>
          Tab Manager
        </h2>

        <p className="subtitle">
          Intelligent browser tab optimization
        </p>

        {/* OPTIMIZATION MODE */}

        <div style={{
          marginTop: 18,
          padding: 14,
          background: '#111c2e',
          border: '1px solid #253044',
          borderRadius: 12,
        }}>
          <span className="metric-label">OPTIMIZATION MODE</span>

          <div style={{
            display: 'grid',
            gridTemplateColumns: '1fr 1fr',
            gap: 10,
            marginTop: 12,
          }}>
            <button
              onClick={() => changeMode('manual')}
              style={{
                padding: 12,
                borderRadius: 9,
                border: mode === 'manual'
                  ? '1px solid #36d6bb'
                  : '1px solid #253044',
                background: mode === 'manual'
                  ? '#153b3d'
                  : '#0b1220',
                color: '#f1f5f9',
                cursor: 'pointer',
              }}
            >
              Manual
            </button>

            <button
              onClick={() => changeMode('automatic')}
              style={{
                padding: 12,
                borderRadius: 9,
                border: mode === 'automatic'
                  ? '1px solid #36d6bb'
                  : '1px solid #253044',
                background: mode === 'automatic'
                  ? '#153b3d'
                  : '#0b1220',
                color: '#f1f5f9',
                cursor: 'pointer',
              }}
            >
              Automatic
            </button>
          </div>

          <p style={{
            fontSize: 10,
            color: '#8493a8',
            marginTop: 12,
            lineHeight: 1.6,
          }}>
            {mode === 'manual'
              ? 'Manual mode: You decide which eligible tabs to discard.'
              : 'Automatic mode: RAMify checks system memory and may discard eligible inactive tabs according to your saved settings.'}
          </p>
        </div>

        {/* OPTIMIZATION SETTINGS */}

        <div style={{
          marginTop: 18,
          padding: 16,
          background: '#111c2e',
          border: '1px solid #253044',
          borderRadius: 12,
        }}>
          <p className="eyebrow">CONFIGURATION</p>

          <h3 style={{
            fontSize: 16,
            margin: '8px 0',
            color: '#f1f5f9',
          }}>
            Optimization Settings
          </h3>

          <p style={{
            fontSize: 10,
            color: '#8493a8',
            lineHeight: 1.6,
            marginBottom: 18,
          }}>
            Customize when and how RAMify manages inactive tabs.
          </p>

          {settingsLoading ? (
            <p className="message">Loading settings...</p>
          ) : (
            <div style={{
              display: 'flex',
              flexDirection: 'column',
              gap: 17,
            }}>

              <div>
                <label htmlFor="memoryTrigger" className="metric-label">
                  RAM Trigger (%)
                </label>

                <input
                  id="memoryTrigger"
                  type="number"
                  min="50"
                  max="99"
                  value={config.memoryTrigger}
                  onChange={(e) =>
                    updateConfig('memoryTrigger', Number(e.target.value))
                  }
                  style={settingInputStyle}
                />

                <p style={settingHelpStyle}>
                  Start optimization when RAM usage reaches this level.
                </p>
              </div>

              <div>
                <label htmlFor="memoryTarget" className="metric-label">
                  RAM Target (%)
                </label>

                <input
                  id="memoryTarget"
                  type="number"
                  min="30"
                  max="90"
                  value={config.memoryTarget}
                  onChange={(e) =>
                    updateConfig('memoryTarget', Number(e.target.value))
                  }
                  style={settingInputStyle}
                />

                <p style={settingHelpStyle}>
                  Stop discarding tabs when RAM usage reaches this level.
                </p>
              </div>

              <div>
                <label htmlFor="minimumInactivity" className="metric-label">
                  Minimum Tab Inactivity (minutes)
                </label>

                <input
                  id="minimumInactivity"
                  type="number"
                  min="5"
                  max="1440"
                  value={config.minimumInactivity}
                  onChange={(e) =>
                    updateConfig('minimumInactivity', Number(e.target.value))
                  }
                  style={settingInputStyle}
                />

                <p style={settingHelpStyle}>
                  Only consider tabs inactive for at least this long.
                </p>
              </div>

              <div>
                <label htmlFor="cooldownMinutes" className="metric-label">
                  Optimization Cooldown (minutes)
                </label>

                <input
                  id="cooldownMinutes"
                  type="number"
                  min="1"
                  max="60"
                  value={config.cooldownMinutes}
                  onChange={(e) =>
                    updateConfig('cooldownMinutes', Number(e.target.value))
                  }
                  style={settingInputStyle}
                />

                <p style={settingHelpStyle}>
                  Wait this long after an optimization cycle before starting another.
                </p>
              </div>

              <div>
                <label htmlFor="maxTabsPerCycle" className="metric-label">
                  Maximum Tabs Per Cycle
                </label>

                <input
                  id="maxTabsPerCycle"
                  type="number"
                  min="1"
                  max="3"
                  value={config.maxTabsPerCycle}
                  onChange={(e) =>
                    updateConfig('maxTabsPerCycle', Number(e.target.value))
                  }
                  style={settingInputStyle}
                />

                <p style={settingHelpStyle}>
                  Limit the number of tabs RAMify can discard in one cycle.
                </p>
              </div>

              <button
                onClick={saveSettings}
                style={{
                  width: '100%',
                  padding: 12,
                  border: 'none',
                  borderRadius: 9,
                  background: '#36d6bb',
                  color: '#0b1220',
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                Save Settings
              </button>

              <button
                onClick={resetSettings}
                style={{
                  width: '100%',
                  padding: 10,
                  border: '1px solid #253044',
                  borderRadius: 9,
                  background: '#0b1220',
                  color: '#8493a8',
                  cursor: 'pointer',
                }}
              >
                Restore Defaults
              </button>

              {settingsMessage && (
                <p style={{
                  fontSize: 11,
                  lineHeight: 1.5,
                  color:
                    settingsMessage.includes('successfully') ||
                    settingsMessage.includes('restored')
                      ? '#36d6bb'
                      : '#fbbf24',
                }}>
                  {settingsMessage}
                </p>
              )}
            </div>
          )}
        </div>

        {/* TAB SUMMARY */}

        <div className="tab-summary" style={{
          display: 'grid',
          gridTemplateColumns: '1fr 1fr',
          gap: 12,
          marginTop: 16,
          marginBottom: 16,
        }}>
          <div className="stat-card">
            <strong>{tabs.length}</strong>
            <span className="metric-label">Open tabs</span>
          </div>

          <div className="stat-card">
            <strong>{recommendedCount}</strong>
            <span className="metric-label">Discard candidates</span>
          </div>
        </div>

        <p className="metric-label" style={{ marginBottom: 12 }}>
          {eligibleCount} {eligibleCount === 1 ? 'tab' : 'tabs'} currently eligible for discarding
        </p>

        {actionMessage && (
          <div className="message" style={{
            margin: '12px 0',
            padding: 10,
            background: '#153b3d',
            borderRadius: 8,
          }}>
            {actionMessage}
          </div>
        )}

        {tabsLoading ? (
          <p className="message">Analyzing browser tabs...</p>
        ) : tabsError ? (
          <p className="message error">{tabsError}</p>
        ) : tabs.length === 0 ? (
          <p className="message">No browser tabs found.</p>
        ) : (
          <div className="tab-list" style={{
            display: 'flex',
            flexDirection: 'column',
            gap: 10,
          }}>
            {tabs.map((tab) => {
              const recommended =
                tab.recommendation === 'consider-discarding';

              const eligible = isTabEligible(tab);

              return (
                <article
                  className="tab-item"
                  key={tab.id}
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: 12,
                    padding: 14,
                    background: '#111c2e',
                    border: '1px solid #253044',
                    borderRadius: 12,
                  }}
                >
                  <div style={{
                    minWidth: 0,
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 7,
                  }}>
                    <div style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 8,
                    }}>
                      {tab.favIconUrl && (
                        <img
                          src={tab.favIconUrl}
                          alt=""
                          style={{
                            width: 16,
                            height: 16,
                            objectFit: 'contain',
                          }}
                        />
                      )}

                      <strong style={{
                        fontSize: 12,
                        overflowWrap: 'anywhere',
                      }}>
                        {tab.title}
                      </strong>
                    </div>

                    <span style={{
                      fontSize: 10,
                      color: '#8493a8',
                      overflowWrap: 'anywhere',
                    }}>
                      {getDomain(tab.url)}
                    </span>

                    <span style={{
                      fontSize: 10,
                      color: '#8493a8',
                    }}>
                      Inactive: {tab.inactivityMinutes} min
                    </span>

                    <span style={{
                      fontSize: 10,
                      color: tab.discarded ? '#fbbf24' : '#8493a8',
                    }}>
                      {tab.discarded
                        ? 'Discarded'
                        : tab.active
                          ? 'Active tab'
                          : tab.pinned
                            ? 'Pinned tab'
                            : tab.audible
                              ? 'Playing audio'
                              : 'Inactive tab'}
                    </span>
                  </div>

                  <div style={{
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'flex-end',
                    gap: 8,
                    flexShrink: 0,
                  }}>
                    <strong style={{
                      fontSize: 13,
                      color: '#36d6bb',
                    }}>
                      {tab.score}/100
                    </strong>

                    <span style={{
                      fontSize: 9,
                      padding: '5px 7px',
                      borderRadius: 6,
                      color: recommended ? '#fbbf24' : '#36d6bb',
                      background: recommended ? '#3b3017' : '#153b3d',
                    }}>
                      {recommended ? 'Candidate' : 'Keep'}
                    </span>

                    {mode === 'manual' && eligible && (
                      <button
                        disabled={discardingTabId === tab.id}
                        onClick={() => handleDiscard(tab)}
                        style={{
                          padding: '7px 10px',
                          border: 'none',
                          borderRadius: 7,
                          background: '#36d6bb',
                          color: '#0b1220',
                          fontSize: 10,
                          fontWeight: 700,
                          cursor: 'pointer',
                        }}
                      >
                        {discardingTabId === tab.id
                          ? 'Discarding...'
                          : 'Discard'}
                      </button>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}

        <button
          onClick={fetchTabs}
          disabled={tabsLoading}
          style={{
            width: '100%',
            marginTop: 16,
            padding: 12,
            borderRadius: 9,
            border: '1px solid #253044',
            background: '#111c2e',
            color: '#36d6bb',
            fontWeight: 700,
            cursor: 'pointer',
          }}
        >
          {tabsLoading ? 'Refreshing...' : 'Refresh Tabs'}
        </button>

      </section>
    </main>
  );
}

export default App;
