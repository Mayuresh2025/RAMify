
import type { HeapSample } from '../../services/memoryProfiler.service';
import type { HeapTrend } from '../../services/heapHistory.service';

interface HeapHistoryChartProps {
  history: HeapSample[];
  trend: HeapTrend;
}

function formatMB(bytes: number): string {
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export default function HeapHistoryChart({
  history,
  trend,
}: HeapHistoryChartProps) {
  const width = 320;
  const height = 130;
  const padding = 12;

  const values = history.map(
    (sample) => sample.usedJSHeapSize
  );

  const minimum = Math.min(...values);
  const maximum = Math.max(...values);
  const range = Math.max(maximum - minimum, 1);

  const points = values.map((value, index) => {
    const x =
      padding +
      (index / Math.max(values.length - 1, 1)) *
        (width - padding * 2);

    const y =
      height -
      padding -
      ((value - minimum) / range) *
        (height - padding * 2);

    return `${x},${y}`;
  }).join(' ');

  const trendLabel: Record<HeapTrend, string> = {
    'insufficient-data': 'Collecting data...',
    stable: 'Heap usage is stable',
    increasing: 'Sustained heap growth',
    decreasing: 'Heap usage is decreasing',
  };

  return (
    <section
      style={{
        marginTop: 18,
        padding: 16,
        background: '#111c2e',
        border: '1px solid #253044',
        borderRadius: 12,
      }}
    >
      <p className="eyebrow">JAVASCRIPT INTELLIGENCE</p>

      <h3
        style={{
          color: '#f1f5f9',
          fontSize: 16,
          margin: '8px 0',
        }}
      >
        Heap Usage History
      </h3>

      <p
        style={{
          color: '#8493a8',
          fontSize: 11,
          marginBottom: 12,
        }}
      >
        Last {history.length} recorded samples
      </p>

      {history.length < 2 ? (
        <p className="message">
          Waiting for more heap samples...
        </p>
      ) : (
        <svg
          viewBox={`0 0 ${width} ${height}`}
          width="100%"
          role="img"
          aria-label="JavaScript heap usage history chart"
        >
          {[0, 1, 2, 3].map((line) => {
            const y =
              padding +
              (line / 3) * (height - padding * 2);

            return (
              <line
                key={line}
                x1={padding}
                y1={y}
                x2={width - padding}
                y2={y}
                stroke="#253044"
                strokeWidth="1"
              />
            );
          })}

          <polyline
            points={points}
            fill="none"
            stroke="#36d6bb"
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      )}

      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          gap: 8,
          marginTop: 12,
          fontSize: 11,
          color: '#8493a8',
        }}
      >
        <span>Low: {values.length ? formatMB(minimum) : '--'}</span>
        <span>High: {values.length ? formatMB(maximum) : '--'}</span>
      </div>

      <div
        style={{
          marginTop: 14,
          padding: 10,
          borderRadius: 8,
          background: '#0b1220',
          color: '#36d6bb',
          fontSize: 12,
        }}
      >
        <strong>{trendLabel[trend]}</strong>
      </div>

      <p
        style={{
          fontSize: 10,
          color: '#8493a8',
          lineHeight: 1.5,
          marginTop: 10,
        }}
      >
        Trend analysis is an indicator, not proof of a memory leak.
      </p>
    </section>
  );
}
