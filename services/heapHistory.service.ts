
import type { HeapSample } from './memoryProfiler.service';

export const MAX_HEAP_SAMPLES = 60;

export type HeapTrend =
  | 'insufficient-data'
  | 'stable'
  | 'increasing'
  | 'decreasing';

export function addHeapSample(
  history: HeapSample[],
  sample: HeapSample,
  maxSamples = MAX_HEAP_SAMPLES
): HeapSample[] {
  const safeLimit = Math.max(1, Math.floor(maxSamples));

  return [...history, sample].slice(-safeLimit);
}

export function analyzeHeapTrend(
  history: HeapSample[]
): HeapTrend {
  // Ten samples provide approximately 27 seconds
  // of observations at a 3-second sampling interval.
  const window = history.slice(-10);

  if (window.length < 10) {
    return 'insufficient-data';
  }

  const first = window[0];
  const last = window[window.length - 1];

  if (!first || !last || first.usedJSHeapSize <= 0) {
    return 'insufficient-data';
  }

  const changes = window.slice(1).map((sample, index) => {
    const previous = window[index];
    return previous
      ? sample.usedJSHeapSize - previous.usedJSHeapSize
      : 0;
  });

  const positiveChanges = changes.filter(
    (change) => change > 0
  ).length;

  const negativeChanges = changes.filter(
    (change) => change < 0
  ).length;

  const totalChange =
    last.usedJSHeapSize - first.usedJSHeapSize;

  const percentageChange =
    (totalChange / first.usedJSHeapSize) * 100;

  // Require mostly upward movement and meaningful growth.
  if (
    positiveChanges >= 8 &&
    totalChange >= 1024 * 1024 &&
    percentageChange >= 15
  ) {
    return 'increasing';
  }

  if (
    negativeChanges >= 8 &&
    totalChange <= -(1024 * 1024)
  ) {
    return 'decreasing';
  }

  return 'stable';
}

