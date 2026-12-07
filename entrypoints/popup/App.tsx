
import { useEffect, useState } from 'react';
import './App.css';

interface MemoryInfo {
  capacity: number;
  availableCapacity: number;
}

function formatGB(bytes: number): string {
  return (bytes / (1024 ** 3)).toFixed(2);
}

function App() {
  const [memory, setMemory] = useState<MemoryInfo | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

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

    fetchMemory();

    const interval = setInterval(fetchMemory, 3000);

    return () => {
      mounted = false;
      clearInterval(interval);
    };
  }, []);

  const total = memory?.capacity ?? 0;
  const available = memory?.availableCapacity ?? 0;
  const used = total - available;
  const percentage = total > 0
    ? (used / total) * 100
    : 0;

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
                  )`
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
    </main>
  );
}

export default App;
