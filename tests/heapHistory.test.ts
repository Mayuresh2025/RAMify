
import { describe, it, expect } from 'vitest';

import {
  addHeapSample,
  analyzeHeapTrend,
  MAX_HEAP_SAMPLES,
} from '../services/heapHistory.service';

import type { HeapSample } from '../services/memoryProfiler.service';

function createSample(
  usedJSHeapSize: number,
  timestamp: number
): HeapSample {
  return {
    timestamp,
    usedJSHeapSize,
    totalJSHeapSize: 10 * 1024 * 1024,
    jsHeapSizeLimit: 100 * 1024 * 1024,
    utilizationPercent:
      (usedJSHeapSize / (100 * 1024 * 1024)) * 100,
  };
}

describe('Heap History Service', () => {
  it('adds a new heap sample', () => {
    const history: HeapSample[] = [];
    const sample = createSample(2_000_000, 1000);

    const result = addHeapSample(history, sample);

    expect(result).toHaveLength(1);
    expect(result[0]).toEqual(sample);
  });

  it('preserves previous samples', () => {
    const first = createSample(2_000_000, 1000);
    const second = createSample(3_000_000, 2000);

    const history = [first];
    const result = addHeapSample(history, second);

    expect(history).toHaveLength(1);
    expect(result).toHaveLength(2);
  });

  it('keeps only the latest maximum number of samples', () => {
    const history = Array.from(
      { length: MAX_HEAP_SAMPLES + 10 },
      (_, index) => createSample(index + 1, index)
    );

    const result = addHeapSample(
      history,
      createSample(999, 999)
    );

    expect(result).toHaveLength(MAX_HEAP_SAMPLES);
    expect(result[result.length - 1]?.usedJSHeapSize).toBe(999);
  });

  it('respects a custom history limit', () => {
    const history = [
      createSample(100, 1),
      createSample(200, 2),
      createSample(300, 3),
    ];

    const result = addHeapSample(
      history,
      createSample(400, 4),
      2
    );

    expect(result).toHaveLength(2);
    expect(result[0]?.usedJSHeapSize).toBe(300);
    expect(result[1]?.usedJSHeapSize).toBe(400);
  });

  it('reports insufficient data with fewer than 10 samples', () => {
    const history = Array.from(
      { length: 9 },
      (_, index) => createSample(2_000_000, index)
    );

    expect(analyzeHeapTrend(history)).toBe('insufficient-data');
  });

  it('detects sustained increasing heap usage', () => {
    const history = Array.from(
      { length: 10 },
      (_, index) => createSample(
        2_000_000 + index * 200_000,
        index
      )
    );

    expect(analyzeHeapTrend(history)).toBe('increasing');
  });

  it('detects decreasing heap usage', () => {
    const history = Array.from(
      { length: 10 },
      (_, index) => createSample(
        5_000_000 - index * 200_000,
        index
      )
    );

    expect(analyzeHeapTrend(history)).toBe('decreasing');
  });

  it('reports stable usage when changes are small', () => {
    const history = Array.from(
      { length: 10 },
      (_, index) => createSample(
        2_000_000 + index * 10_000,
        index
      )
    );

    expect(analyzeHeapTrend(history)).toBe('stable');
  });
});
