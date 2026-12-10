
import { describe, it, expect } from 'vitest';

import {
  analyzeMemoryLeak,
} from '../services/memoryLeakDetector.service';

import type { HeapSample } from '../services/memoryProfiler.service';

function createSample(
  usedJSHeapSize: number,
  timestamp: number
): HeapSample {
  return {
    timestamp,
    usedJSHeapSize,
    totalJSHeapSize: 20 * 1024 * 1024,
    jsHeapSizeLimit: 100 * 1024 * 1024,
    utilizationPercent:
      (usedJSHeapSize / (100 * 1024 * 1024)) * 100,
  };
}

function createHistory(
  values: number[]
): HeapSample[] {
  return values.map((value, index) =>
    createSample(value, index * 3000)
  );
}

describe('Memory Leak Detector', () => {
  it('returns insufficient-data with fewer than 20 samples', () => {
    const history = createHistory(
      Array(19).fill(2_000_000)
    );

    const result = analyzeMemoryLeak(history);

    expect(result.status).toBe('insufficient-data');
  });

  it('detects sustained heap growth', () => {
    const values = Array.from(
      { length: 20 },
      (_, index) => 2_000_000 + index * 100_000
    );

    const result = analyzeMemoryLeak(
      createHistory(values)
    );

    expect(result.status).toBe('possible-leak');
    expect(result.growthBytes).toBeGreaterThan(0);
    expect(result.growthPercent).toBeGreaterThan(25);
  });

  it('detects normal stable heap usage', () => {
    const history = createHistory(
      Array(20).fill(2_000_000)
    );

    const result = analyzeMemoryLeak(history);

    expect(result.status).toBe('normal');
  });

  it('detects decreasing heap usage as normal', () => {
    const values = Array.from(
      { length: 20 },
      (_, index) => 5_000_000 - index * 100_000
    );

    const result = analyzeMemoryLeak(
      createHistory(values)
    );

    expect(result.status).toBe('normal');
    expect(result.growthBytes).toBeLessThan(0);
  });

  it('reports watch when growth is not sufficiently consistent', () => {
    const values = Array.from(
      { length: 20 },
      (_, index) => {
        const group = Math.floor(index / 5);
        return group % 2 === 0
          ? 2_000_000
          : 2_700_000;
      }
    );

    const result = analyzeMemoryLeak(
      createHistory(values)
    );

    expect(result.status).toBe('watch');
  });

  it('returns zero growth for insufficient data', () => {
    const result = analyzeMemoryLeak(
      createHistory([2_000_000, 2_100_000])
    );

    expect(result.growthBytes).toBe(0);
    expect(result.growthPercent).toBe(0);
  });
});
