
import type { HeapSample } from './memoryProfiler.service';

export type LeakStatus =
  | 'insufficient-data'
  | 'normal'
  | 'watch'
  | 'possible-leak';

export interface LeakAnalysis {
  status: LeakStatus;
  growthBytes: number;
  growthPercent: number;
  positiveGrowthRatio: number;
  message: string;
}

const WINDOW_SIZE = 20;
const COMPARISON_SIZE = 5;
const MINIMUM_GROWTH_BYTES = 512 * 1024;
const GROWTH_THRESHOLD_PERCENT = 25;
const POSITIVE_GROWTH_THRESHOLD = 0.7;

export function analyzeMemoryLeak(
  history: HeapSample[]
): LeakAnalysis {
  if (history.length < WINDOW_SIZE) {
    return {
      status: 'insufficient-data',
      growthBytes: 0,
      growthPercent: 0,
      positiveGrowthRatio: 0,
      message: 'Collecting heap samples...',
    };
  }

  const samples = history.slice(-WINDOW_SIZE);

  const firstGroup = samples.slice(0, COMPARISON_SIZE);
  const lastGroup = samples.slice(-COMPARISON_SIZE);

  const average = (group: HeapSample[]) =>
    group.reduce(
      (total, sample) => total + sample.usedJSHeapSize,
      0
    ) / group.length;

  const initialAverage = average(firstGroup);
  const latestAverage = average(lastGroup);

  if (initialAverage <= 0) {
    return {
      status: 'insufficient-data',
      growthBytes: 0,
      growthPercent: 0,
      positiveGrowthRatio: 0,
      message: 'Insufficient heap data for analysis.',
    };
  }

  const growthBytes = latestAverage - initialAverage;

  const growthPercent =
    (growthBytes / initialAverage) * 100;

  const changes = samples.slice(1).map(
    (sample, index) =>
      sample.usedJSHeapSize -
      samples[index]!.usedJSHeapSize
  );

  const positiveChanges = changes.filter(
    (change) => change > 0
  ).length;

  const positiveGrowthRatio =
    positiveChanges / changes.length;

  const sustainedGrowth =
    growthBytes >= MINIMUM_GROWTH_BYTES &&
    growthPercent >= GROWTH_THRESHOLD_PERCENT &&
    positiveGrowthRatio >= POSITIVE_GROWTH_THRESHOLD;

  if (sustainedGrowth) {
    return {
      status: 'possible-leak',
      growthBytes,
      growthPercent,
      positiveGrowthRatio,
      message: 'Sustained heap growth detected. Investigate possible memory leaks.',
    };
  }

  if (
    growthBytes >= MINIMUM_GROWTH_BYTES ||
    growthPercent >= GROWTH_THRESHOLD_PERCENT
  ) {
    return {
      status: 'watch',
      growthBytes,
      growthPercent,
      positiveGrowthRatio,
      message: 'Heap usage is increasing. Continue monitoring.',
    };
  }

  return {
    status: 'normal',
    growthBytes,
    growthPercent,
    positiveGrowthRatio,
    message: 'No significant sustained heap growth detected.',
  };
}
