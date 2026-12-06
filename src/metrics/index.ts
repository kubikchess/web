// SPDX-License-Identifier: GPL-3.0-or-later
// The page's measurements: off until `initMetrics` runs in main.tsx.

import { browserEnv } from './browser';
import { type Metrics, NO_METRICS, startMetrics } from './env';

let active: Metrics = NO_METRICS;

export function initMetrics(): void {
  active = startMetrics(browserEnv());
}

export function pageMetrics(): Metrics {
  return active;
}
