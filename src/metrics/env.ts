// SPDX-License-Identifier: GPL-3.0-or-later
// Starts the measurements with what the browser offers; nothing on the hot-seat page.

import { type CommandTiming, CommandTimer, NO_COMMAND_TIMING } from './commands';
import { Reporter, type Screen } from './reporter';
import { ScreenMetrics } from './screens';

export const REPORT_URL = '/metrics/web';
export const REPORT_INTERVAL_MS = 30_000;
const HOT_SEAT = '/hot-seat'; // a development tool, not measured

export interface BrowserEnv {
  pathname: () => string;
  now: () => number;
  on: (event: 'visibilitychange' | 'pagehide', listener: () => void) => void;
  hidden: () => boolean;
  every: (ms: number, task: () => void) => void;
  fetch: (url: string, init: RequestInit) => Promise<{ status: number }>;
  /** Calls `listener` with each interaction delay; false if the browser cannot measure it. */
  observeInteractions: (listener: (ms: number) => void) => boolean;
  onPageLoad: (done: (ms: number) => void) => void;
}

export interface Metrics {
  opened: (screen: Screen) => void;
  ready: (screen: Screen) => void;
  commandTiming: () => CommandTiming;
}

export const NO_METRICS: Metrics = {
  opened: () => undefined,
  ready: () => undefined,
  commandTiming: () => NO_COMMAND_TIMING,
};

export function startMetrics(env: BrowserEnv): Metrics {
  if (env.pathname() === HOT_SEAT) return NO_METRICS;
  const reporter = new Reporter((body) =>
    env
      .fetch(REPORT_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body,
        keepalive: true, // still sent while the page closes
        credentials: 'omit', // no cookies (L-145)
      })
      .then((response) => response.status),
  );
  const screens = new ScreenMetrics(reporter, env.now, { onLoad: env.onPageLoad });
  env.observeInteractions((ms) => screens.interaction(ms));
  env.every(REPORT_INTERVAL_MS, () => reporter.flush());
  const leave = () => {
    screens.hidden();
    reporter.flush();
  };
  env.on('visibilitychange', () => {
    if (env.hidden()) leave();
  });
  env.on('pagehide', leave);
  return {
    opened: (screen) => screens.opened(screen),
    ready: (screen) => screens.ready(screen),
    commandTiming: () => new CommandTimer(reporter, env.now),
  };
}
