// SPDX-License-Identifier: GPL-3.0-or-later
// BrowserEnv of a real page: Navigation Timing, Event Timing, fetch.

import type { BrowserEnv } from './env';

const INTERACTION_THRESHOLD_MS = 16; // one frame; shorter delays are not reported

function observeInteractions(listener: (ms: number) => void): boolean {
  if (typeof PerformanceObserver === 'undefined') return false;
  if (!PerformanceObserver.supportedEntryTypes.includes('event')) return false; // Safari
  const observer = new PerformanceObserver((list) => {
    for (const entry of list.getEntries() as PerformanceEventTiming[]) {
      if (entry.interactionId) listener(entry.duration);
    }
  });
  // durationThreshold is in the Event Timing spec, not yet in the DOM types of TypeScript.
  const options: PerformanceObserverInit & { durationThreshold: number } = {
    type: 'event',
    buffered: true,
    durationThreshold: INTERACTION_THRESHOLD_MS,
  };
  observer.observe(options);
  return true;
}

function onPageLoad(done: (ms: number) => void): void {
  const read = () => {
    const [navigation] = performance.getEntriesByType('navigation') as PerformanceNavigationTiming[];
    if (navigation && navigation.loadEventEnd > 0) done(navigation.loadEventEnd);
  };
  // loadEventEnd is set after the load handlers: read it on the next task.
  if (document.readyState === 'complete') window.setTimeout(read, 0);
  else window.addEventListener('load', () => window.setTimeout(read, 0), { once: true });
}

export function browserEnv(): BrowserEnv {
  return {
    pathname: () => window.location.pathname,
    now: () => performance.now(),
    on: (event, listener) => {
      if (event === 'visibilitychange') document.addEventListener(event, listener);
      else window.addEventListener(event, listener);
    },
    hidden: () => document.visibilityState === 'hidden',
    every: (ms, task) => {
      window.setInterval(task, ms);
    },
    fetch: (url, init) => window.fetch(url, init),
    observeInteractions,
    onPageLoad,
  };
}
