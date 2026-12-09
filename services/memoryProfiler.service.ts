
export interface HeapSample {
  timestamp: number;
  usedJSHeapSize: number;
  totalJSHeapSize: number;
  jsHeapSizeLimit: number;
  utilizationPercent: number;
}

interface ChromiumMemory {
  usedJSHeapSize: number;
  totalJSHeapSize: number;
  jsHeapSizeLimit: number;
}

interface PerformanceWithMemory extends Performance {
  memory?: ChromiumMemory;
}

export function getHeapMemorySample(): HeapSample | null {
  const performanceWithMemory =
    performance as PerformanceWithMemory;

  const memory = performanceWithMemory.memory;

  // Check whether the Chromium memory API is available.
  if (!memory) {
    return null;
  }

  const {
    usedJSHeapSize,
    totalJSHeapSize,
    jsHeapSizeLimit,
  } = memory;

  // Validate the returned metrics.
  if (
    !Number.isFinite(usedJSHeapSize) ||
    !Number.isFinite(totalJSHeapSize) ||
    !Number.isFinite(jsHeapSizeLimit) ||
    usedJSHeapSize < 0 ||
    totalJSHeapSize <= 0 ||
    jsHeapSizeLimit <= 0
  ) {
    return null;
  }

  const utilizationPercent =
    (usedJSHeapSize / jsHeapSizeLimit) * 100;

  return {
    timestamp: Date.now(),
    usedJSHeapSize,
    totalJSHeapSize,
    jsHeapSizeLimit,
    utilizationPercent: Number(
      utilizationPercent.toFixed(2)
    ),
  };
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) {
    return '0 MB';
  }

  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}
